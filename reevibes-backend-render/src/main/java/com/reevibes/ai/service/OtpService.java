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

/** Emails one-time codes and exchanges a correct code for a single-use verification token. */
@Service
public class OtpService {

    private static final Logger log = LoggerFactory.getLogger(OtpService.class);
    private static final int MAX_WRONG_CODES = 5;
    private static final int MAX_CODES_PER_HOUR = 6;
    private static final int RESEND_SECONDS = 30;
    private static final int VALID_MINUTES = 5;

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

    public void send(String email) {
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
        otp.setOtp(String.format("%06d", random.nextInt(1_000_000)));
        otp.setExpiresAt(LocalDateTime.now().plusMinutes(VALID_MINUTES));
        otp.setAttempts(0);
        otp.setCreatedAt(LocalDateTime.now());
        otps.save(otp);
        try {
            emails.sendOtpEmail(email, otp.getOtp());
        } catch (Exception e) {
            log.error("Could not send a verification email", e);
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to send verification email");
        }
    }

    /** Returns the verification token that sign-up, password reset and email change require. */
    public String verify(String email, String code) {
        EmailOtp otp = otps.findTopByEmailOrderByCreatedAtDesc(email)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "No active OTP request found for this email"));
        if (otp.getExpiresAt().isBefore(LocalDateTime.now())) {
            otps.delete(otp);
            throw new ApiException(HttpStatus.BAD_REQUEST, "OTP has expired. Please request a new one.");
        }
        if (otp.getAttempts() >= MAX_WRONG_CODES) {
            otps.delete(otp);
            throw new ApiException(HttpStatus.FORBIDDEN, "Too many failed attempts. Please request a new OTP.");
        }
        if (!Signatures.secretMatches(otp.getOtp(), code)) {
            otp.setAttempts(otp.getAttempts() + 1);
            otps.save(otp);
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Invalid OTP. Attempts remaining: " + (MAX_WRONG_CODES - otp.getAttempts()));
        }
        otps.delete(otp);
        return tokens.issueEmailProof(email);
    }
}
