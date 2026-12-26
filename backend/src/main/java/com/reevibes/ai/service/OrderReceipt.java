package com.reevibes.ai.service;

import com.reevibes.ai.model.ShopOrder;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.springframework.web.util.HtmlUtils.htmlEscape;

/**
 * A printable receipt for orders that have no Shiprocket invoice. It is not called a tax invoice because the
 * store's GST number is not configured.
 */
public final class OrderReceipt {

    private OrderReceipt() {
    }

    private static String rupees(Map<String, Object> item, int units) {
        return item.get("price") == null ? "—"
                : "₹" + ShiprocketPayloads.price(item.get("price")).multiply(BigDecimal.valueOf(units)).toPlainString();
    }

    public static String html(ShopOrder order, List<Map<String, Object>> items) {
        StringBuilder rows = new StringBuilder();
        for (Map<String, Object> item : items) {
            int units = CheckoutService.unitsBySize(item).values().stream().mapToInt(Integer::intValue).sum();
            rows.append("<tr><td>%s</td><td>%d</td><td class='right'>%s</td><td class='right'>%s</td></tr>".formatted(
                    htmlEscape(String.valueOf(item.getOrDefault("name", "Item"))), units, rupees(item, 1), rupees(item, units)));
        }
        String id = htmlEscape(order.getId());
        return """
                <!DOCTYPE html><html><head><meta charset='utf-8'><title>Receipt %s</title><style>
                body{font-family:Arial,sans-serif;padding:40px;max-width:750px;margin:auto}
                header{display:flex;justify-content:space-between;border-bottom:2px solid #333;padding-bottom:15px}
                table{width:100%%;border-collapse:collapse;margin-top:20px}
                th,td{border:1px solid #ddd;padding:10px;text-align:left}th{background:#f4f4f4}.right{text-align:right}
                </style></head><body>
                <header><h2>ReeVibes</h2><div><h2>Order receipt</h2><p>Order %s<br>%s</p></div></header>
                <p><strong>Deliver to</strong><br>%s</p>
                <table><thead><tr><th>Item</th><th>Qty</th><th class='right'>Price</th><th class='right'>Amount</th></tr></thead>
                <tbody>%s</tbody>
                <tfoot><tr><th colspan='3' class='right'>Order total after discounts</th><th class='right'>₹%s</th></tr></tfoot></table>
                <p>Payment: %s (%s)</p>
                <script>window.onload = function() { window.print(); };</script>
                </body></html>
                """.formatted(id, id, order.getOrderDate() == null ? "" : order.getOrderDate().toLocalDate(),
                htmlEscape(order.getAddress()), rows, order.getTotal().toPlainString(),
                htmlEscape(String.valueOf(order.getPaymentMethod())), htmlEscape(order.getPaymentStatus()));
    }
}
