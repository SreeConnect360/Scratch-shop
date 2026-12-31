package com.reevibes.ai.controller;

import com.reevibes.ai.model.ReturnRequest;
import com.reevibes.ai.model.ShopOrder;
import com.reevibes.ai.repository.ReturnRequestRepository;
import com.reevibes.ai.repository.ShopOrderRepository;
import com.reevibes.ai.security.SessionPrincipal;
import com.reevibes.ai.security.Signatures;
import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.service.CustomerOrderView;
import com.reevibes.ai.service.DeliveryEstimates;
import com.reevibes.ai.service.InvoiceDocuments;
import com.reevibes.ai.service.TrackingService;
import org.springframework.web.bind.annotation.RequestParam;
import com.reevibes.ai.service.OrderFulfillmentService;
import com.reevibes.ai.service.ReturnRefundService;
import com.reevibes.ai.service.ShiprocketService;
import com.reevibes.ai.service.SyncService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

/** Shipping, returns and refunds. Who may call what is decided in AccessPolicy. */
@RestController
@RequestMapping("/api")
public class FulfillmentController {

    private static final Logger log = LoggerFactory.getLogger(FulfillmentController.class);

    private final OrderFulfillmentService orders;
    private final ReturnRefundService returns;
    private final ShopOrderRepository orderRepository;
    private final ReturnRequestRepository returnRepository;
    private final SyncService sync;
    private final TrackingService tracking;
    private final DeliveryEstimates estimates;
    private final CustomerOrderView view;
    private final InvoiceDocuments invoices;
    private final String webhookToken;

    public FulfillmentController(OrderFulfillmentService orders, ReturnRefundService returns,
                                 ShopOrderRepository orderRepository, ReturnRequestRepository returnRepository,
                                 SyncService sync, TrackingService tracking, DeliveryEstimates estimates,
                                 CustomerOrderView view, InvoiceDocuments invoices,
                                 @Value("${shiprocket.webhook.token}") String webhookToken) {
        this.orders = orders;
        this.returns = returns;
        this.orderRepository = orderRepository;
        this.returnRepository = returnRepository;
        this.sync = sync;
        this.tracking = tracking;
        this.estimates = estimates;
        this.view = view;
        this.invoices = invoices;
        this.webhookToken = webhookToken;
    }

    @GetMapping("/delivery-estimate")
    public DeliveryEstimates.Estimate deliveryEstimate(@RequestParam String pincode) {
        return estimates.forPincode(pincode.trim());
    }

    /** The customer's view of an order, after asking the courier where it is. */
    @PostMapping("/orders/{id}/refresh")
    public Map<String, Object> refreshOrder(@PathVariable String id) {
        tracking.refreshOrder(id);
        return view.of(orders.get(id));
    }

    @PostMapping("/returns/{id}/refresh")
    public Map<String, Object> refreshReturn(@PathVariable String id) {
        tracking.refreshReturn(id);
        return view.of(returnRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Return not found.")));
    }

    @GetMapping("/orders/{id}/shipment-draft")
    public OrderFulfillmentService.Draft shipmentDraft(@PathVariable String id) {
        return orders.draft(id);
    }

    @PostMapping("/orders/{id}/accept")
    public ShopOrder confirm(@PathVariable String id, @RequestBody(required = false) Map<String, Object> corrections) {
        return changed(orders.confirm(id, corrections));
    }

    @PostMapping("/orders/{id}/track-shiprocket")
    public ShopOrder syncOrder(@PathVariable String id) {
        return changed(orders.sync(id));
    }

    @PutMapping("/orders/{id}/status")
    public ShopOrder setStatus(@PathVariable String id, @RequestBody Map<String, String> body) {
        return changed(orders.setStatusByHand(id, String.valueOf(body.get("status")), body.get("place"), body.get("note")));
    }

    /** The parcel goes with a courier the store booked itself. */
    @PutMapping("/orders/{id}/courier")
    public ShopOrder shipWith(@PathVariable String id, @RequestBody OrderFulfillmentService.OwnParcel parcel) {
        return changed(orders.shipWith(id, parcel));
    }

    @PostMapping("/orders/{id}/cancel")
    public Object cancel(@RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
                            @PathVariable String id, @RequestBody(required = false) Map<String, String> body) {
        Map<String, String> details = body == null ? Map.of() : body;
        if (principal.admin()) {
            return changed(orders.cancel(id, true, details.get("reason"), details.get("note")));
        }
        try {
            return view.of(changed(orders.cancel(id, false, details.get("reason"), details.get("note"))));
        } catch (ApiException e) {
            if (e.getStatus() != HttpStatus.FAILED_DEPENDENCY) {
                throw e;
            }
            log.warn("Order {} could not be cancelled with the courier: {}", id, e.getMessage());
            throw new ApiException(HttpStatus.FAILED_DEPENDENCY,
                    "The courier could not cancel this parcel right now. Please try again in a few minutes.");
        }
    }

    @PostMapping("/orders/{id}/refund-payment")
    public ShopOrder refundCancelledOrder(@PathVariable String id) {
        return changed(orders.refundCancelled(id));
    }

    @GetMapping("/orders/{id}/label")
    public Map<String, String> label(@PathVariable String id) {
        return Map.of("labelUrl", orders.labelUrl(id));
    }

    @GetMapping("/orders/{id}/invoice")
    public Map<String, String> invoice(@RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
                                       @PathVariable String id) {
        String url = principal.admin() ? orders.shiprocketInvoiceUrl(orders.get(id)) : null;
        return Map.of("invoiceUrl", url != null ? url : "/api/orders/" + id + "/invoice.pdf");
    }

    @GetMapping(value = "/orders/{id}/print-invoice", produces = MediaType.TEXT_HTML_VALUE)
    public String receipt(@PathVariable String id) {
        ShopOrder order = orders.get(id);
        return invoices.page(order, orders.items(order));
    }

    @GetMapping("/orders/{id}/invoice.pdf")
    public ResponseEntity<byte[]> invoicePdf(@PathVariable String id) {
        ShopOrder order = orders.get(id);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("ReeVibes-invoice-" + id + ".pdf").build().toString())
                .cacheControl(CacheControl.noStore()).body(invoices.pdf(order, orders.items(order)));
    }

