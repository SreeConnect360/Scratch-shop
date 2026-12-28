package com.reevibes.ai.service;

import com.reevibes.ai.model.EmailOtp;
import com.reevibes.ai.repository.EmailOtpRepository;
import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.security.AttemptLimiter;
import com.reevibes.ai.security.AuthTokenService;
import com.reevibes.ai.security.Signatures;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.concurrent.CompletableFuture;

/** Emails one-time codes and exchanges a correct code for a single-use verification token. */
@Service
public class OtpService {

    private static final Logger log = LoggerFactory.getLogger(OtpService.class);
    private static final int MAX_WRONG_CODES = 5;
    private static final int MAX_CODES_PER_HOUR = 6;
    private static final int RESEND_SECONDS = 30;
    private static final int VALID_MINUTES = 5;
    private static final String NO_CODE = "none";

    /** One answer for every failure, so nobody learns which addresses have asked for a code. */
    private static final String REFUSED = "This code is wrong or has expired. Check it, or ask for a new one.";

    /** Who gets a code. The others see the same answers, but their code is never sent and matches nothing. */
    public enum Recipient { GETS_CODE, ALREADY_REGISTERED, NOBODY }

    private final EmailOtpRepository otps;
    private final EmailService emails;
    private final AuthTokenService tokens;
    private final AttemptLimiter limiter;
    private final SecureRandom random = new SecureRandom();

    public OtpService(EmailOtpRepository otps, EmailService emails, AuthTokenService tokens, AttemptLimiter limiter) {
        this.otps = otps;
        this.emails = emails;
        this.tokens = tokens;
        this.limiter = limiter;
    }

    public void send(String email, Recipient recipient) {
        otps.findTopByEmailOrderByCreatedAtDesc(email)
                .filter(o -> o.getCreatedAt().plusSeconds(RESEND_SECONDS).isAfter(LocalDateTime.now()))
                .ifPresent(o -> {
                    throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                            "Please wait 30 seconds before requesting another OTP");
                });
        limiter.check("otp-send:" + email, MAX_CODES_PER_HOUR, Duration.ofHours(1));

        otps.deleteByEmail(email);
        EmailOtp otp = new EmailOtp();
        otp.setEmail(email);
        otp.setOtp(recipient == Recipient.GETS_CODE ? String.format("%06d", random.nextInt(1_000_000)) : NO_CODE);
        otp.setExpiresAt(LocalDateTime.now().plusMinutes(VALID_MINUTES));
        otp.setAttempts(0);
        otp.setCreatedAt(LocalDateTime.now());
        otps.save(otp);
        // Sent afterwards, so the time an answer takes does not tell the cases apart.
        CompletableFuture.runAsync(() -> {
            try {
                switch (recipient) {
                    case GETS_CODE -> emails.sendOtpEmail(email, otp.getOtp());
                    case ALREADY_REGISTERED -> emails.sendAlreadyRegisteredEmail(email);
                    case NOBODY -> log.debug("No account for a requested code");
                }
            } catch (RuntimeException e) {
                log.error("Could not send a verification email", e);
            }
        });
    }

    /** Returns the verification token that sign-up, password reset and email change require. */
    public String verify(String email, String code) {
        EmailOtp otp = otps.findTopByEmailOrderByCreatedAtDesc(email).orElseThrow(OtpService::refused);
        // Counted in one step before comparing, so many guesses at the same moment cannot slip past the limit.
        boolean mayTry = !otp.getExpiresAt().isBefore(LocalDateTime.now()) && otps.countAttempt(otp.getId(), MAX_WRONG_CODES) == 1;
        if (!mayTry || NO_CODE.equals(otp.getOtp()) || !Signatures.secretMatches(otp.getOtp(), code)) {
            throw refused();
        }
        // Whoever deletes the row uses the code; a second request with the same code finds nothing.
        if (otps.useUp(otp.getId()) != 1) {
            throw refused();
        }
        return tokens.issueEmailProof(email);
    }

    private static ApiException refused() {
        return new ApiException(HttpStatus.BAD_REQUEST, REFUSED);
    }
}
