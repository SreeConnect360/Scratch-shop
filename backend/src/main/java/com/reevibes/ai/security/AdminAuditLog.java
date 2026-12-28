package com.reevibes.ai.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Notes who changed what in the admin. Edits the admin pages make straight in the database are noted by triggers. */
@Component
public class AdminAuditLog {

    private static final Logger log = LoggerFactory.getLogger(AdminAuditLog.class);
    private static final int MAX_TEXT = 300;

    private final JdbcTemplate jdbc;

    public AdminAuditLog(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** A full log must never stop the shop from working, so a failed note is only reported. */
    public void note(String admin, String action, String target, int status, String address) {
        try {
            jdbc.update("INSERT INTO private.admin_log (admin_email, action, target, status, address) VALUES (?, ?, ?, ?, ?)",
                    cut(admin), cut(action), cut(target), status, cut(address));
        } catch (DataAccessException e) {
            log.error("An admin action could not be noted", e);
        }
    }

    @Scheduled(initialDelay = 3_600_000, fixedDelay = 86_400_000)
    public void deleteOld() {
        jdbc.update("DELETE FROM private.admin_log WHERE created_at < now() - interval '1 year'");
    }

    private static String cut(String text) {
        return text == null || text.length() <= MAX_TEXT ? text : text.substring(0, MAX_TEXT);
    }
}