    @PostMapping("/returns/{id}/accept")
    public ReturnRequest approveReturn(@PathVariable String id, @RequestBody(required = false) Map<String, Object> options) {
        return changed(returns.approve(id, options));
    }

    @PostMapping("/returns/{id}/reject")
    public ReturnRequest rejectReturn(@PathVariable String id, @RequestBody Map<String, String> body) {
        return changed(returns.reject(id, body.get("reason")));
    }

    @PostMapping("/returns/{id}/receive")
    public ReturnRequest receiveReturn(@PathVariable String id) {
        return changed(returns.markReceived(id));
    }

    @PostMapping("/returns/{id}/track-shiprocket")
    public ReturnRequest syncReturn(@PathVariable String id) {
        return changed(returns.sync(id));
    }

    @PostMapping("/returns/{id}/process-refund")
    public ReturnRequest refundReturn(@PathVariable String id, @RequestBody(required = false) Map<String, String> body) {
        return changed(returns.refund(id, body != null && "WALLET".equalsIgnoreCase(body.get("mode"))));
    }

    @GetMapping({"/fulfillment-updates", "/shiprocket/webhook", "/webhooks/shipping", "/delivery-events/callback"})
    public Map<String, String> webhookStatus() {
        return Map.of("status", "Active");
    }

    /** Shiprocket calls this whenever a parcel moves. */
    @PostMapping({"/fulfillment-updates", "/shiprocket/webhook", "/webhooks/shipping", "/delivery-events/callback"})
    public ResponseEntity<Map<String, String>> courierUpdate(
            @RequestHeader(value = "x-api-key", required = false) String apiKey,
            @RequestHeader(value = "anx-api-key", required = false) String anxApiKey,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody(required = false) Map<String, Object> payload) {
        String provided = Stream.of(anxApiKey, apiKey,
                        authorization == null ? null : authorization.replaceFirst("(?i)^Bearer\\s+", ""))
                .filter(value -> value != null && !value.isBlank()).findFirst().orElse(null);
        if (!Signatures.secretMatches(webhookToken, provided)) {
            log.warn("Rejected a shipping webhook with a missing or wrong token.");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid token"));
        }
        boolean isKnown = payload != null && apply(payload);
        return ResponseEntity.ok(Map.of("status", isKnown ? "updated" : "ignored"));
    }

    private boolean apply(Map<String, Object> payload) {
        ShiprocketService.Progress progress = new ShiprocketService.Progress(
                Optional.ofNullable(text(payload, "shipment_status")).orElse(text(payload, "current_status")),
                text(payload, "awb"),
                Optional.ofNullable(text(payload, "courier_name")).orElse(text(payload, "courier_partner")),
                text(payload, "etd"),
                payload.get("scans") instanceof List<?> scans ? scans : List.of());

        Optional<ReturnRequest> request = findReturn(payload);
        if (request.isPresent()) {
            changed(returns.apply(request.get(), progress));
            return true;
        }
        Optional<ShopOrder> order = findOrder(payload);
        order.ifPresent(found -> changed(orders.apply(found, progress, "Shiprocket")));
        return order.isPresent();
    }

    private Optional<ReturnRequest> findReturn(Map<String, Object> payload) {
        return lookUp(payload, "sr_order_id", returnRepository::findFirstByShiprocketReturnOrderId)
                .or(() -> lookUp(payload, "awb", returnRepository::findFirstByReturnAwb));
    }

    /** Matches by the store's own number only while no Shiprocket number is known, so old parcels are ignored. */
    private Optional<ShopOrder> findOrder(Map<String, Object> payload) {
        return lookUp(payload, "sr_order_id", orderRepository::findFirstByShiprocketOrderId)
                .or(() -> lookUp(payload, "awb", orderRepository::findFirstByTrackingNumber))
                .or(() -> lookUp(payload, "order_id", orderRepository::findById)
                        .filter(order -> text(payload, "sr_order_id") == null || order.getShiprocketOrderId() == null)
                        .map(order -> {
                            order.setShiprocketOrderId(text(payload, "sr_order_id"));
                            return order;
                        }));
    }

    private static <T> Optional<T> lookUp(Map<String, Object> payload, String key,
                                          java.util.function.Function<String, Optional<T>> find) {
        String value = text(payload, key);
        return value == null ? Optional.empty() : find.apply(value);
    }

    private static String text(Map<String, Object> payload, String key) {
        Object value = payload.get(key);
        return value == null || value.toString().isBlank() ? null : value.toString().trim();
    }

    /** Tells open browsers to reload. */
    private <T> T changed(T saved) {
        sync.bumpVersion();
        return saved;
    }
}
