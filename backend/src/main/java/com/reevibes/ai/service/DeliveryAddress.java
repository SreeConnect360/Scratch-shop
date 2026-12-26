package com.reevibes.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The address a courier needs, read from what checkout saved. Parts that cannot be found stay blank and are
 * listed by {@link #missing()}, so nobody ships to a made-up place.
 */
public record DeliveryAddress(String name, String phone, String street, String city, String state, String pincode) {

    private static final Pattern PHONE_LABEL = Pattern.compile("(?i),?\\s*phone\\s*:\\s*([+\\d\\s()-]+)");
    private static final Pattern PINCODE = Pattern.compile("(?<!\\d)[1-9]\\d{5}(?!\\d)");
    private static final Pattern MOBILE = Pattern.compile("[6-9]\\d{9}");
    private static final int MOBILE_LENGTH = 10;

    public DeliveryAddress {
        name = clean(name);
        phone = mobile(phone);
        street = clean(street);
        city = clean(city);
        state = clean(state);
        pincode = pin(pincode);
    }

    public static DeliveryAddress parse(String saved, ObjectMapper json) {
        String text = clean(saved);
        return text.startsWith("{") ? fromJson(text, json) : fromText(text);
    }

    /** Admin corrections win over the saved address; blank corrections are ignored. */
    public DeliveryAddress with(Map<String, Object> changes) {
        if (changes == null) {
            return this;
        }
        return new DeliveryAddress(pick(changes, "name", name), pick(changes, "phone", phone),
                pick(changes, "street", street), pick(changes, "city", city),
                pick(changes, "state", state), pick(changes, "pincode", pincode));
    }

    public List<String> missing() {
        List<String> missing = new ArrayList<>();
        if (name.isEmpty()) missing.add("name");
        if (phone.isEmpty()) missing.add("10-digit mobile number");
        if (street.isEmpty()) missing.add("street address");
        if (city.isEmpty()) missing.add("city");
        if (state.isEmpty()) missing.add("state");
        if (pincode.isEmpty()) missing.add("6-digit PIN code");
        return List.copyOf(missing);
    }

    public DeliveryAddress requireComplete() {
        if (!missing().isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "The delivery address still needs: " + String.join(", ", missing()) + ".");
        }
        return this;
    }

    /** The one readable form orders are stored in; {@link #parse} reads it back. */
    public String asText() {
        return "%s, %s, %s, %s - %s, Phone: %s".formatted(name, street, city, state, pincode, phone);
    }

    public String firstName() {
        return name.split(" ", 2)[0];
    }

    public String lastName() {
        String[] parts = name.split(" ", 2);
        return parts.length > 1 ? parts[1] : "";
    }

    private static DeliveryAddress fromJson(String text, ObjectMapper json) {
        try {
            Map<String, Object> saved = json.readValue(text, new TypeReference<>() { });
            DeliveryAddress nested = fromText(first(saved, "address"));
            return new DeliveryAddress(first(saved, "name", "fullName"), first(saved, "phone", "mobile"),
                    orElse(first(saved, "street", "addressLine1"), nested.street()),
                    orElse(first(saved, "city", "district"), nested.city()),
                    orElse(first(saved, "state"), nested.state()),
                    orElse(first(saved, "pincode", "pin", "zip"), nested.pincode()));
        } catch (JsonProcessingException e) {
            return fromText(text);
        }
    }

    /** Reads "Name, street, city, State - PIN, Phone: number". Anything after the first PIN repeats it. */
    private static DeliveryAddress fromText(String text) {
        Matcher phoneMatch = PHONE_LABEL.matcher(text);
        String phone = phoneMatch.find() ? phoneMatch.group(1) : "";
        String place = phoneMatch.reset().replaceAll("");

        Matcher pinMatch = PINCODE.matcher(place);
        if (!pinMatch.find()) {
            return new DeliveryAddress("", phone, place, "", "", "");
        }
        List<String> parts = new ArrayList<>();
        for (String part : place.substring(0, pinMatch.start()).split(",")) {
            String value = part.replaceAll("[\\s-]+$", "").trim();
            if (!value.isEmpty()) parts.add(value);
        }
        String state = takeLast(parts);
        String city = takeLast(parts);
        String name = parts.size() > 1 ? parts.remove(0) : "";
        return new DeliveryAddress(name, phone, String.join(", ", parts), city, state, pinMatch.group());
    }

    private static String takeLast(List<String> parts) {
        return parts.isEmpty() ? "" : parts.remove(parts.size() - 1);
    }

    private static String first(Map<String, Object> values, String... keys) {
        for (String key : keys) {
            Object value = values.get(key);
            if (value != null && !value.toString().isBlank()) return value.toString();
        }
        return "";
    }

    private static String pick(Map<String, Object> changes, String key, String current) {
        return orElse(first(changes, key), current);
    }

    private static String orElse(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim().replaceAll("\\s+", " ");
    }

    private static String mobile(String value) {
        String digits = value == null ? "" : value.replaceAll("\\D", "");
        String last = digits.length() > MOBILE_LENGTH ? digits.substring(digits.length() - MOBILE_LENGTH) : digits;
        return MOBILE.matcher(last).matches() ? last : "";
    }

    private static String pin(String value) {
        Matcher match = PINCODE.matcher(value == null ? "" : value);
        return match.find() ? match.group() : "";
    }
}
