package com.reevibes.ai.service;

import com.reevibes.ai.model.ShopOrder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.springframework.web.util.HtmlUtils.htmlEscape;

/**
 * An invoice as a page. The same page is shown on the website and turned into a PDF, so it is well-formed XML and is laid
 * out with tables. It is not called a tax invoice because the store has no GST number on file.
 */
final class Invoice {

    /** What the store tells about itself. Empty parts are left out. */
    record Store(String email, String phone, String address) {
    }

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.ENGLISH);
    private static final String STYLE = """
            @page { size: A4; margin: 15mm 14mm; }
            body { font-family: Roboto, Arial, sans-serif; font-size: 12px; line-height: 1.5; color: #1c1917; margin: 0; }
            table { width: 100%; border-collapse: collapse; }
            td, th { vertical-align: top; text-align: left; padding: 0; }
            .right { text-align: right; }
            .muted, .label { color: #78716c; }
            .label { font-size: 10px; letter-spacing: 1px; }
            .title { font-size: 26px; line-height: 1.2; color: #8a6420; }
            .rule { height: 3px; background-color: #c8a96a; margin: 16px 0 18px; }
            .box { background-color: #faf6ee; padding: 14px 16px; }
            .items { margin-top: 22px; }
            .items th { background-color: #1c1917; color: #ffffff; font-size: 10px; letter-spacing: 1px; padding: 8px 10px; }
            .items td { border-bottom: 1px solid #e7e0d3; padding: 11px 10px; }
            .items tr { page-break-inside: avoid; }
            .sums { width: 270px; margin-left: auto; margin-top: 14px; page-break-inside: avoid; }
            .sums td { padding: 4px 10px; }
            .sums .total td { border-top: 2px solid #c8a96a; font-size: 16px; font-weight: bold; padding-top: 10px; }
            .note { border-left: 3px solid #c8a96a; background-color: #faf6ee; padding: 10px 14px; margin-top: 18px; }
            .end { border-top: 1px solid #e7e0d3; margin-top: 30px; padding-top: 14px; text-align: center; }
            """;

    private final ShopOrder order;
    private final List<Map<String, Object>> items;
    private final DeliveryAddress address;
    private final Map<String, Object> shown;
    private final Store store;

    /** {@code shown} is the order as its customer sees it, without how the store ships. */
    Invoice(ShopOrder order, List<Map<String, Object>> items, DeliveryAddress address, Map<String, Object> shown, Store store) {
        this.order = order;
        this.items = items;
        this.address = address;
        this.shown = shown;
        this.store = store;
    }

    String html(String logo) {
        String id = safe(order.getId());
        return """
                <!DOCTYPE html>
                <html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width"/>
                <title>Invoice %s</title><style>%s</style></head><body>
                <table><tr>
                <td><img src="%s" alt="ReeVibes" style="width: 170px"/><div class="muted" style="margin-top: 6px">Fashion for women and men</div></td>
                <td class="right"><div class="title">Invoice</div><div><b>%s</b></div><div class="muted">%s</div></td>
                </tr></table>
                <div class="rule"></div>
                <table><tr>
                <td class="box" style="width: 49%%"><div class="label">BILLED AND DELIVERED TO</div>%s</td><td style="width: 2%%"></td>
                <td class="box" style="width: 49%%"><div class="label">ORDER</div>%s</td>
                </tr></table>
                <table class="items"><thead><tr><th>PIECE</th><th class="right">PRICE</th><th class="right">QTY</th><th class="right">AMOUNT</th></tr></thead>
                <tbody>%s</tbody></table>
                %s%s
                <div class="end"><b>Thank you for shopping with ReeVibes.</b><div class="muted">%s</div><div class="muted">%s</div></div>
                </body></html>
                """.formatted(id, STYLE, logo, id, day(order.getOrderDate()), recipient(), details(), rows(), sums(), refund(),
                "You can return a piece within 7 days of delivery, from My orders on reevibes.com or in the app.", contact());
    }

    private String recipient() {
        String town = Stream.of(address.city(), address.state()).filter(part -> !part.isBlank()).collect(Collectors.joining(", "));
        String place = (town + " " + address.pincode()).trim();
        String known = lines("<b>" + safe(address.name()) + "</b>", safe(address.street()), safe(place),
                address.phone().isBlank() ? "" : "Phone: " + safe(address.phone()));
        return address.street().isBlank() && town.isBlank() ? lines(safe(order.getAddress())) : known;
    }

    private String details() {
        return "<table>" + detail("Order number", order.getId()) + detail("Ordered on", day(order.getOrderDate()))
                + detail("Delivered on", day(order.getDeliveryDate())) + detail("Status", text("status"))
                + detail("Sent with", Stream.of(text("courierPartner"), text("trackingNumber")).filter(part -> !part.isBlank()).collect(Collectors.joining(", ")))
                + detail("Paid with", order.getPaymentDetail() != null ? order.getPaymentDetail() : order.getPaymentMethod())
                + detail("Payment", order.getPaymentStatus()) + detail("Payment ID", order.getRazorpayPaymentId()) + "</table>";
    }

    private String rows() {
        return items.stream().map(item -> {
            Map<String, Integer> units = CheckoutService.unitsBySize(item);
            String sizes = units.size() == 1 ? units.keySet().iterator().next()
                    : units.entrySet().stream().map(size -> size.getKey() + " × " + size.getValue()).collect(Collectors.joining(", "));
            int count = countOf(units);
            BigDecimal price = priceOf(item);
            return "<tr><td><b>%s</b><div class=\"muted\">%s</div></td><td class=\"right\">%s</td><td class=\"right\">%d</td><td class=\"right\">%s</td></tr>"
                    .formatted(safe(String.valueOf(item.getOrDefault("name", "Piece"))),
                            Stream.of(item.get("house"), "Size " + sizes).filter(part -> part != null && !part.toString().isBlank())
                                    .map(part -> safe(part.toString())).collect(Collectors.joining(" · ")),
                            price == null ? "–" : rupees(price), count, price == null ? "–" : rupees(price.multiply(BigDecimal.valueOf(count))));
        }).collect(Collectors.joining());
    }

    private String sums() {
        BigDecimal listed = items.stream().map(item -> priceOf(item) == null ? BigDecimal.ZERO
                : priceOf(item).multiply(BigDecimal.valueOf(countOf(CheckoutService.unitsBySize(item))))).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal discount = listed.subtract(order.getTotal());
        boolean isLower = discount.signum() > 0;
        return "<table class=\"sums\">" + sum("Subtotal", rupees(isLower ? listed : order.getTotal()))
                + (isLower ? sum("Discount", "−" + rupees(discount)) : "") + sum("Delivery", "Free")
                + "<tr class=\"total\"><td>Total</td><td class=\"right\">" + rupees(order.getTotal()) + "</td></tr>"
                + part("From ReeVibes wallet", order.getWalletAmountUsed()) + part("Paid online", order.getRazorpayAmountPaid()) + "</table>";
    }

    private String refund() {
        if (order.getRefundStatus() == null || order.getRefundAmount() == null) {
            return ShipmentStatus.CANCELLED.equals(order.getStatus()) ? "<div class=\"note\">This order was cancelled.</div>" : "";
        }
        boolean isDone = OrderRefunds.COMPLETED.equals(order.getRefundStatus());
        return "<div class=\"note\"><b>This order was cancelled.</b><br/>%s %s to %s%s.</div>".formatted(rupees(order.getRefundAmount()),
                isDone ? "was refunded" : "is being refunded", safe(order.getRefundTo()), isDone && order.getRefundDoneAt() != null ? " on " + day(order.getRefundDoneAt()) : "");
    }

    private String contact() {
        return Stream.of(store.address(), store.phone(), store.email(), "reevibes.com").filter(part -> part != null && !part.isBlank())
                .map(Invoice::safe).collect(Collectors.joining(" · "));
    }

    private String text(String field) {
        return shown.get(field) == null ? "" : shown.get(field).toString();
    }

    private static String detail(String label, String value) {
        return value == null || value.isBlank() ? ""
                : "<tr><td class=\"muted\" style=\"width: 96px\">%s</td><td>%s</td></tr>".formatted(label, safe(value));
    }

    private static String sum(String label, String value) {
        return "<tr><td class=\"muted\">%s</td><td class=\"right\">%s</td></tr>".formatted(label, value);
    }

    private static String part(String label, BigDecimal amount) {
        return amount == null || amount.signum() <= 0 ? "" : sum(label, rupees(amount));
    }

    private static String lines(String... parts) {
        return Stream.of(parts).filter(part -> !part.isBlank() && !"<b></b>".equals(part)).map(part -> "<div>" + part + "</div>").collect(Collectors.joining());
    }

    private static int countOf(Map<String, Integer> units) {
        return units.values().stream().mapToInt(Integer::intValue).sum();
    }

    /** Null for the few old orders whose pieces were saved without a price. */
    private static BigDecimal priceOf(Map<String, Object> item) {
        return item.get("price") == null ? null : ShiprocketPayloads.price(item.get("price"));
    }

    /** With commas as in India: ₹1,23,456. */
    static String rupees(BigDecimal amount) {
        String[] parts = amount.abs().stripTrailingZeros().toPlainString().split("\\.");
        String whole = parts[0];
        String end = whole.length() > 3 ? whole.substring(whole.length() - 3) : whole;
        String start = whole.length() > 3 ? whole.substring(0, whole.length() - 3).replaceAll("\\B(?=(\\d{2})+$)", ",") + "," : "";
        String paise = parts.length == 1 ? "" : "." + (parts[1] + "0").substring(0, 2);
        return (amount.signum() < 0 ? "−" : "") + "₹" + start + end + paise;
    }

    private static String day(LocalDateTime moment) {
        return moment == null ? "" : DAY.format(moment.atZone(ZoneId.systemDefault()).withZoneSameInstant(CourierDates.INDIA));
    }

    /** Escaped for a page that is read as XML too, which allows no control characters. */
    private static String safe(String text) {
        return text == null ? "" : htmlEscape(text.replaceAll("[\\p{Cntrl}&&[^\n\t]]", ""), "UTF-8");
    }
}
