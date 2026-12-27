package com.reevibes.ai.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/** Couriers write dates in several ways. They all mean Indian time unless they say otherwise. */
final class CourierDates {

    static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
    private static final List<DateTimeFormatter> DAYS = List.of(pattern("MMM d, yyyy"), pattern("d MMM yyyy"),
            pattern("d MMMM yyyy"), pattern("dd-MM-yyyy"), pattern("dd/MM/yyyy"));
    private static final List<DateTimeFormatter> TIMES = List.of(pattern("yyyy-MM-dd HH:mm[:ss]"),
            pattern("dd MM yyyy HH:mm[:ss]"), pattern("dd-MM-yyyy HH:mm[:ss]"), pattern("d MMM yyyy HH:mm[:ss]"));

    private CourierDates() {
    }

    static Optional<LocalDate> day(String text) {
        if (text == null || text.isBlank()) {
            return Optional.empty();
        }
        String value = text.trim();
        if (value.matches("\\d{4}-\\d{2}-\\d{2}.*")) {
            value = value.substring(0, 10);
        }
        for (DateTimeFormatter format : DAYS) {
            try {
                return Optional.of(LocalDate.parse(value, format));
            } catch (DateTimeParseException e) {
                // Try the next way of writing it.
            }
        }
        try {
            return Optional.of(LocalDate.parse(value));
        } catch (DateTimeParseException e) {
            return Optional.empty();
        }
    }

    static Optional<Instant> moment(String text, ZoneId zone) {
        if (text == null || text.isBlank()) {
            return Optional.empty();
        }
        String value = text.trim();
        try {
            return Optional.of(OffsetDateTime.parse(value).toInstant());
        } catch (DateTimeParseException e) {
            // It names no time zone.
        }
        try {
            return Optional.of(LocalDateTime.parse(value.replace(' ', 'T')).atZone(zone).toInstant());
        } catch (DateTimeParseException e) {
            // It is not the standard form.
        }
        for (DateTimeFormatter format : TIMES) {
            try {
                return Optional.of(LocalDateTime.parse(value, format).atZone(zone).toInstant());
            } catch (DateTimeParseException e) {
                // Try the next way of writing it.
            }
        }
        return day(value).map(day -> day.atStartOfDay(zone).toInstant());
    }

    private static DateTimeFormatter pattern(String pattern) {
        return new DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern(pattern).toFormatter(Locale.ENGLISH);
    }
}
