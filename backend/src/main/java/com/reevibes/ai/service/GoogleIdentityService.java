package com.reevibes.ai.service;

import com.reevibes.ai.security.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;

/** Confirms a Google sign-in with Google (website) or Supabase Auth (app) instead of trusting the client. */
@Service
public class GoogleIdentityService {

    private static final Logger log = LoggerFactory.getLogger(GoogleIdentityService.class);
    private static final String TOKEN_INFO = "https://oauth2.googleapis.com/tokeninfo?access_token={token}";
    private static final String ID_TOKEN_INFO = "https://oauth2.googleapis.com/tokeninfo?id_token={token}";
    private static final String USER_INFO = "https://www.googleapis.com/oauth2/v3/userinfo";

    public record Identity(String email, String name) {
    }

    private final RestTemplate http = new RestTemplate();
    private final List<String> clientIds;
    private final String supabaseUrl;
    private final String supabaseAnonKey;

    public GoogleIdentityService(@Value("${google.client.ids}") List<String> clientIds,
                                 @Value("${supabase.url}") String supabaseUrl,
                                 @Value("${supabase.anon.key}") String supabaseAnonKey) {
        this.clientIds = clientIds.stream().map(String::trim).toList();
        this.supabaseUrl = supabaseUrl;
        this.supabaseAnonKey = supabaseAnonKey;
    }

    public Identity fromGoogleAccessToken(String accessToken) {
        requireToken(accessToken);
        try {
            Map<?, ?> info = http.getForObject(TOKEN_INFO, Map.class, accessToken);
            // The audience check stops a token issued to some other website being replayed here.
            if (info == null || !clientIds.contains(String.valueOf(info.get("aud")))
                    || !"true".equals(String.valueOf(info.get("email_verified")))) {
                throw rejected();
            }
            Map<?, ?> profile = http.exchange(USER_INFO, HttpMethod.GET,
                    new HttpEntity<>(bearer(accessToken)), Map.class).getBody();
            Object name = profile == null ? null : profile.get("name");
            return new Identity(AccountService.normalizeEmail(String.valueOf(info.get("email"))),
                    name == null ? "" : name.toString());
        } catch (RestClientException e) {
            log.warn("Google rejected a sign-in token: {}", e.getClass().getSimpleName());
            throw rejected();
        }
    }

    /** The phone app signs in with Google's own account picker, which hands over an identity token. */
    public Identity fromGoogleIdToken(String idToken) {
        requireToken(idToken);
        try {
            Map<?, ?> info = http.getForObject(ID_TOKEN_INFO, Map.class, idToken);
            if (info == null || !clientIds.contains(String.valueOf(info.get("aud")))
                    || !"true".equals(String.valueOf(info.get("email_verified")))) {
                throw rejected();
            }
            Object name = info.get("name");
            return new Identity(AccountService.normalizeEmail(String.valueOf(info.get("email"))),
                    name == null ? "" : name.toString());
        } catch (RestClientException e) {
            log.warn("Google rejected an identity token: {}", e.getClass().getSimpleName());
            throw rejected();
        }
    }

    public Identity fromSupabaseAccessToken(String accessToken) {
        requireToken(accessToken);
        try {
            HttpHeaders headers = bearer(accessToken);
            headers.set("apikey", supabaseAnonKey);
            Map<?, ?> user = http.exchange(supabaseUrl + "/auth/v1/user", HttpMethod.GET,
                    new HttpEntity<>(headers), Map.class).getBody();
            return googleIdentityOf(user);
        } catch (RestClientException e) {
            log.warn("Supabase rejected a sign-in token: {}", e.getClass().getSimpleName());
            throw rejected();
        }
    }

    /** Only a linked Google identity counts; an unverified email sign-up on the same project does not. */
    static Identity googleIdentityOf(Map<?, ?> user) {
        if (user != null && user.get("identities") instanceof List<?> identities) {
            for (Object item : identities) {
                if (item instanceof Map<?, ?> identity && "google".equals(identity.get("provider"))
                        && identity.get("identity_data") instanceof Map<?, ?> data && data.get("email") != null) {
                    Object name = data.get("full_name");
                    return new Identity(AccountService.normalizeEmail(data.get("email").toString()),
                            name == null ? "" : name.toString());
                }
            }
        }
        throw rejected();
    }

    private static HttpHeaders bearer(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return headers;
    }

    private static void requireToken(String token) {
        if (token == null || token.isBlank()) {
            throw rejected();
        }
    }

    private static ApiException rejected() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "Google sign-in could not be verified. Please try again.");
    }
}
