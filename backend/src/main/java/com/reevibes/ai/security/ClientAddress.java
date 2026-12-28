package com.reevibes.ai.security;

import jakarta.servlet.http.HttpServletRequest;

import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.regex.Pattern;

/** The caller's network address, used only to count attempts. */
public final class ClientAddress {

    /** Cloudflare, which stands in front of Render, always overwrites this header. X-Forwarded-For can be made up. */
    private static final String CLOUDFLARE_HEADER = "CF-Connecting-IP";
    private static final Pattern NUMERIC = Pattern.compile("[0-9a-fA-F:.]{3,45}");
    private static final int IPV6_NETWORK_BYTES = 8;

    private ClientAddress() {
    }

    public static String of(HttpServletRequest request) {
        String reported = request.getHeader(CLOUDFLARE_HEADER);
        String address = reported != null && NUMERIC.matcher(reported.trim()).matches()
                ? reported.trim() : request.getRemoteAddr();
        return address.contains(":") ? network(address) : address;
    }

    /** One IPv6 customer owns a whole /64 network, so its addresses count together. */
    private static String network(String address) {
        try {
            if (InetAddress.getByName(address) instanceof Inet6Address six) {
                StringBuilder prefix = new StringBuilder();
                for (int i = 0; i < IPV6_NETWORK_BYTES; i++) {
                    prefix.append(String.format("%02x", six.getAddress()[i]));
                }
                return prefix.toString();
            }
        } catch (UnknownHostException e) {
            return "unknown";
        }
        return address;
    }
}
