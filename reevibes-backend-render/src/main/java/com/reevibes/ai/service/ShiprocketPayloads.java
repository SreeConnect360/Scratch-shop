package com.reevibes.ai.service;

import com.reevibes.ai.model.ReturnRequest;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.security.ApiException;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Builds the request bodies described at https://apidocs.shiprocket.in/. */
final class ShiprocketPayloads {

    private static final DateTimeFormatter ORDER_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final String COUNTRY = "India";

    private ShiprocketPayloads() {
    }

    static Map<String, Object> order(ShopOrder order, String reference, List<Map<String, Object>> cart,
                                     DeliveryAddress to, String email, ShiprocketService.Parcel parcel,
                                     String pickupLocation) {
        List<Map<String, Object>> items = cart.stream().map(ShiprocketPayloads::item).toList();
        BigDecimal listed = items.stream().map(ShiprocketPayloads::lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal difference = listed.subtract(order.getTotal());

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("order_id", reference);
        body.put("order_date", format(order.getOrderDate()));
        body.put("pickup_location", pickupLocation);
        body.put("billing_customer_name", to.firstName());
        body.put("billing_last_name", to.lastName());
        body.put("billing_address", to.street());
        body.put("billing_city", to.city());
        body.put("billing_pincode", to.pincode());
        body.put("billing_state", to.state());
        body.put("billing_country", COUNTRY);
        body.put("billing_email", email);
        body.put("billing_phone", to.phone());
        body.put("shipping_is_billing", true);
        body.put("order_items", items);
        body.put("payment_method", isCashOnDelivery(order) ? "COD" : "Prepaid");
        // The courier collects sub_total on COD orders, so it is what the customer really owes.
        body.put("sub_total", order.getTotal());
        if (difference.signum() > 0) body.put("total_discount", difference);
        if (difference.signum() < 0) body.put("shipping_charges", difference.negate());
        addParcel(body, parcel);
        return body;
    }

    static Map<String, Object> customerReturn(ReturnRequest request, String reference, DeliveryAddress from,
                                              String email, Map<String, Object> warehouse,
                                              ShiprocketService.Parcel parcel) {
        int units = request.getQty() == null || request.getQty() < 1 ? 1 : request.getQty();
        BigDecimal amount = request.getRefundAmount();
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("name", request.getProductName());
        item.put("sku", request.getProductId());
        item.put("units", units);
        item.put("selling_price", amount.divide(BigDecimal.valueOf(units), 2, java.math.RoundingMode.HALF_UP));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("order_id", reference);
        body.put("order_date", format(LocalDateTime.now()));
        // On a return the parcel is picked up from the customer and shipped to the warehouse.
        body.put("pickup_customer_name", from.firstName());
        body.put("pickup_last_name", from.lastName());
        body.put("pickup_address", from.street());
        body.put("pickup_city", from.city());
        body.put("pickup_state", from.state());
        body.put("pickup_country", COUNTRY);
        body.put("pickup_pincode", from.pincode());
        body.put("pickup_email", email);
        body.put("pickup_phone", from.phone());
        body.put("shipping_customer_name", warehouse.get("name"));
        body.put("shipping_address", warehouse.get("address"));
        body.put("shipping_address_2", warehouse.get("address_2"));
        body.put("shipping_city", warehouse.get("city"));
        body.put("shipping_state", warehouse.get("state"));
        body.put("shipping_country", COUNTRY);
        body.put("shipping_pincode", warehouse.get("pin_code"));
        body.put("shipping_email", warehouse.get("email"));
        body.put("shipping_phone", warehouse.get("phone"));
        body.put("order_items", List.of(item));
        body.put("payment_method", "Prepaid");
        body.put("sub_total", amount);
        addParcel(body, parcel);
        return body;
    }

    static boolean isCashOnDelivery(ShopOrder order) {
        String method = order.getPaymentMethod() == null ? "" : order.getPaymentMethod().toUpperCase(Locale.ROOT);
        return method.contains("COD") || method.contains("CASH ON DELIVERY");
    }

    private static Map<String, Object> item(Map<String, Object> cartItem) {
        Map<String, Integer> sizes = CheckoutService.unitsBySize(cartItem);
        List<String> labels = new ArrayList<>();
        sizes.forEach((size, count) -> labels.add(sizes.size() == 1 ? size : size + " x" + count));
        String label = String.join(", ", labels);

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("name", cartItem.getOrDefault("name", cartItem.get("productId")) + " (" + label + ")");
        item.put("sku", String.valueOf(cartItem.get("productId")));
        item.put("units", sizes.values().stream().mapToInt(Integer::intValue).sum());
        item.put("selling_price", price(cartItem.get("price")));
        return item;
    }

    private static BigDecimal lineTotal(Map<String, Object> item) {
        return ((BigDecimal) item.get("selling_price")).multiply(BigDecimal.valueOf((int) item.get("units")));
    }

    /** Carts hold prices as numbers or as text such as "₹1,599". */
    static BigDecimal price(Object value) {
        String digits = String.valueOf(value).replaceAll("[^0-9.]", "");
        try {
            return new BigDecimal(digits);
        } catch (NumberFormatException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "An item in this order has no price.");
        }
    }

    private static void addParcel(Map<String, Object> body, ShiprocketService.Parcel parcel) {
        body.put("length", parcel.length());
        body.put("breadth", parcel.breadth());
        body.put("height", parcel.height());
        body.put("weight", parcel.weight());
    }

    private static String format(LocalDateTime date) {
        return (date == null ? LocalDateTime.now() : date).format(ORDER_DATE);
    }
}
