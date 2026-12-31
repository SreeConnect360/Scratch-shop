package com.reevibes.ai.controller;

import com.reevibes.ai.model.*;
import com.reevibes.ai.repository.*;
import com.reevibes.ai.security.ApiException;
import com.reevibes.ai.security.AuthTokenService;
import com.reevibes.ai.security.SessionPrincipal;
import com.reevibes.ai.security.Signatures;
import com.reevibes.ai.service.AccountService;
import com.reevibes.ai.service.CheckoutService;
import com.reevibes.ai.service.RazorpayClient;
import com.reevibes.ai.service.ReturnRefundService;
import com.reevibes.ai.service.SyncService;
import com.reevibes.ai.service.WalletLedgerService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.regex.Pattern;
import java.util.regex.Matcher;

@RestController
@RequestMapping("/api")
@SuppressWarnings({"null", "unchecked", "rawtypes"})
public class ShopPortalController {

    private final ProductBucketRepository bucketRepository;
    private final PlatformUserRepository userRepository;
    private final UserRepository authUserRepository;
    private final HomepageLayoutRepository homepageLayoutRepository;
    private final ShopOrderRepository orderRepository;
    private final ReturnRequestRepository returnRequestRepository;
    private final ShopCouponRepository couponRepository;
    private final ProductReviewRepository reviewRepository;
    private final VendorRepository vendorRepository;
    private final VendorProductRepository vendorProductRepository;
    private final AdminProductCatalogRepository adminProductCatalogRepository;
    private final SyncService syncService;
    private final com.reevibes.ai.service.ReturnRefundService returnService;
    private final org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;
    private final CheckoutService checkoutService;
    private final WalletLedgerService walletService;
    private final RazorpayClient razorpayClient;
    private final AccountService accountService;
    private final AuthTokenService authTokenService;
    private final com.reevibes.ai.service.ReturnIntake returnIntake;
    private final com.reevibes.ai.service.DeliveryEstimates estimates;
    private final com.reevibes.ai.service.CustomerOrderView orderView;
    private final com.reevibes.ai.service.OrderRefunds orderRefunds;
    private final com.reevibes.ai.service.WalletTopUps walletTopUps;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper = new com.fasterxml.jackson.databind.ObjectMapper();
    private final org.springframework.web.client.RestTemplate restTemplate = new org.springframework.web.client.RestTemplate();

    public ShopPortalController(
            ProductBucketRepository bucketRepository,
            PlatformUserRepository userRepository,
            UserRepository authUserRepository,
            HomepageLayoutRepository homepageLayoutRepository,
            ShopOrderRepository orderRepository,
            ReturnRequestRepository returnRequestRepository,
            ShopCouponRepository couponRepository,
            ProductReviewRepository reviewRepository,
            VendorRepository vendorRepository,
            VendorProductRepository vendorProductRepository,
            AdminProductCatalogRepository adminProductCatalogRepository,
            SyncService syncService,
            com.reevibes.ai.service.ReturnRefundService returnService,
            org.springframework.jdbc.core.JdbcTemplate jdbcTemplate,
            CheckoutService checkoutService,
            WalletLedgerService walletService,
            RazorpayClient razorpayClient,
            AccountService accountService,
            AuthTokenService authTokenService,
            com.reevibes.ai.service.ReturnIntake returnIntake,
            com.reevibes.ai.service.DeliveryEstimates estimates,
            com.reevibes.ai.service.CustomerOrderView orderView,
            com.reevibes.ai.service.OrderRefunds orderRefunds,
            com.reevibes.ai.service.WalletTopUps walletTopUps) {
        this.bucketRepository = bucketRepository;
        this.userRepository = userRepository;
        this.authUserRepository = authUserRepository;
        this.homepageLayoutRepository = homepageLayoutRepository;
        this.orderRepository = orderRepository;
        this.returnRequestRepository = returnRequestRepository;
        this.couponRepository = couponRepository;
        this.reviewRepository = reviewRepository;
        this.vendorRepository = vendorRepository;
        this.vendorProductRepository = vendorProductRepository;
        this.adminProductCatalogRepository = adminProductCatalogRepository;
        this.syncService = syncService;
        this.returnService = returnService;
        this.jdbcTemplate = jdbcTemplate;
        this.checkoutService = checkoutService;
        this.walletService = walletService;
        this.razorpayClient = razorpayClient;
        this.accountService = accountService;
        this.authTokenService = authTokenService;
        this.returnIntake = returnIntake;
        this.estimates = estimates;
        this.orderView = orderView;
        this.orderRefunds = orderRefunds;
        this.walletTopUps = walletTopUps;
    }

    @org.springframework.beans.factory.annotation.Value("${razorpay.webhook.secret}")
    private String razorpayWebhookSecret;

    @GetMapping("/sync/version")
    public ResponseEntity<Map<String, Object>> getSyncVersion() {
        return ResponseEntity.ok(Map.of("version", syncService.getVersion()));
    }

    // --- BUCKETS ---
    @GetMapping("/buckets")
    public ResponseEntity<List<ProductBucket>> getBuckets() {
        return ResponseEntity.ok(bucketRepository.findAllByOrderByDisplayOrderAsc());
    }

    @PostMapping("/buckets")
    @Transactional
    public ResponseEntity<ProductBucket> createBucket(@RequestBody ProductBucket bucket) {
        if (bucket.getId() == null || bucket.getId().isEmpty()) {
            bucket.setId("bkt-" + System.currentTimeMillis());
        }
        if (bucket.getDisplayOrder() == null) {
            bucket.setDisplayOrder((int) bucketRepository.count());
        }
        ProductBucket saved = bucketRepository.save(bucket);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/buckets/{id}")
    @Transactional
    public ResponseEntity<ProductBucket> updateBucket(@PathVariable String id, @RequestBody Map<String, Object> body) {
        ProductBucket bucket = bucketRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Bucket not found: " + id));

        if (body.containsKey("name")) bucket.setName((String) body.get("name"));
        if (body.containsKey("productIds")) {
            Object pids = body.get("productIds");
            if (pids instanceof List) {
                bucket.setProductIds(String.join(",", (List<String>) pids));
            } else if (pids != null) {
                bucket.setProductIds(pids.toString());
            }
        }
        if (body.containsKey("starProductId")) bucket.setStarProductId((String) body.get("starProductId"));
        if (body.containsKey("thumbnail")) bucket.setThumbnail((String) body.get("thumbnail"));
        if (body.containsKey("displayOrder") && body.get("displayOrder") != null) {
            bucket.setDisplayOrder(((Number) body.get("displayOrder")).intValue());
        }
        if (body.containsKey("hidden")) bucket.setHidden((Boolean) body.get("hidden"));

        ProductBucket saved = bucketRepository.save(bucket);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/buckets/reorder")
    @Transactional
    public ResponseEntity<?> reorderBuckets(@RequestBody List<Map<String, Object>> reorderList) {
        for (int i = 0; i < reorderList.size(); i++) {
            Map<String, Object> item = reorderList.get(i);
            String id = (String) item.get("id");
            if (id != null) {
                Integer order = item.containsKey("displayOrder") && item.get("displayOrder") != null
                        ? ((Number) item.get("displayOrder")).intValue()
                        : i;
                bucketRepository.findById(id).ifPresent(b -> {
                    b.setDisplayOrder(order);
                    bucketRepository.save(b);
                });
            }
        }
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("message", "Buckets reordered successfully", "version", syncService.getVersion()));
    }

    @DeleteMapping("/buckets/{id}")
    @Transactional
    public ResponseEntity<?> deleteBucket(@PathVariable String id) {
        bucketRepository.deleteById(id);
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("message", "Bucket deleted successfully"));
    }

    // --- CUSTOMERS / PLATFORM USERS ---
    private static final java.util.Set<String> ADMIN_ONLY_CUSTOMER_FIELDS =
            java.util.Set.of("email", "status", "roles", "walletBalance");

    @GetMapping("/customers")
    @Transactional
    public ResponseEntity<List<PlatformUser>> getCustomers(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal) {
        if (!principal.admin()) {
            return ResponseEntity.ok(userRepository.findById(principal.userId()).stream().toList());
        }
        List<User> authUsers = authUserRepository.findAll();
        List<PlatformUser> platformUsers = userRepository.findAll();
        
        // Clean up legacy seeder demo accounts (@reevibes.com) from database
        for (PlatformUser pu : platformUsers) {
            if (pu.getEmail() != null && pu.getEmail().toLowerCase().endsWith("@reevibes.com")) {
                userRepository.delete(pu);
            }
        }
        
        // Refresh list after purging demo accounts
        platformUsers = userRepository.findAll();

        // Ensure every registered auth user has a corresponding PlatformUser record
        for (User au : authUsers) {
            if (au.getEmail() == null || au.getEmail().toLowerCase().endsWith("@reevibes.com")) continue;
            
            String email = au.getEmail().toLowerCase();
            boolean exists = platformUsers.stream()
                .anyMatch(pu -> pu.getEmail() != null && pu.getEmail().equalsIgnoreCase(email));
            
            if (!exists) {
                PlatformUser pu = new PlatformUser();
                pu.setId("USR-" + au.getId());
                String fullName = au.getName() != null ? au.getName() : "";
                String[] parts = fullName.split("\\s+", 2);
                pu.setFirstName(parts[0].isEmpty() ? "User" : parts[0]);
                pu.setLastName(parts.length > 1 ? parts[1] : "");
                pu.setEmail(email);
                pu.setPhone("");
                pu.setCountry("");
                pu.setDob("");
                pu.setGender("");
                pu.setStatus("Active");
                pu.setRoles("General");
                userRepository.save(pu);
            }
        }
        
        // Return all real customer accounts
        List<PlatformUser> result = userRepository.findAll().stream()
            .filter(pu -> pu.getEmail() != null && !pu.getEmail().toLowerCase().endsWith("@reevibes.com"))
            .collect(Collectors.toList());
            
        return ResponseEntity.ok(result);
    }

    @PostMapping("/customers")
    @Transactional
    public ResponseEntity<PlatformUser> createCustomer(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @RequestBody PlatformUser user) {
        if (!principal.admin()) {
            // The account was created at sign-in; callers only get their own back.
            return ResponseEntity.of(userRepository.findById(principal.userId()));
        }
        PlatformUser existing = userRepository.findByEmailIgnoreCase(user.getEmail()).orElse(null);
        if (existing != null) {
            return ResponseEntity.ok(existing);
        }
        if (user.getId() == null || user.getId().isEmpty()) {
            user.setId("USR-" + System.currentTimeMillis());
        }
        PlatformUser saved = userRepository.save(user);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/customers/{id}")
    @Transactional
    public ResponseEntity<PlatformUser> updateCustomer(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @PathVariable String id, @RequestBody Map<String, Object> requestBody) {
        Map<String, Object> body = new HashMap<>(requestBody);
        if (!principal.admin()) {
            body.keySet().removeAll(ADMIN_ONLY_CUSTOMER_FIELDS);
        }
        PlatformUser user = userRepository.findById(id).orElse(null);
        if (user == null && body.containsKey("email")) {
            user = userRepository.findByEmailIgnoreCase(safeParseString(body.get("email"))).orElse(null);
        }
        if (user == null) {
            user = new PlatformUser();
            user.setId(id);
            user.setFirstName(body.containsKey("firstName") ? safeParseString(body.get("firstName")) : "Member");
            user.setLastName(body.containsKey("lastName") ? safeParseString(body.get("lastName")) : "");
            user.setEmail(body.containsKey("email") ? safeParseString(body.get("email")) : id + "@reevibes.com");
            user.setStatus("Active");
            user.setRoles("CUSTOMER");
        }

        if (body.containsKey("firstName")) user.setFirstName(safeParseString(body.get("firstName")));
        if (body.containsKey("lastName")) user.setLastName(safeParseString(body.get("lastName")));
        if (body.containsKey("email")) user.setEmail(safeParseString(body.get("email")));
        if (body.containsKey("phone")) user.setPhone(safeParseString(body.get("phone")));
        if (body.containsKey("country")) user.setCountry(safeParseString(body.get("country")));
        if (body.containsKey("dob")) user.setDob(safeParseString(body.get("dob")));
        if (body.containsKey("gender")) user.setGender(safeParseString(body.get("gender")));
        if (body.containsKey("status")) user.setStatus(safeParseString(body.get("status")));
        if (body.containsKey("addresses")) user.setAddresses(safeParseString(body.get("addresses")));
        if (body.containsKey("wishlist")) user.setWishlist(safeParseString(body.get("wishlist")));
        if (body.containsKey("cart")) user.setCart(safeParseString(body.get("cart")));
        if (body.containsKey("lastLogin")) user.setLastLogin(safeParseString(body.get("lastLogin")));
        if (body.containsKey("walletBalance")) {
            try {
                user.setWalletBalance(Double.parseDouble(body.get("walletBalance").toString()));
            } catch (Exception ignored) {}
        }
        if (body.containsKey("roles")) {
            Object rolesVal = body.get("roles");
            if (rolesVal instanceof List) {
                user.setRoles(String.join(",", (List<String>) rolesVal));
            } else if (rolesVal != null) {
                user.setRoles(rolesVal.toString());
            }
        }

        PlatformUser saved = userRepository.save(user);
        accountService.copyProfileToStorefront(saved.getId(), body);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/customers/change-email")
    public ResponseEntity<PlatformUser> changeCustomerEmail(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @RequestBody Map<String, String> body) {
        String newEmail = AccountService.normalizeEmail(body.get("newEmail"));
        if (!authTokenService.consumeEmailProof(newEmail, body.get("verificationToken"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Please verify the code sent to your new email first.");
        }
        accountService.changeEmail(principal.userId(), principal.email(), newEmail);
        syncService.bumpVersion();
        return ResponseEntity.of(userRepository.findById(principal.userId()));
    }

    @DeleteMapping("/customers/{id}")
    @Transactional
    public ResponseEntity<?> deleteCustomer(@PathVariable String id) {
        accountService.delete(id);
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("message", "Customer deleted successfully"));
    }

    // --- HOMEPAGE LAYOUT ---
    @GetMapping("/homepage-layout")
    public ResponseEntity<List<HomepageLayout>> getHomepageLayouts(
            @RequestAttribute(name = SessionPrincipal.REQUEST_ATTRIBUTE, required = false) SessionPrincipal principal) {
        List<HomepageLayout> list = new ArrayList<>();
        try {
            list = homepageLayoutRepository.findAll();
        } catch (Exception e) {}
        if (list.isEmpty()) {
            try {
                List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT id, layout_json FROM homepage_layout");
                for (Map<String, Object> r : rows) {
                    HomepageLayout hl = new HomepageLayout();
                    hl.setId(String.valueOf(r.get("id")));
                    hl.setLayoutJson(String.valueOf(r.get("layout_json")));
                    list.add(hl);
                }
            } catch (Exception sqlEx) {}
        }
        if (principal == null || !principal.admin()) {
            list = list.stream().filter(layout -> "published".equals(layout.getId())).toList();
        }
        return ResponseEntity.ok(list);
    }

    @GetMapping({"/homepage-layout/live", "/homepage-layout/published"})
    public ResponseEntity<HomepageLayout> getLiveHomepageLayout() {
        return getHomepageLayoutById("published");
    }

    @GetMapping("/homepage-layout/draft")
    public ResponseEntity<HomepageLayout> getDraftHomepageLayout() {
        return getHomepageLayoutById("draft");
    }

    @GetMapping("/homepage-layout/{id}")
    public ResponseEntity<HomepageLayout> getHomepageLayoutById(@PathVariable String id) {
        HomepageLayout layout = null;
        try {
            layout = homepageLayoutRepository.findById(id).orElse(null);
        } catch (Exception e) {}
        
        if (layout == null) {
            try {
                List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT id, layout_json FROM homepage_layout WHERE id = ?", id);
                if (!rows.isEmpty()) {
                    layout = new HomepageLayout();
                    layout.setId(String.valueOf(rows.get(0).get("id")));
                    layout.setLayoutJson(String.valueOf(rows.get(0).get("layout_json")));
                }
            } catch (Exception sqlEx) {}
        }

        if (layout == null || layout.getLayoutJson() == null || "{}".equals(layout.getLayoutJson().trim())) {
            String altId = "draft".equalsIgnoreCase(id) ? "published" : "published".equalsIgnoreCase(id) ? "draft" : null;
            if (altId != null) {
                try {
                    HomepageLayout altLayout = homepageLayoutRepository.findById(altId).orElse(null);
                    if (altLayout != null && altLayout.getLayoutJson() != null && !"{}".equals(altLayout.getLayoutJson().trim())) {
                        layout = altLayout;
                    }
                } catch (Exception e) {}
            }
        }

        if (layout == null) {
            layout = new HomepageLayout();
            layout.setId(id);
            layout.setLayoutJson("{}");
        }
        
        return ResponseEntity.ok(layout);
    }

    @RequestMapping(value = {"/homepage-layout", "/homepage-layout/{id}"}, method = {RequestMethod.POST, RequestMethod.PUT})
    public ResponseEntity<HomepageLayout> saveOrUpdateHomepageLayout(
            @PathVariable(required = false) String id,
            @RequestBody Map<String, Object> body) {
        
        String targetId = (id != null && !id.isEmpty()) ? id : (body.containsKey("id") ? String.valueOf(body.get("id")) : "published");
        
        String jsonStr = extractLayoutJsonString(body);

        HomepageLayout layout = saveLayoutToDatabase(targetId, jsonStr);
        syncService.bumpVersion();
        return ResponseEntity.ok(layout);
    }

    @PostMapping("/homepage-layout/publish")
    public ResponseEntity<Map<String, Object>> publishHomepageLayout(@RequestBody(required = false) Map<String, Object> body) {
        String jsonStr = "";
        if (body != null && !body.isEmpty()) {
            jsonStr = extractLayoutJsonString(body);
        }

        if (jsonStr.isEmpty() || "{}".equals(jsonStr.trim()) || "null".equals(jsonStr.trim())) {
            // Fetch current draft layout from DB
            HomepageLayout draftLayout = getHomepageLayoutById("draft").getBody();
            if (draftLayout != null && draftLayout.getLayoutJson() != null && !"{}".equals(draftLayout.getLayoutJson().trim())) {
                jsonStr = draftLayout.getLayoutJson();
            }
        }

        long nowVersion = System.currentTimeMillis();
        // Save to both "published" and "draft" in DB
        saveLayoutToDatabase("published", jsonStr);
        saveLayoutToDatabase("draft", jsonStr);
        
        syncService.bumpVersion();
        
        Map<String, Object> response = new HashMap<>();
        response.put("status", "success");
        response.put("message", "Published live to production database");
        response.put("version", nowVersion);
        response.put("id", "published");
        response.put("layoutJson", jsonStr);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/homepage-layout/revert")
    public ResponseEntity<Map<String, Object>> revertHomepageLayout() {
        HomepageLayout pubLayout = getHomepageLayoutById("published").getBody();
        String jsonStr = (pubLayout != null && pubLayout.getLayoutJson() != null && !"{}".equals(pubLayout.getLayoutJson().trim()))
                ? pubLayout.getLayoutJson() : "{}";
        
        saveLayoutToDatabase("draft", jsonStr);
        syncService.bumpVersion();

        Map<String, Object> response = new HashMap<>();
        response.put("status", "success");
        response.put("message", "Reverted draft layout to live published version");
        response.put("id", "draft");
        response.put("layoutJson", jsonStr);
        return ResponseEntity.ok(response);
    }

    private String extractLayoutJsonString(Map<String, Object> body) {
        if (body == null) return "{}";
        try {
            if (body.containsKey("layoutJson")) {
                Object rawJson = body.get("layoutJson");
                if (rawJson instanceof String) {
                    return (String) rawJson;
                } else {
                    return objectMapper.writeValueAsString(rawJson);
                }
            } else {
                return objectMapper.writeValueAsString(body);
            }
        } catch (Exception e) {
            return body.toString();
        }
    }

    private HomepageLayout saveLayoutToDatabase(String targetId, String jsonStr) {
        if (jsonStr == null || jsonStr.trim().isEmpty() || "{}".equals(jsonStr.trim()) || "null".equals(jsonStr.trim())) {
            // Guard: never overwrite existing populated layout with blank json
            try {
                HomepageLayout existing = homepageLayoutRepository.findById(targetId).orElse(null);
                if (existing != null && existing.getLayoutJson() != null && !"{}".equals(existing.getLayoutJson().trim())) {
                    return existing;
                }
            } catch (Exception e) {}
        }

        HomepageLayout layout = null;
        try {
            layout = homepageLayoutRepository.findById(targetId).orElse(null);
        } catch (Exception e) {}

        if (layout == null) {
            layout = new HomepageLayout();
            layout.setId(targetId);
        }
        
        layout.setLayoutJson(jsonStr);
        try {
            homepageLayoutRepository.saveAndFlush(layout);
        } catch (Exception ex) {
            System.err.println("Primary saveAndFlush homepage layout failed, using native SQL fallback: " + ex.getMessage());
            try {
                jdbcTemplate.update(
                    "INSERT INTO homepage_layout (id, layout_json, version, updated_at, published_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) " +
                    "ON CONFLICT (id) DO UPDATE SET layout_json = EXCLUDED.layout_json, version = EXCLUDED.version, updated_at = CURRENT_TIMESTAMP, published_at = CURRENT_TIMESTAMP",
                    targetId, jsonStr, System.currentTimeMillis()
                );
            } catch (Exception sqlEx) {
                System.err.println("Native SQL homepage layout fallback failed: " + sqlEx.getMessage());
            }
        }
        return layout;
    }

    // --- COUPONS ---
    @GetMapping("/coupons")
    public ResponseEntity<List<ShopCoupon>> getCoupons(
            @RequestAttribute(name = SessionPrincipal.REQUEST_ATTRIBUTE, required = false) SessionPrincipal principal) {
        boolean admin = principal != null && principal.admin();
        return ResponseEntity.ok(couponRepository.findAll().stream()
                .filter(coupon -> admin || Boolean.TRUE.equals(coupon.getActive())).toList());
    }

    @PostMapping("/coupons")
    @Transactional
    public ResponseEntity<ShopCoupon> createOrUpdateCoupon(@RequestBody ShopCoupon coupon) {
        if (coupon.getCode() != null) {
            coupon.setCode(coupon.getCode().trim().toUpperCase());
        }
        if (coupon.getUsedCount() == null) coupon.setUsedCount(0);
        if (coupon.getActive() == null) coupon.setActive(true);
        ShopCoupon saved = couponRepository.save(coupon);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/coupons/{code}")
    @Transactional
    public ResponseEntity<ShopCoupon> updateCoupon(@PathVariable String code, @RequestBody ShopCoupon coupon) {
        String upperCode = code.trim().toUpperCase();
        String targetCode = (coupon.getCode() != null && !coupon.getCode().trim().isEmpty())
                ? coupon.getCode().trim().toUpperCase()
                : upperCode;

        if (!upperCode.equalsIgnoreCase(targetCode)) {
            couponRepository.deleteById(upperCode);
        }

        coupon.setCode(targetCode);
        if (coupon.getUsedCount() == null) coupon.setUsedCount(0);
        if (coupon.getActive() == null) coupon.setActive(true);
        ShopCoupon saved = couponRepository.save(coupon);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/coupons/{code}")
    @Transactional
    public ResponseEntity<?> deleteCoupon(@PathVariable String code) {
        couponRepository.deleteById(code.toUpperCase());
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("message", "Coupon deleted successfully"));
    }

    @PostMapping("/coupons/validate")
    public ResponseEntity<?> validateCoupon(@RequestBody Map<String, Object> body) {
        String code = body.containsKey("code") ? String.valueOf(body.get("code")).trim().toUpperCase() : "";
        java.util.Optional<ShopCoupon> opt = couponRepository.findByCodeIgnoreCase(code);
        if (opt.isEmpty()) {
            return ResponseEntity.status(400).body(Map.of("valid", false, "message", "Invalid coupon code."));
        }
        ShopCoupon coupon = opt.get();
        if (!Boolean.TRUE.equals(coupon.getActive())) {
            return ResponseEntity.status(400).body(Map.of("valid", false, "message", "This coupon is currently inactive."));
        }
        if (coupon.getExpiryDate() != null && !"unlimited".equalsIgnoreCase(coupon.getExpiryDate())) {
            String today = new java.text.SimpleDateFormat("yyyy-MM-dd").format(new java.util.Date());
            if (today.compareTo(coupon.getExpiryDate()) > 0) {
                return ResponseEntity.status(400).body(Map.of("valid", false, "message", "This coupon has expired."));
            }
        }
        if (coupon.getUsageLimit() != null && coupon.getUsageLimit() > 0 && coupon.getUsedCount() >= coupon.getUsageLimit()) {
            return ResponseEntity.status(400).body(Map.of("valid", false, "message", "Coupon usage limit has been reached."));
        }
        Map<String, Object> resp = new HashMap<>();
        resp.put("valid", true);
        resp.put("code", coupon.getCode());
        resp.put("discount", coupon.getDiscount());
        resp.put("type", coupon.getType());
        resp.put("userEligibility", coupon.getUserEligibility() != null ? coupon.getUserEligibility() : "All");
        resp.put("productType", coupon.getProductType() != null ? coupon.getProductType() : "");
        resp.put("brand", coupon.getBrand() != null ? coupon.getBrand() : "");
        return ResponseEntity.ok(resp);
    }

    // --- REVIEWS ---
    @GetMapping("/reviews")
    public ResponseEntity<List<Map<String, Object>>> getReviews(
            @RequestAttribute(name = SessionPrincipal.REQUEST_ATTRIBUTE, required = false) SessionPrincipal principal) {
        boolean admin = principal != null && principal.admin();
        return ResponseEntity.ok(reviewRepository.findAll().stream()
                .filter(r -> admin || "Approved".equalsIgnoreCase(r.getStatus()))
                .map(r -> reviewView(r, admin))
                .toList());
    }

    private static Map<String, Object> reviewView(ProductReview review, boolean admin) {
        Map<String, Object> view = new HashMap<>();
        view.put("id", review.getId());
        view.put("productId", review.getProductId());
        view.put("userName", review.getUserName());
        view.put("productName", review.getProductName());
        view.put("productImage", review.getProductImage());
        view.put("rating", review.getRating());
        view.put("comment", review.getComment());
        view.put("images", review.getImages());
        view.put("videos", review.getVideos());
        view.put("reviewDate", review.getReviewDate());
        view.put("status", review.getStatus());
        if (admin) {
            view.put("userId", review.getUserId());
            view.put("userEmail", review.getUserEmail());
            view.put("orderId", review.getOrderId());
        }
        return view;
    }

    @GetMapping("/reviews/product/{productId}")
    public ResponseEntity<List<Map<String, Object>>> getProductReviews(@PathVariable String productId) {
        return ResponseEntity.ok(reviewRepository.findByProductId(productId).stream()
                .filter(r -> "Approved".equalsIgnoreCase(r.getStatus()))
                .map(r -> reviewView(r, false))
                .toList());
    }

    @PutMapping("/reviews/{id}/status")
    @Transactional
    public ResponseEntity<?> updateReviewStatus(@PathVariable String id, @RequestBody Map<String, String> body) {
        ProductReview review = reviewRepository.findById(id).orElse(null);
        if (review == null) {
            return ResponseEntity.notFound().build();
        }
        String newStatus = body.getOrDefault("status", "Approved");
        review.setStatus(newStatus);
        ProductReview saved = reviewRepository.save(review);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/reviews/{id}")
    @Transactional
    public ResponseEntity<?> deleteReview(@PathVariable String id) {
        reviewRepository.deleteById(id);
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("message", "Review deleted successfully"));
    }

    // --- RAZORPAY ORDERS API ---
    private static final int MIN_PAYMENT_PAISE = 100;

    private org.springframework.http.HttpHeaders getRazorpayAuthHeaders() {
        return razorpayClient.authHeaders();
    }



    @PostMapping({"/create-order", "/razorpay/orders", "/v1/orders"})
    public ResponseEntity<Map<String, Object>> createRazorpayOrder(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @RequestBody Map<String, Object> body) {
        int amount = safeParseInt(body.get("amount"));
        // Older app versions and open tabs send no items; their order is priced when it is placed.
        if (body.get("itemsJson") != null) {
            amount = checkoutService.onlineAmountDue(textOf(body.get("itemsJson")),
                            textOf(body.get("appliedCoupon")), rupeesOf(body.get("walletAmountUsed")),
                            BigDecimal.valueOf(amount, 2))
                    .movePointRight(2).setScale(0, java.math.RoundingMode.HALF_UP).intValueExact();
        }
        if (amount < MIN_PAYMENT_PAISE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "A payment amount is required.");
        }
        Map<String, Object> payload = new HashMap<>();
        payload.put("amount", amount);
        payload.put("currency", body.containsKey("currency") ? String.valueOf(body.get("currency")) : "INR");
        payload.put("receipt", body.containsKey("receipt") ? String.valueOf(body.get("receipt")) : "rcpt_" + System.currentTimeMillis());
        if (body.containsKey("notes")) {
            payload.put("notes", body.get("notes"));
        }
        Map<?, ?> created = razorpayClient.createOrder(payload);
        if (created == null || created.get("id") == null) {
            // Never invent an order here: checkout must stop when the gateway cannot take the payment.
            throw new ApiException(HttpStatus.BAD_GATEWAY, "The payment gateway is unavailable. Please try again.");
        }
        Map<String, Object> answer = new HashMap<>();
        created.forEach((key, value) -> answer.put(String.valueOf(key), value));
        answer.put("order_id", created.get("id"));
        return ResponseEntity.ok(answer);
    }

    @GetMapping({"/razorpay/orders", "/v1/orders"})
    public ResponseEntity<Object> fetchAllRazorpayOrders(
            @RequestParam(required = false) Integer count,
            @RequestParam(required = false) Integer skip,
            @RequestParam(required = false, name = "expand[]") List<String> expand) {
        try {
            StringBuilder urlBuilder = new StringBuilder("https://api.razorpay.com/v1/orders?");
            if (count != null) urlBuilder.append("count=").append(count).append("&");
            if (skip != null) urlBuilder.append("skip=").append(skip).append("&");
            if (expand != null) {
                for (String exp : expand) {
                    urlBuilder.append("expand[]=").append(exp).append("&");
                }
            }
            String url = urlBuilder.toString();
            org.springframework.http.HttpEntity<Void> entity = new org.springframework.http.HttpEntity<>(getRazorpayAuthHeaders());
            ResponseEntity<Object> response = restTemplate.exchange(url, org.springframework.http.HttpMethod.GET, entity, Object.class);
            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                return ResponseEntity.ok(response.getBody());
            }
        } catch (Exception e) {
            System.err.println("Razorpay fetch all orders error: " + e.getMessage());
        }
        return ResponseEntity.ok(Map.of("entity", "collection", "count", 0, "items", List.of()));
    }

    @GetMapping({"/razorpay/orders/{id}", "/v1/orders/{id}"})
    public ResponseEntity<Object> fetchRazorpayOrderById(@PathVariable String id) {
        try {
            String url = "https://api.razorpay.com/v1/orders/" + id;
            org.springframework.http.HttpEntity<Void> entity = new org.springframework.http.HttpEntity<>(getRazorpayAuthHeaders());
            ResponseEntity<Object> response = restTemplate.exchange(url, org.springframework.http.HttpMethod.GET, entity, Object.class);
            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                return ResponseEntity.ok(response.getBody());
            }
        } catch (Exception e) {
            System.err.println("Razorpay fetch order by ID error: " + e.getMessage());
        }
        return ResponseEntity.ok(Map.of("id", id, "entity", "order", "status", "created"));
    }

    @GetMapping({"/razorpay/orders/{id}/payments", "/v1/orders/{id}/payments"})
    public ResponseEntity<Object> fetchRazorpayOrderPayments(@PathVariable String id) {
        try {
            String url = "https://api.razorpay.com/v1/orders/" + id + "/payments";
            org.springframework.http.HttpEntity<Void> entity = new org.springframework.http.HttpEntity<>(getRazorpayAuthHeaders());
            ResponseEntity<Object> response = restTemplate.exchange(url, org.springframework.http.HttpMethod.GET, entity, Object.class);
            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                return ResponseEntity.ok(response.getBody());
            }
        } catch (Exception e) {
            System.err.println("Razorpay fetch order payments error: " + e.getMessage());
        }
        return ResponseEntity.ok(Map.of("entity", "collection", "count", 0, "items", List.of()));
    }

    @PatchMapping({"/razorpay/orders/{id}", "/v1/orders/{id}"})
    public ResponseEntity<Object> updateRazorpayOrder(@PathVariable String id, @RequestBody Map<String, Object> body) {
        try {
            String url = "https://api.razorpay.com/v1/orders/" + id;
            org.springframework.http.HttpEntity<Map<String, Object>> entity = new org.springframework.http.HttpEntity<>(body, getRazorpayAuthHeaders());
            ResponseEntity<Object> response = restTemplate.exchange(url, org.springframework.http.HttpMethod.PATCH, entity, Object.class);
            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                return ResponseEntity.ok(response.getBody());
            }
        } catch (Exception e) {
            System.err.println("Razorpay update order error: " + e.getMessage());
        }
        return ResponseEntity.ok(Map.of("id", id, "entity", "order", "status", "updated"));
    }

    // Payment verification is handled by verifyPayment() method below

    // --- ORDERS TRACKER ---
    @GetMapping("/orders")
    public ResponseEntity<List<?>> getOrders(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal) {
        return ResponseEntity.ok(principal.admin()
                ? orderRepository.findAll()
                : orderRepository.findByUserIdOrderByOrderDateDesc(principal.userId()).stream().map(orderView::of).toList());
    }

    @PostMapping("/orders")
    public ResponseEntity<Map<String, Object>> createOrder(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @RequestBody Map<String, Object> body) {
        ShopOrder request = new ShopOrder();
        request.setItemsJson(textOf(body.get("itemsJson")));
        request.setAddress(textOf(body.get("address")));
        request.setTotal(rupeesOf(body.get("total")));
        request.setPaymentMethod(textOf(body.get("paymentMethod")));
        request.setWalletAmountUsed(rupeesOf(body.get("walletAmountUsed")));
        // Older app versions send only the total; the whole of it is then due online.
        request.setRazorpayAmountPaid(body.get("razorpayAmountPaid") != null
                ? rupeesOf(body.get("razorpayAmountPaid"))
                : request.getTotal().subtract(request.getWalletAmountUsed()));
        request.setRazorpayOrderId(textOf(body.get("razorpayOrderId")));
        request.setRazorpayPaymentId(textOf(body.get("razorpayPaymentId")));
        request.setRazorpaySignature(textOf(body.get("razorpaySignature")));

        ShopOrder order = checkoutService.place(principal.userId(), request, textOf(body.get("appliedCoupon")),
                body.get("deliverTo"));
        estimates.noteOn(order);
        syncService.bumpVersion();
        return ResponseEntity.ok(orderView.of(order));
    }

    private static String textOf(Object value) {
        return value == null ? null : value.toString();
    }

    private static BigDecimal rupeesOf(Object value) {
        try {
            return value == null ? BigDecimal.ZERO : new BigDecimal(value.toString());
        } catch (NumberFormatException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "An amount in the order is not a number.");
        }
    }

    @PostMapping("/wallet/redeem")
    public ResponseEntity<Map<String, Object>> redeemWalletCode(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @RequestBody Map<String, String> body) {
        WalletLedgerService.Redemption redemption = walletService.redeem(principal.userId(), body.get("code"));
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("amount", redemption.amount(), "walletBalance", redemption.balance()));
    }

    /** Opens a Razorpay payment that fills the wallet. */
    @PostMapping("/wallet/topup")
    public com.reevibes.ai.service.WalletTopUps.Payment startWalletTopUp(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @RequestBody Map<String, Object> body) {
        return walletTopUps.start(principal.userId(), rupeesOf(body.get("amount")));
    }

    @PostMapping("/wallet/topup/confirm")
    public Map<String, Object> confirmWalletTopUp(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @RequestBody Map<String, String> body) {
        BigDecimal balance = walletTopUps.confirm(principal.userId(), body.get("razorpay_order_id"),
                body.get("razorpay_payment_id"), body.get("razorpay_signature"));
        syncService.bumpVersion();
        return Map.of("walletBalance", balance);
    }

    private ShopOrder getOrder(String id) {
        return orderRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found."));
    }

    @PostMapping("/verify-payment")
    public ResponseEntity<?> verifyPayment(@RequestBody Map<String, String> body) {
        String paymentId = body.get("razorpay_payment_id");
        String orderId = body.get("razorpay_order_id");
        String signature = body.get("razorpay_signature");

        if (paymentId == null || orderId == null || signature == null) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Missing required fields"));
        }

        boolean isValid = razorpayClient.signatureMatches(orderId, paymentId, signature);
        if (isValid) {
            return ResponseEntity.ok(Map.of("status", "success", "message", "Payment verified successfully"));
        } else {
            return ResponseEntity.status(org.springframework.http.HttpStatus.BAD_REQUEST)
                    .body(Map.of("status", "failure", "message", "Signature mismatch"));
        }
    }

    // --- RETURNS & REFUNDS ---
    @GetMapping("/returns")
    public ResponseEntity<List<?>> getReturns(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal) {
        return ResponseEntity.ok(principal.admin()
                ? returnRequestRepository.findAll()
                : returnRequestRepository.findByCustomerId(principal.userId()).stream().map(orderView::of).toList());
    }

    @PostMapping("/returns")
    public ResponseEntity<Map<String, Object>> createReturn(
            @RequestAttribute(SessionPrincipal.REQUEST_ATTRIBUTE) SessionPrincipal principal,
            @RequestBody Map<String, Object> body) {
        ShopOrder order = getOrder(textOf(body.get("orderId")));
        if (!principal.admin() && !principal.userId().equals(order.getUserId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Order not found.");
        }
        ReturnRequest wanted = new ReturnRequest();
        wanted.setProductId(textOf(body.get("productId")));
        wanted.setProductName(textOf(body.get("productName")));
        wanted.setCustomerName(textOf(body.get("customerName")));
        wanted.setReason(textOf(body.get("reason")));
        wanted.setComment(textOf(body.get("comment")));
        wanted.setSelectedSize(textOf(body.get("selectedSize")));
        wanted.setQty(body.get("qty") == null ? 1 : safeParseInt(body.get("qty")));
        wanted.setRefundMethod(textOf(body.get("refundMethod")));
        wanted.setRefundAmount(rupeesOf(body.get("refundAmount")));
        ReturnRequest saved = returnIntake.open(order, wanted, body.get("photos") instanceof List<?> photos ? photos : List.of());
        syncService.bumpVersion();
        return ResponseEntity.ok(orderView.of(saved));
    }

    @PutMapping("/returns/{id}")
    @Transactional
    public ResponseEntity<ReturnRequest> updateReturn(@PathVariable String id, @RequestBody Map<String, Object> body) {
        ReturnRequest req = returnRequestRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Return not found: " + id));

        if (body.containsKey("status")) req.setStatus((String) body.get("status"));
        if (body.containsKey("refundTransactionId")) req.setRefundTransactionId((String) body.get("refundTransactionId"));
        if (body.containsKey("refundDate")) req.setRefundDate((String) body.get("refundDate"));
        if (body.containsKey("rejectionReason")) req.setRejectionReason((String) body.get("rejectionReason"));
        if (body.containsKey("expectedCreditDate")) req.setExpectedCreditDate((String) body.get("expectedCreditDate"));
        if (body.containsKey("pickupDate")) req.setPickupDate((String) body.get("pickupDate"));

        ReturnRequest saved = returnRequestRepository.save(req);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    // --- RAZORPAY WEBHOOK RECEIVER ---
    @GetMapping({"/webhooks/razorpay", "/api/webhooks/razorpay", "/api/razorpay/webhook", "/razorpay/webhook"})
    public ResponseEntity<Map<String, Object>> getRazorpayWebhookStatus() {
        return ResponseEntity.ok(Map.of(
            "status", "online",
            "service", "ReeVibes Razorpay Webhook Receiver",
            "webhook_endpoint", "https://api.reevibes.com/api/webhooks/razorpay",
            "active_categories", java.util.List.of(
                "payment (authorized, failed, captured, dispute, downtime)",
                "refund (created, processed, failed, speed_changed)",
                "order (paid, notification.delivered, notification.failed)",
                "invoice (paid, partially_paid, expired)",
                "subscription (authenticated, activated, paused, resumed, charged, cancelled)",
                "settlement (processed)",
                "fund_account (validation.completed, validation.failed)",
                "payment_link (paid, partially_paid, expired, cancelled)",
                "engage (rewards, inventory, balance)"
            )
        ));
    }

    @GetMapping({"/webhooks/razorpay/events", "/api/webhooks/razorpay/events"})
    public ResponseEntity<List<Map<String, Object>>> getRazorpayWebhookEvents(
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "limit", defaultValue = "100") int limit) {
        try {
            String sql = "SELECT id, event_id, event_type, entity_id, amount, currency, status, customer_email, customer_contact, error_code, error_description, payload_json, signature_valid, created_at FROM public.razorpay_webhook_events ";
            if (category != null && !category.trim().isEmpty() && !category.equalsIgnoreCase("ALL")) {
                sql += "WHERE event_type ILIKE ? ";
            }
            sql += "ORDER BY created_at DESC LIMIT ?";

            List<Map<String, Object>> events;
            if (category != null && !category.trim().isEmpty() && !category.equalsIgnoreCase("ALL")) {
                events = jdbcTemplate.queryForList(sql, "%" + category.trim() + "%", limit);
            } else {
                events = jdbcTemplate.queryForList(sql, limit);
            }
            return ResponseEntity.ok(events);
        } catch (Exception e) {
            System.err.println("Error querying razorpay webhook events: " + e.getMessage());
            return ResponseEntity.ok(java.util.Collections.emptyList());
        }
    }



    @PostMapping({"/webhooks/razorpay", "/api/webhooks/razorpay", "/api/razorpay/webhook", "/razorpay/webhook"})
    public ResponseEntity<Map<String, Object>> handleRazorpayWebhook(
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
            @RequestHeader(value = "X-Razorpay-Event-Id", required = false) String eventHeaderId,
            @RequestBody String rawBody) {
        
        if (!Signatures.hmacMatches(razorpayWebhookSecret, rawBody, signature)) {
            System.err.println("Rejected a Razorpay webhook with a missing or wrong signature.");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid signature"));
        }

        try {
            Map<String, Object> payload = objectMapper.readValue(rawBody, Map.class);
            String event = String.valueOf(payload.get("event"));
            System.out.println("Processing Razorpay event: " + event);

            Map<String, Object> payloadData = (Map<String, Object>) payload.get("payload");

            String entityId = null;
            Double amount = 0.0;
            String currency = "INR";
            String status = null;
            String customerEmail = null;
            String customerContact = null;
            String errorCode = null;
            String errorDescription = null;

            // Extract generic entity details across all event types
            if (payloadData != null) {
                for (String key : java.util.List.of("payment", "refund", "order", "dispute", "invoice", "subscription", "settlement", "fund_account", "payment_link")) {
                    if (payloadData.containsKey(key) && payloadData.get(key) instanceof Map) {
                        Map item = (Map) payloadData.get(key);
                        Map entity = item.containsKey("entity") && item.get("entity") instanceof Map ? (Map) item.get("entity") : item;
                        if (entity != null) {
                            if (entity.containsKey("id")) entityId = String.valueOf(entity.get("id"));
                            if (entity.containsKey("amount")) {
                                try { amount = Double.parseDouble(String.valueOf(entity.get("amount"))) / 100.0; } catch (Exception ignored) {}
                            }
                            if (entity.containsKey("currency")) currency = String.valueOf(entity.get("currency"));
                            if (entity.containsKey("status")) status = String.valueOf(entity.get("status"));
                            if (entity.containsKey("email")) customerEmail = String.valueOf(entity.get("email"));
                            if (entity.containsKey("contact")) customerContact = String.valueOf(entity.get("contact"));
                            if (entity.containsKey("error_code")) errorCode = String.valueOf(entity.get("error_code"));
                            if (entity.containsKey("error_description")) errorDescription = String.valueOf(entity.get("error_description"));
                            if (entity.containsKey("reason") && errorDescription == null) errorDescription = String.valueOf(entity.get("reason"));
                            break;
                        }
                    }
                }
            }

            // Record event into PostgreSQL razorpay_webhook_events table
            try {
                String eventId = eventHeaderId != null ? eventHeaderId : ("evt_" + System.currentTimeMillis());
                String insertSql = "INSERT INTO public.razorpay_webhook_events (id, event_id, event_type, entity_id, amount, currency, status, customer_email, customer_contact, error_code, error_description, payload_json, signature_valid, created_at) " +
                                   "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, NOW()) ON CONFLICT (id) DO NOTHING";
                jdbcTemplate.update(insertSql, "evt_" + System.currentTimeMillis() + "_" + ((int)(Math.random()*1000)), eventId, event, entityId, amount, currency, status, customerEmail, customerContact, errorCode, errorDescription, rawBody, true);
            } catch (Exception dbErr) {
                System.err.println("Could not persist razorpay webhook event to DB: " + dbErr.getMessage());
            }

            // 1. REFUND EVENTS
            boolean isRefundDone = "refund.processed".equalsIgnoreCase(event);
            if (isRefundDone || "refund.failed".equalsIgnoreCase(event)) {
                if (payloadData != null && payloadData.get("refund") instanceof Map refund
                        && refund.get("entity") instanceof Map entity) {
                    Map notes = entity.get("notes") instanceof Map found ? found : Map.of();
                    String refundId = String.valueOf(entity.get("id"));
                    if (notes.get("return_id") != null || notes.get("order_id") == null) {
                        returnService.refundReported(textOf(notes.get("return_id")), refundId, isRefundDone);
                    } else {
                        orderRefunds.reported(textOf(notes.get("order_id")), refundId, isRefundDone);
                    }
                    syncService.bumpVersion();
                }
            }
            // 2. PAYMENT & ORDER EVENTS
            else if ("payment.captured".equalsIgnoreCase(event) || "order.paid".equalsIgnoreCase(event)) {
                if (payloadData != null && payloadData.containsKey("payment")) {
                    Map<String, Object> paymentObj = (Map<String, Object>) ((Map<String, Object>) payloadData.get("payment")).get("entity");
                    if (paymentObj != null) {
                        String orderId = String.valueOf(paymentObj.get("order_id"));
                        String rzpPaymentId = String.valueOf(paymentObj.get("id"));
                        BigDecimal paidRupees = BigDecimal.valueOf(((Number) paymentObj.get("amount")).longValue(), 2);
                        if (walletTopUps.paid(orderId, rzpPaymentId, paidRupees)) {
                            syncService.bumpVersion();
                            return ResponseEntity.ok(Map.of("status", "ok", "event", event, "received", true));
                        }
                        for (ShopOrder o : orderRepository.findAll()) {
                            if (orderId.equalsIgnoreCase(o.getRazorpayOrderId()) || rzpPaymentId.equalsIgnoreCase(o.getRazorpayPaymentId())) {
                                boolean settledOtherwise = String.valueOf(o.getPaymentStatus()).startsWith("Refund")
                                        || String.valueOf(o.getPaymentStatus()).startsWith("Partially");
                                if (!settledOtherwise) {
                                    o.setPaymentStatus("Paid");
                                    orderRepository.save(o);
                                }
                                syncService.bumpVersion();
                                break;
                            }
                        }
                    }
                }
            } else if ("payment.authorized".equalsIgnoreCase(event)) {
                System.out.println("Razorpay payment authorized: " + entityId);
            } else if ("payment.failed".equalsIgnoreCase(event)) {
                System.err.println("Razorpay payment failed for " + entityId + ": " + errorDescription);
            }
            // 3. DISPUTE EVENTS
            else if (event.startsWith("payment.dispute.")) {
                System.out.println("Razorpay dispute event [" + event + "] for entity " + entityId);
            }
            // 4. DOWNTIME EVENTS
            else if (event.startsWith("payment.downtime.")) {
                System.out.println("Razorpay downtime event [" + event + "]");
            }
            // 5. SETTLEMENT EVENTS
            else if ("settlement.processed".equalsIgnoreCase(event)) {
                System.out.println("Razorpay settlement processed: " + entityId + " Amount: ₹" + amount);
            }

            return ResponseEntity.ok(Map.of("status", "ok", "event", event, "received", true));
        } catch (Exception e) {
            System.err.println("Exception parsing Razorpay webhook payload: " + e.getMessage());
            return ResponseEntity.ok(Map.of("status", "error", "message", "The event could not be processed."));
        }
    }



    // --- VENDORS ---
    @GetMapping("/vendors")
    public ResponseEntity<List<Vendor>> getVendors() {
        return ResponseEntity.ok(vendorRepository.findAll());
    }

    @PostMapping("/vendors")
    @Transactional
    public ResponseEntity<Vendor> createVendor(@RequestBody Vendor vendor) {
        if (vendor.getId() == null || vendor.getId().isEmpty()) {
            vendor.setId("v" + System.currentTimeMillis());
        }
        Vendor saved = vendorRepository.save(vendor);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/vendors/{id}")
    @Transactional
    public ResponseEntity<Vendor> updateVendor(@PathVariable String id, @RequestBody Map<String, Object> body) {
        Vendor vendor = vendorRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Vendor not found: " + id));

        if (body.containsKey("companyName")) vendor.setCompanyName((String) body.get("companyName"));
        if (body.containsKey("contactPerson")) vendor.setContactPerson((String) body.get("contactPerson"));
        if (body.containsKey("email")) vendor.setEmail((String) body.get("email"));
        if (body.containsKey("phone")) vendor.setPhone((String) body.get("phone"));
        if (body.containsKey("revenue") && body.get("revenue") != null) {
            vendor.setRevenue(((Number) body.get("revenue")).doubleValue());
        }
        if (body.containsKey("products")) {
            Object prods = body.get("products");
            if (prods instanceof List) {
                try {
                    com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
                    vendor.setProductsJson(mapper.writeValueAsString(prods));
                } catch (Exception e) {}
            } else if (prods != null) {
                vendor.setProductsJson(prods.toString());
            }
        }

        Vendor saved = vendorRepository.save(vendor);
        syncService.bumpVersion();
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/vendors/{id}")
    @Transactional
    public ResponseEntity<?> deleteVendor(@PathVariable String id) {
        vendorRepository.deleteById(id);
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("message", "Vendor deleted successfully"));
    }

    // --- VENDOR & ADMIN PRODUCTS CATALOG ---
    @GetMapping({"/vendors/products", "/products", "/admin/products"})
    public ResponseEntity<List<Map<String, Object>>> getVendorProducts() {
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        List<Map<String, Object>> result = new ArrayList<>();
        Map<String, Map<String, Object>> idMap = new HashMap<>();
        
        try {
            // 1. Try loading from admin_product_catalog table (Primary database catalog)
            try {
                List<AdminProductCatalog> adminList = adminProductCatalogRepository.findAll();
                for (AdminProductCatalog p : adminList) {
                    if ("DELETED".equalsIgnoreCase(p.getStatus())) {
                        continue;
                    }
                    Map<String, Object> map = new HashMap<>();
                    if (p.getRawJson() != null && !p.getRawJson().isEmpty()) {
                        try { map = mapper.readValue(p.getRawJson(), Map.class); } catch (Exception e) {}
                    }
                    map.put("id", p.getId());
                    if (p.getName() != null) map.put("name", p.getName());
                    if (p.getHouse() != null) map.put("house", p.getHouse());
                    if (p.getBrand() != null) map.put("brand", p.getBrand());
                    if (p.getPrice() != null) map.put("price", p.getPrice());
                    if (p.getOriginalPrice() != null) map.put("originalPrice", p.getOriginalPrice());
                    if (p.getDiscount() != null) map.put("discount", p.getDiscount());
                    if (p.getImage() != null) map.put("image", p.getImage());
                    if (p.getCategory() != null) map.put("category", p.getCategory());
                    if (p.getGender() != null) map.put("gender", p.getGender());
                    if (p.getTag() != null) map.put("tag", p.getTag());
                    if (p.getSku() != null) map.put("sku", p.getSku());
                    if (p.getStatus() != null) map.put("status", p.getStatus());
                    if (p.getVisibility() != null) map.put("visibility", p.getVisibility());
                    if (p.getMaterial() != null) map.put("material", p.getMaterial());
                    if (p.getFabric() != null) map.put("fabric", p.getFabric());
                    if (p.getColor() != null) map.put("color", p.getColor());
                    if (p.getCollections() != null) map.put("collections", p.getCollections());
                    if (p.getOverviewTitle() != null) map.put("overviewTitle", p.getOverviewTitle());
                    if (p.getDescription() != null) map.put("description", p.getDescription());
                    if (p.getDetails() != null) map.put("details", p.getDetails());
                    if (p.getProductInfo() != null) map.put("productInfo", p.getProductInfo());
                    if (p.getInStock() != null) map.put("inStock", p.getInStock());
                    if (p.getIsNew() != null) map.put("isNew", p.getIsNew());
                    if (p.getIsNewArrival() != null) map.put("isNewArrival", p.getIsNewArrival());
                    if (p.getIsTrending() != null) map.put("isTrending", p.getIsTrending());
                    if (p.getIsBestSeller() != null) map.put("isBestSeller", p.getIsBestSeller());
                    if (p.getIsFeatured() != null) map.put("isFeatured", p.getIsFeatured());
                    if (p.getIsRecommended() != null) map.put("isRecommended", p.getIsRecommended());

                    if (p.getImagesJson() != null && !p.getImagesJson().isEmpty() && !map.containsKey("images")) {
                        try { map.put("images", mapper.readValue(p.getImagesJson(), List.class)); } catch(Exception e){}
                    }
                    if (p.getVideosJson() != null && !p.getVideosJson().isEmpty() && !map.containsKey("videos")) {
                        try { map.put("videos", mapper.readValue(p.getVideosJson(), List.class)); } catch(Exception e){}
                    }
                    if (p.getSizesJson() != null && !p.getSizesJson().isEmpty() && !map.containsKey("sizes")) {
                        try { map.put("sizes", mapper.readValue(p.getSizesJson(), List.class)); } catch(Exception e){}
                    }
                    if (p.getTagsJson() != null && !p.getTagsJson().isEmpty() && !map.containsKey("tags")) {
                        try { map.put("tags", mapper.readValue(p.getTagsJson(), List.class)); } catch(Exception e){}
                    }
                    if (p.getStockPerSizeJson() != null && !p.getStockPerSizeJson().isEmpty() && !map.containsKey("stockPerSize")) {
                        try { map.put("stockPerSize", mapper.readValue(p.getStockPerSizeJson(), Map.class)); } catch(Exception e){}
                    }
                    if (p.getCategoriesList() != null && !p.getCategoriesList().isEmpty() && !map.containsKey("categoriesList")) {
                        try { map.put("categoriesList", mapper.readValue(p.getCategoriesList(), List.class)); } catch(Exception e){}
                    }

                    idMap.put(p.getId(), map);
                }
            } catch (Exception adminEx) {
                System.err.println("adminProductCatalogRepository findAll notice: " + adminEx.getMessage());
            }

            // 2. Also check vendorProductRepository
            List<VendorProduct> list = vendorProductRepository.findAll();
            for (VendorProduct p : list) {
                if ("DELETED".equalsIgnoreCase(p.getStatus()) || idMap.containsKey(p.getId())) {
                    continue;
                }
                Map<String, Object> map = new java.util.HashMap<>();
                if (p.getFullJson() != null && !p.getFullJson().isEmpty()) {
                    try {
                        map = mapper.readValue(p.getFullJson(), Map.class);
                    } catch (Exception e) {}
                }
                map.put("id", p.getId());
                if (p.getName() != null) map.put("name", p.getName());
                if (p.getHouse() != null) map.put("house", p.getHouse());
                if (p.getPrice() != null) map.put("price", p.getPrice());
                if (p.getImage() != null) map.put("image", p.getImage());
                if (p.getCategory() != null) map.put("category", p.getCategory());
                if (p.getGender() != null) map.put("gender", p.getGender());
                if (p.getTag() != null) map.put("tag", p.getTag());
                if (p.getSku() != null) map.put("sku", p.getSku());
                if (p.getOriginalPrice() != null) map.put("originalPrice", p.getOriginalPrice());
                if (p.getDiscount() != null) map.put("discount", p.getDiscount());
                if (p.getStatus() != null) map.put("status", p.getStatus());
                if (p.getVisibility() != null) map.put("visibility", p.getVisibility());
                if (p.getMaterial() != null) map.put("material", p.getMaterial());
                if (p.getFabric() != null) map.put("fabric", p.getFabric());
                if (p.getColor() != null) map.put("color", p.getColor());
                if (p.getCollections() != null) map.put("collections", p.getCollections());
                if (p.getOverviewTitle() != null) map.put("overviewTitle", p.getOverviewTitle());
                if (p.getDescription() != null) map.put("description", p.getDescription());
                if (p.getDetails() != null) map.put("details", p.getDetails());
                if (p.getInStock() != null) map.put("inStock", p.getInStock());
                if (p.getIsNew() != null) map.put("isNew", p.getIsNew());
                if (p.getIsNewArrival() != null) map.put("isNewArrival", p.getIsNewArrival());
                if (p.getIsTrending() != null) map.put("isTrending", p.getIsTrending());
                if (p.getIsBestSeller() != null) map.put("isBestSeller", p.getIsBestSeller());
                if (p.getIsFeatured() != null) map.put("isFeatured", p.getIsFeatured());
                if (p.getIsRecommended() != null) map.put("isRecommended", p.getIsRecommended());

                if (p.getImagesJson() != null && !p.getImagesJson().isEmpty() && !map.containsKey("images")) {
                    try { map.put("images", mapper.readValue(p.getImagesJson(), List.class)); } catch(Exception e){}
                }
                if (p.getSizesJson() != null && !p.getSizesJson().isEmpty() && !map.containsKey("sizes")) {
                    try { map.put("sizes", mapper.readValue(p.getSizesJson(), List.class)); } catch(Exception e){}
                }
                if (p.getTagsJson() != null && !p.getTagsJson().isEmpty() && !map.containsKey("tags")) {
                    try { map.put("tags", mapper.readValue(p.getTagsJson(), List.class)); } catch(Exception e){}
                }
                if (p.getStockPerSizeJson() != null && !p.getStockPerSizeJson().isEmpty() && !map.containsKey("stockPerSize")) {
                    try { map.put("stockPerSize", mapper.readValue(p.getStockPerSizeJson(), Map.class)); } catch(Exception e){}
                }
                idMap.put(p.getId(), map);
            }
            // The offer and cash on delivery are kept by the database alone, so a saved product cannot overwrite them.
            for (Map<String, Object> row : jdbcTemplate.queryForList(
                    "SELECT id, cod_enabled, show_card_discount, offer_id, offer_price, offer_limit, offer_used FROM public.admin_product_catalog")) {
                Map<String, Object> product = idMap.get(String.valueOf(row.get("id")));
                if (product != null) {
                    product.put("codEnabled", row.get("cod_enabled"));
                    product.put("showCardDiscount", row.get("show_card_discount"));
                    row.forEach((column, value) -> {
                        if (column.startsWith("offer_")) product.put(column, value);
                    });
                }
            }
            result.addAll(idMap.values());
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            System.err.println("JPA findAll vendor products failed, querying native SQL fallback: " + e.getMessage());
            try {
                List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT id, full_json, name, price, image, category, status FROM vendor_products");
                for (Map<String, Object> row : rows) {
                    if ("DELETED".equalsIgnoreCase(String.valueOf(row.get("status")))) {
                        continue;
                    }
                    Map<String, Object> map = new HashMap<>();
                    String fullJson = (String) row.get("full_json");
                    if (fullJson != null && !fullJson.isEmpty()) {
                        try { map = mapper.readValue(fullJson, Map.class); } catch(Exception ex){}
                    }
                    map.put("id", String.valueOf(row.get("id")));
                    if (row.get("name") != null) map.put("name", String.valueOf(row.get("name")));
                    if (row.get("price") != null) map.put("price", String.valueOf(row.get("price")));
                    if (row.get("image") != null) map.put("image", String.valueOf(row.get("image")));
                    result.add(map);
                }
                return ResponseEntity.ok(result);
            } catch (Exception sqlEx) {
                System.err.println("Native SQL fallback query failed: " + sqlEx.getMessage());
                return ResponseEntity.ok(new ArrayList<>());
            }
        }
    }

    private void syncToAdminProductCatalog(String id, Map<String, Object> body, String jsonStr) {
        try {
            com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
            AdminProductCatalog catalogItem = null;
            try {
                catalogItem = adminProductCatalogRepository.findById(id).orElse(null);
            } catch (Exception e) {}
            if (catalogItem == null) {
                catalogItem = new AdminProductCatalog();
                catalogItem.setId(id);
            }
            if (catalogItem.getRawJson() != null && !catalogItem.getRawJson().isEmpty()) {
                try {
                    Map<String, Object> existingRaw = mapper.readValue(catalogItem.getRawJson(), Map.class);
                    existingRaw.putAll(body);
                    catalogItem.setRawJson(mapper.writeValueAsString(existingRaw));
                } catch (Exception e) {
                    catalogItem.setRawJson(jsonStr);
                }
            } else {
                catalogItem.setRawJson(jsonStr);
            }

            if (body.containsKey("name") && body.get("name") != null && !String.valueOf(body.get("name")).trim().isEmpty()) {
                catalogItem.setName(safeParseString(body.get("name")));
            }
            if (body.containsKey("house")) catalogItem.setHouse(safeParseString(body.get("house")));
            if (body.containsKey("brand")) catalogItem.setBrand(safeParseString(body.get("brand")));
            if (catalogItem.getBrand() == null && catalogItem.getHouse() != null) catalogItem.setBrand(catalogItem.getHouse());
            if (catalogItem.getHouse() == null && catalogItem.getBrand() != null) catalogItem.setHouse(catalogItem.getBrand());

            if (body.containsKey("price")) catalogItem.setPrice(safeParseString(body.get("price")));
            if (body.containsKey("originalPrice")) catalogItem.setOriginalPrice(safeParseString(body.get("originalPrice")));
            if (body.containsKey("discount") && body.get("discount") != null) catalogItem.setDiscount(safeParseInt(body.get("discount")));

            if (body.containsKey("image")) catalogItem.setImage(safeParseString(body.get("image")));
            if (body.containsKey("category")) catalogItem.setCategory(safeParseString(body.get("category")));
            if (body.containsKey("gender")) catalogItem.setGender(safeParseString(body.get("gender")));
            if (body.containsKey("tag")) catalogItem.setTag(safeParseString(body.get("tag")));
            if (body.containsKey("sku")) catalogItem.setSku(safeParseString(body.get("sku")));
            if (body.containsKey("status")) catalogItem.setStatus(safeParseString(body.get("status")));
            if (body.containsKey("visibility")) catalogItem.setVisibility(safeParseString(body.get("visibility")));

            if (body.containsKey("material")) catalogItem.setMaterial(safeParseString(body.get("material")));
            if (body.containsKey("fabric")) catalogItem.setFabric(safeParseString(body.get("fabric")));
            if (body.containsKey("color")) catalogItem.setColor(safeParseString(body.get("color")));
            if (body.containsKey("collections")) catalogItem.setCollections(safeParseString(body.get("collections")));
            if (body.containsKey("overviewTitle")) catalogItem.setOverviewTitle(safeParseString(body.get("overviewTitle")));
            if (body.containsKey("description")) catalogItem.setDescription(safeParseString(body.get("description")));
            if (body.containsKey("details")) catalogItem.setDetails(safeParseString(body.get("details")));
            if (body.containsKey("productInfo")) catalogItem.setProductInfo(safeParseString(body.get("productInfo")));

            if (body.containsKey("inStock")) catalogItem.setInStock(safeParseBoolean(body.get("inStock")));
            if (body.containsKey("isNew")) catalogItem.setIsNew(safeParseBoolean(body.get("isNew")));
            if (body.containsKey("isNewArrival")) catalogItem.setIsNewArrival(safeParseBoolean(body.get("isNewArrival")));
            if (body.containsKey("isTrending")) catalogItem.setIsTrending(safeParseBoolean(body.get("isTrending")));
            if (body.containsKey("isBestSeller")) catalogItem.setIsBestSeller(safeParseBoolean(body.get("isBestSeller")));
            if (body.containsKey("isFeatured")) catalogItem.setIsFeatured(safeParseBoolean(body.get("isFeatured")));
            if (body.containsKey("isRecommended")) catalogItem.setIsRecommended(safeParseBoolean(body.get("isRecommended")));

            if (body.containsKey("customRating")) {
                Object cr = body.get("customRating");
                if (cr != null && !"null".equals(String.valueOf(cr)) && !"".equals(String.valueOf(cr)) && !"none".equalsIgnoreCase(String.valueOf(cr))) {
                    catalogItem.setCustomRating(safeParseDouble(cr));
                } else {
                    catalogItem.setCustomRating(null);
                }
            }
            if (body.containsKey("customReviewCount")) {
                Object crc = body.get("customReviewCount");
                if (crc != null && !"null".equals(String.valueOf(crc)) && !"".equals(String.valueOf(crc)) && !"none".equalsIgnoreCase(String.valueOf(crc))) {
                    catalogItem.setCustomReviewCount(safeParseInt(crc));
                } else {
                    catalogItem.setCustomReviewCount(null);
                }
            }
            if (body.containsKey("rating") && body.get("rating") != null) catalogItem.setRating(safeParseDouble(body.get("rating")));
            if (body.containsKey("reviewCount") && body.get("reviewCount") != null) catalogItem.setReviewCount(safeParseInt(body.get("reviewCount")));
            if (body.containsKey("stockQuantity") && body.get("stockQuantity") != null) catalogItem.setStockQuantity(safeParseInt(body.get("stockQuantity")));

            if (body.containsKey("seoTitle")) catalogItem.setSeoTitle(safeParseString(body.get("seoTitle")));
            if (body.containsKey("seoDescription")) catalogItem.setSeoDescription(safeParseString(body.get("seoDescription")));
            if (body.containsKey("seoKeywords")) catalogItem.setSeoKeywords(safeParseString(body.get("seoKeywords")));

            if (body.containsKey("images")) {
                try { catalogItem.setImagesJson(mapper.writeValueAsString(body.get("images"))); } catch(Exception e){}
            }
            if (body.containsKey("videos")) {
                try { catalogItem.setVideosJson(mapper.writeValueAsString(body.get("videos"))); } catch(Exception e){}
            }
            if (body.containsKey("sizes")) {
                try { catalogItem.setSizesJson(mapper.writeValueAsString(body.get("sizes"))); } catch(Exception e){}
            }
            if (body.containsKey("tags")) {
                try { catalogItem.setTagsJson(mapper.writeValueAsString(body.get("tags"))); } catch(Exception e){}
            }
            if (body.containsKey("stockPerSize")) {
                try { catalogItem.setStockPerSizeJson(mapper.writeValueAsString(body.get("stockPerSize"))); } catch(Exception e){}
            }
            if (body.containsKey("categoriesList")) {
                try { catalogItem.setCategoriesList(mapper.writeValueAsString(body.get("categoriesList"))); } catch(Exception e){}
            }
            if (body.containsKey("productSections")) {
                try { catalogItem.setProductSectionsJson(mapper.writeValueAsString(body.get("productSections"))); } catch(Exception e){}
            }

            adminProductCatalogRepository.saveAndFlush(catalogItem);
        } catch (Exception e) {
            System.err.println("syncToAdminProductCatalog notice: " + e.getMessage());
        }
    }

    @PostMapping({"/vendors/products", "/products", "/admin/products"})
    public ResponseEntity<?> createVendorProduct(@RequestBody Map<String, Object> body) {
        String id = body.containsKey("id") && body.get("id") != null && !String.valueOf(body.get("id")).trim().isEmpty() 
                ? String.valueOf(body.get("id")).trim() 
                : "vnd-" + System.currentTimeMillis() + "-catalog";
        body.put("id", id);
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();

        VendorProduct product = null;
        try {
            product = vendorProductRepository.findById(id).orElse(null);
        } catch (Exception e) {
            System.err.println("findById notice: " + e.getMessage());
        }
        if (product == null) {
            product = new VendorProduct();
            product.setId(id);
        }

        if (product.getFullJson() != null && !product.getFullJson().isEmpty()) {
            try {
                Map<String, Object> existingMap = mapper.readValue(product.getFullJson(), Map.class);
                existingMap.putAll(body);
                body = existingMap;
            } catch (Exception e) {}
        }
        String jsonStr = "";
        try { jsonStr = mapper.writeValueAsString(body); } catch(Exception e){}

        try {
            product.setFullJson(jsonStr);
        } catch (Exception e) {}

        if (body.containsKey("name")) product.setName(safeParseString(body.get("name")));
        if (body.containsKey("house")) product.setHouse(safeParseString(body.get("house")));
        if (body.containsKey("price")) product.setPrice(safeParseString(body.get("price")));
        if (body.containsKey("image")) product.setImage(safeParseString(body.get("image")));
        if (body.containsKey("category")) product.setCategory(safeParseString(body.get("category")));
        if (body.containsKey("gender")) product.setGender(safeParseString(body.get("gender")));
        if (body.containsKey("tag")) product.setTag(safeParseString(body.get("tag")));
        if (body.containsKey("sku")) product.setSku(safeParseString(body.get("sku")));
        if (body.containsKey("originalPrice")) product.setOriginalPrice(safeParseString(body.get("originalPrice")));
        if (body.containsKey("discount") && body.get("discount") != null) product.setDiscount(safeParseInt(body.get("discount")));
        if (body.containsKey("status")) product.setStatus(safeParseString(body.get("status")));
        if (body.containsKey("visibility")) product.setVisibility(safeParseString(body.get("visibility")));
        if (body.containsKey("material")) product.setMaterial(safeParseString(body.get("material")));
        if (body.containsKey("fabric")) product.setFabric(safeParseString(body.get("fabric")));
        if (body.containsKey("color")) product.setColor(safeParseString(body.get("color")));
        if (body.containsKey("collections")) product.setCollections(safeParseString(body.get("collections")));
        if (body.containsKey("overviewTitle")) product.setOverviewTitle(safeParseString(body.get("overviewTitle")));
        if (body.containsKey("description")) product.setDescription(safeParseString(body.get("description")));
        if (body.containsKey("details")) product.setDetails(safeParseString(body.get("details")));
        if (body.containsKey("productInfo")) product.setProductInfo(safeParseString(body.get("productInfo")));
        if (body.containsKey("inStock")) product.setInStock(safeParseBoolean(body.get("inStock")));
        if (body.containsKey("isNew")) product.setIsNew(safeParseBoolean(body.get("isNew")));
        if (body.containsKey("isNewArrival")) product.setIsNewArrival(safeParseBoolean(body.get("isNewArrival")));
        if (body.containsKey("isTrending")) product.setIsTrending(safeParseBoolean(body.get("isTrending")));
        if (body.containsKey("isBestSeller")) product.setIsBestSeller(safeParseBoolean(body.get("isBestSeller")));
        if (body.containsKey("isFeatured")) product.setIsFeatured(safeParseBoolean(body.get("isFeatured")));
        if (body.containsKey("isRecommended")) product.setIsRecommended(safeParseBoolean(body.get("isRecommended")));
        if (body.containsKey("seoTitle")) product.setSeoTitle(safeParseString(body.get("seoTitle")));
        if (body.containsKey("seoDescription")) product.setSeoDescription(safeParseString(body.get("seoDescription")));
        if (body.containsKey("seoKeywords")) product.setSeoKeywords(safeParseString(body.get("seoKeywords")));
        if (body.containsKey("slug") && body.get("slug") != null && !String.valueOf(body.get("slug")).trim().isEmpty()) {
            product.setSlug(String.valueOf(body.get("slug")).trim().toLowerCase());
        } else if (product.getName() != null && !product.getName().trim().isEmpty()) {
            String cleanSlug = product.getName().toLowerCase()
                .replace("—", "-")
                .replace("–", "-")
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
            product.setSlug(cleanSlug);
        }

        if (body.containsKey("customRating")) {
            Object cr = body.get("customRating");
            if (cr != null && !"null".equals(String.valueOf(cr)) && !"".equals(String.valueOf(cr)) && !"none".equalsIgnoreCase(String.valueOf(cr))) {
                product.setCustomRating(safeParseDouble(cr));
            } else {
                product.setCustomRating(null);
            }
        }
        if (body.containsKey("customReviewCount")) {
            Object crc = body.get("customReviewCount");
            if (crc != null && !"null".equals(String.valueOf(crc)) && !"".equals(String.valueOf(crc)) && !"none".equalsIgnoreCase(String.valueOf(crc))) {
                product.setCustomReviewCount(safeParseInt(crc));
            } else {
                product.setCustomReviewCount(null);
            }
        }
        if (body.containsKey("rating") && body.get("rating") != null) product.setRating(safeParseDouble(body.get("rating")));
        if (body.containsKey("reviewCount") && body.get("reviewCount") != null) product.setReviewCount(safeParseInt(body.get("reviewCount")));
        if (body.containsKey("stockQuantity") && body.get("stockQuantity") != null) product.setStockQuantity(safeParseInt(body.get("stockQuantity")));
        if (body.containsKey("units") && body.get("units") != null) product.setUnits(safeParseInt(body.get("units")));
        if (body.containsKey("vendorId")) product.setVendorId(safeParseString(body.get("vendorId")));

        if (body.containsKey("images")) {
            try { product.setImagesJson(mapper.writeValueAsString(body.get("images"))); } catch(Exception e){}
        }
        if (body.containsKey("sizes")) {
            try { product.setSizesJson(mapper.writeValueAsString(body.get("sizes"))); } catch(Exception e){}
        }
        if (body.containsKey("tags")) {
            try { product.setTagsJson(mapper.writeValueAsString(body.get("tags"))); } catch(Exception e){}
        }
        if (body.containsKey("stockPerSize")) {
            try { product.setStockPerSizeJson(mapper.writeValueAsString(body.get("stockPerSize"))); } catch(Exception e){}
        }
        if (body.containsKey("productSections")) {
            try { product.setProductSectionsJson(mapper.writeValueAsString(body.get("productSections"))); } catch(Exception e){}
        }

        try {
            vendorProductRepository.saveAndFlush(product);
        } catch (Exception ex) {
            System.err.println("Primary saveAndFlush failed, using native SQL upsert fallback: " + ex.getMessage());
            try {
                String nameVal = safeParseString(body.get("name"));
                String priceVal = safeParseString(body.get("price"));
                String imageVal = safeParseString(body.get("image"));
                String categoryVal = safeParseString(body.get("category"));
                String statusVal = safeParseString(body.get("status"));
                
                jdbcTemplate.update(
                    "INSERT INTO vendor_products (id, full_json, name, price, image, category, status) VALUES (?, ?, ?, ?, ?, ?, ?) " +
                    "ON CONFLICT (id) DO UPDATE SET full_json = EXCLUDED.full_json, name = EXCLUDED.name, price = EXCLUDED.price, image = EXCLUDED.image, category = EXCLUDED.category, status = EXCLUDED.status",
                    id, jsonStr, nameVal, priceVal, imageVal, categoryVal, statusVal != null ? statusVal : "PUBLISHED"
                );
            } catch (Exception sqlEx) {
                System.err.println("Native SQL fallback upsert failed: " + sqlEx.getMessage());
            }
        }

        // Also persist directly to admin_product_catalog table
        syncToAdminProductCatalog(id, body, jsonStr);

        syncService.bumpVersion();
        return ResponseEntity.ok(body);
    }

    @PutMapping({"/vendors/products/{id}", "/products/{id}", "/admin/products/{id}"})
    public ResponseEntity<?> updateVendorProduct(@PathVariable String id, @RequestBody Map<String, Object> body) {
        body.put("id", id);
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();

        VendorProduct product = null;
        try {
            product = vendorProductRepository.findById(id).orElse(null);
        } catch (Exception e) {
            System.err.println("findById update notice: " + e.getMessage());
        }
        if (product == null) {
            product = new VendorProduct();
            product.setId(id);
        }

        if (product.getFullJson() != null && !product.getFullJson().isEmpty()) {
            try {
                Map<String, Object> existingMap = mapper.readValue(product.getFullJson(), Map.class);
                existingMap.putAll(body);
                body = existingMap;
            } catch (Exception e) {}
        } else {
            try {
                AdminProductCatalog existingCat = adminProductCatalogRepository.findById(id).orElse(null);
                if (existingCat != null && existingCat.getRawJson() != null && !existingCat.getRawJson().isEmpty()) {
                    Map<String, Object> existingMap = mapper.readValue(existingCat.getRawJson(), Map.class);
                    existingMap.putAll(body);
                    body = existingMap;
                }
            } catch (Exception ignored) {}
        }
        String jsonStr = "";
        try { jsonStr = mapper.writeValueAsString(body); } catch(Exception e){}

        try {
            product.setFullJson(jsonStr);
        } catch (Exception e) {}

        if (body.containsKey("name") && body.get("name") != null && !String.valueOf(body.get("name")).trim().isEmpty()) {
            product.setName(safeParseString(body.get("name")));
        }
        if (body.containsKey("house")) product.setHouse(safeParseString(body.get("house")));
        if (body.containsKey("price")) product.setPrice(safeParseString(body.get("price")));
        if (body.containsKey("image")) product.setImage(safeParseString(body.get("image")));
        if (body.containsKey("category")) product.setCategory(safeParseString(body.get("category")));
        if (body.containsKey("gender")) product.setGender(safeParseString(body.get("gender")));
        if (body.containsKey("tag")) product.setTag(safeParseString(body.get("tag")));
        if (body.containsKey("sku")) product.setSku(safeParseString(body.get("sku")));
        if (body.containsKey("originalPrice")) product.setOriginalPrice(safeParseString(body.get("originalPrice")));
        if (body.containsKey("discount") && body.get("discount") != null) product.setDiscount(safeParseInt(body.get("discount")));
        if (body.containsKey("status")) product.setStatus(safeParseString(body.get("status")));
        if (body.containsKey("visibility")) product.setVisibility(safeParseString(body.get("visibility")));
        if (body.containsKey("material")) product.setMaterial(safeParseString(body.get("material")));
        if (body.containsKey("fabric")) product.setFabric(safeParseString(body.get("fabric")));
        if (body.containsKey("color")) product.setColor(safeParseString(body.get("color")));
        if (body.containsKey("collections")) product.setCollections(safeParseString(body.get("collections")));
        if (body.containsKey("overviewTitle")) product.setOverviewTitle(safeParseString(body.get("overviewTitle")));
        if (body.containsKey("description")) product.setDescription(safeParseString(body.get("description")));
        if (body.containsKey("details")) product.setDetails(safeParseString(body.get("details")));
        if (body.containsKey("productInfo")) product.setProductInfo(safeParseString(body.get("productInfo")));
        if (body.containsKey("inStock")) product.setInStock(safeParseBoolean(body.get("inStock")));
        if (body.containsKey("isNew")) product.setIsNew(safeParseBoolean(body.get("isNew")));
        if (body.containsKey("isNewArrival")) product.setIsNewArrival(safeParseBoolean(body.get("isNewArrival")));
        if (body.containsKey("isTrending")) product.setIsTrending(safeParseBoolean(body.get("isTrending")));
        if (body.containsKey("isBestSeller")) product.setIsBestSeller(safeParseBoolean(body.get("isBestSeller")));
        if (body.containsKey("isFeatured")) product.setIsFeatured(safeParseBoolean(body.get("isFeatured")));
        if (body.containsKey("isRecommended")) product.setIsRecommended(safeParseBoolean(body.get("isRecommended")));
        if (body.containsKey("seoTitle")) product.setSeoTitle(safeParseString(body.get("seoTitle")));
        if (body.containsKey("seoDescription")) product.setSeoDescription(safeParseString(body.get("seoDescription")));
        if (body.containsKey("seoKeywords")) product.setSeoKeywords(safeParseString(body.get("seoKeywords")));
        if (body.containsKey("slug") && body.get("slug") != null && !String.valueOf(body.get("slug")).trim().isEmpty()) {
            product.setSlug(String.valueOf(body.get("slug")).trim().toLowerCase());
        } else if (product.getSlug() == null && product.getName() != null && !product.getName().trim().isEmpty()) {
            String cleanSlug = product.getName().toLowerCase()
                .replace("—", "-")
                .replace("–", "-")
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
            product.setSlug(cleanSlug);
        }

        if (body.containsKey("customRating")) {
            Object cr = body.get("customRating");
            if (cr != null && !"null".equals(String.valueOf(cr)) && !"".equals(String.valueOf(cr)) && !"none".equalsIgnoreCase(String.valueOf(cr))) {
                product.setCustomRating(safeParseDouble(cr));
            } else {
                product.setCustomRating(null);
            }
        }
        if (body.containsKey("customReviewCount")) {
            Object crc = body.get("customReviewCount");
            if (crc != null && !"null".equals(String.valueOf(crc)) && !"".equals(String.valueOf(crc)) && !"none".equalsIgnoreCase(String.valueOf(crc))) {
                product.setCustomReviewCount(safeParseInt(crc));
            } else {
                product.setCustomReviewCount(null);
            }
        }
        if (body.containsKey("rating") && body.get("rating") != null) product.setRating(safeParseDouble(body.get("rating")));
        if (body.containsKey("reviewCount") && body.get("reviewCount") != null) product.setReviewCount(safeParseInt(body.get("reviewCount")));
        if (body.containsKey("stockQuantity") && body.get("stockQuantity") != null) product.setStockQuantity(safeParseInt(body.get("stockQuantity")));
        if (body.containsKey("units") && body.get("units") != null) product.setUnits(safeParseInt(body.get("units")));
        if (body.containsKey("vendorId")) product.setVendorId(safeParseString(body.get("vendorId")));

        if (body.containsKey("images")) {
            try { product.setImagesJson(mapper.writeValueAsString(body.get("images"))); } catch(Exception e){}
        }
        if (body.containsKey("sizes")) {
            try { product.setSizesJson(mapper.writeValueAsString(body.get("sizes"))); } catch(Exception e){}
        }
        if (body.containsKey("tags")) {
            try { product.setTagsJson(mapper.writeValueAsString(body.get("tags"))); } catch(Exception e){}
        }
        if (body.containsKey("stockPerSize")) {
            try { product.setStockPerSizeJson(mapper.writeValueAsString(body.get("stockPerSize"))); } catch(Exception e){}
        }
        if (body.containsKey("productSections")) {
            try { product.setProductSectionsJson(mapper.writeValueAsString(body.get("productSections"))); } catch(Exception e){}
        }

        try {
            vendorProductRepository.saveAndFlush(product);
        } catch (Exception ex) {
            System.err.println("Primary saveAndFlush update failed, using native SQL upsert fallback: " + ex.getMessage());
            try {
                String nameVal = safeParseString(body.get("name"));
                String priceVal = safeParseString(body.get("price"));
                String imageVal = safeParseString(body.get("image"));
                String categoryVal = safeParseString(body.get("category"));
                String statusVal = safeParseString(body.get("status"));
                
                jdbcTemplate.update(
                    "INSERT INTO vendor_products (id, full_json, name, price, image, category, status) VALUES (?, ?, ?, ?, ?, ?, ?) " +
                    "ON CONFLICT (id) DO UPDATE SET full_json = EXCLUDED.full_json, name = EXCLUDED.name, price = EXCLUDED.price, image = EXCLUDED.image, category = EXCLUDED.category, status = EXCLUDED.status",
                    id, jsonStr, nameVal, priceVal, imageVal, categoryVal, statusVal != null ? statusVal : "PUBLISHED"
                );
            } catch (Exception sqlEx) {
                System.err.println("Native SQL fallback upsert failed: " + sqlEx.getMessage());
            }
        }

        // Also persist directly to admin_product_catalog table
        syncToAdminProductCatalog(id, body, jsonStr);

        syncService.bumpVersion();
        return ResponseEntity.ok(body);
    }

    @DeleteMapping({"/vendors/products/{id}", "/products/{id}", "/admin/products/{id}"})
    public ResponseEntity<?> deleteVendorProduct(@PathVariable String id) {
        try {
            adminProductCatalogRepository.deleteById(id);
        } catch (Exception e) {}
        try {
            jdbcTemplate.update("DELETE FROM admin_product_catalog WHERE id = ?", id);
        } catch (Exception e) {}

        try {
            jdbcTemplate.update("DELETE FROM vendor_products WHERE id = ?", id);
            vendorProductRepository.deleteById(id);
        } catch (Exception e) {
            try {
                VendorProduct p = vendorProductRepository.findById(id).orElse(null);
                if (p != null) {
                    p.setStatus("DELETED");
                    p.setVisibility("HIDDEN");
                    vendorProductRepository.saveAndFlush(p);
                } else {
                    jdbcTemplate.update("UPDATE vendor_products SET status = 'DELETED', visibility = 'HIDDEN' WHERE id = ?", id);
                }
            } catch (Exception sqlEx) {}
        }
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("message", "Product deleted successfully", "id", id));
    }

    @DeleteMapping({"/vendors/products/clear-all", "/products/clear-all"})
    public ResponseEntity<?> clearAllVendorProducts() {
        try {
            jdbcTemplate.update("DELETE FROM vendor_products");
            vendorProductRepository.deleteAll();
        } catch (Exception e) {
            System.err.println("Clear all products warning: " + e.getMessage());
        }
        syncService.bumpVersion();
        return ResponseEntity.ok(Map.of("message", "All products cleared successfully"));
    }

    private String safeParseString(Object val) {
        if (val == null) return null;
        if (val instanceof String) return (String) val;
        try {
            com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
            return mapper.writeValueAsString(val);
        } catch (Exception e) {
            return String.valueOf(val);
        }
    }

    private int safeParseInt(Object val) {
        if (val == null) return 0;
        if (val instanceof Number) return ((Number) val).intValue();
        try {
            String str = String.valueOf(val).trim();
            if (str.isEmpty()) return 0;
            if (str.contains(".")) {
                return (int) Double.parseDouble(str);
            }
            String digits = str.replaceAll("[^0-9-]", "");
            return digits.isEmpty() ? 0 : Integer.parseInt(digits);
        } catch (Exception e) {
            return 0;
        }
    }

    private double safeParseDouble(Object val) {
        if (val == null) return 0.0;
        if (val instanceof Number) return ((Number) val).doubleValue();
        try {
            String str = String.valueOf(val).trim().replaceAll("[^0-9.-]", "");
            return str.isEmpty() ? 0.0 : Double.parseDouble(str);
        } catch (Exception e) {
            return 0.0;
        }
    }

    private boolean safeParseBoolean(Object val) {
        if (val == null) return false;
        if (val instanceof Boolean) return (Boolean) val;
        return "true".equalsIgnoreCase(String.valueOf(val));
    }

    // --- SHOP OVERVIEW METRICS API ---

    @GetMapping("/overview/metrics")
    public ResponseEntity<Map<String, Object>> getOverviewMetrics(@RequestParam(value = "timeframe", defaultValue = "today") String timeframe) {
        String tf = normalizeTimeframe(timeframe);
        try {
            List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT * FROM public.shop_overview_metrics WHERE id = ? LIMIT 1",
                "metric_" + tf
            );
            if (!rows.isEmpty()) {
                return ResponseEntity.ok(rows.get(0));
            }
        } catch (Exception e) {
            System.err.println("Note reading from shop_overview_metrics: " + e.getMessage());
        }

        Map<String, Object> metrics = calculateMetricsForTimeframe(tf);
        persistOverviewMetrics(metrics);
        return ResponseEntity.ok(metrics);
    }

    @PostMapping("/overview/metrics/refresh")
    public ResponseEntity<Map<String, Object>> refreshOverviewMetrics() {
        String[] timeframes = {"today", "7days", "30days", "all_time"};
        Map<String, Object> result = new HashMap<>();
        for (String tf : timeframes) {
            Map<String, Object> m = calculateMetricsForTimeframe(tf);
            persistOverviewMetrics(m);
            result.put(tf, m);
        }
        return ResponseEntity.ok(result);
    }

    private String normalizeTimeframe(String tf) {
        if (tf == null) return "today";
        String lower = tf.toLowerCase().trim();
        if (lower.contains("7")) return "7days";
        if (lower.contains("30")) return "30days";
        if (lower.contains("all")) return "all_time";
        return "today";
    }

    private Map<String, Object> calculateMetricsForTimeframe(String tf) {
        List<ShopOrder> orders = orderRepository.findAll();
        List<ReturnRequest> returns = returnRequestRepository.findAll();
        List<PlatformUser> users = userRepository.findAll();

        LocalDateTime cutoff;
        LocalDateTime now = LocalDateTime.now();
        if ("today".equals(tf)) {
            cutoff = now.toLocalDate().atStartOfDay();
        } else if ("7days".equals(tf)) {
            cutoff = now.minusDays(7);
        } else if ("30days".equals(tf)) {
            cutoff = now.minusDays(30);
        } else {
            cutoff = LocalDateTime.of(2000, 1, 1, 0, 0);
        }

        List<ShopOrder> scopedOrders = orders.stream()
            .filter(o -> o != null && !"USR-1000".equals(o.getUserId()))
            .filter(o -> {
                LocalDateTime od = o.getOrderDate() != null ? o.getOrderDate() : o.getTransactionDate();
                return od == null || !od.isBefore(cutoff);
            })
            .collect(Collectors.toList());

        List<ReturnRequest> scopedReturns = returns.stream()
            .filter(r -> r != null && !"USR-1000".equals(r.getCustomerId()))
            .collect(Collectors.toList());

        int newUsersCount = (int) users.stream()
            .filter(u -> u != null && !"USR-1000".equals(u.getId()))
            .count();

        double turnover = 0.0;
        double razorpayAmt = 0.0;
        double walletAmt = 0.0;
        double codAmt = 0.0;
        int pendingApproval = 0;
        int inShipping = 0;
        int delivered = 0;
        int declined = 0;

        for (ShopOrder o : scopedOrders) {
            double total = o.getTotal() != null ? o.getTotal().doubleValue() : 0.0;
            turnover += total;

            String pm = o.getPaymentMethod() != null ? o.getPaymentMethod().toLowerCase() : "";
            double rzpPaid = o.getRazorpayAmountPaid() != null ? o.getRazorpayAmountPaid().doubleValue() : 0.0;
            double wltUsed = o.getWalletAmountUsed() != null ? o.getWalletAmountUsed().doubleValue() : 0.0;

            if (rzpPaid > 0 && wltUsed > 0) {
                razorpayAmt += rzpPaid;
                walletAmt += wltUsed;
            } else if (pm.contains("cash") || pm.contains("cod")) {
                codAmt += total;
            } else if (pm.contains("wallet")) {
                walletAmt += total;
            } else {
                razorpayAmt += total;
            }

            String st = o.getStatus() != null ? o.getStatus().toLowerCase() : "";
            if (st.contains("pending") || st.contains("placed") || st.contains("approval")) {
                pendingApproval++;
            } else if (st.contains("transit") || st.contains("shipped") || st.contains("pickup") || st.contains("delivery")) {
                inShipping++;
            } else if (st.contains("delivered")) {
                delivered++;
            } else if (st.contains("cancel") || st.contains("decline") || st.contains("reject")) {
                declined++;
            }
        }

        int totalReturns = scopedReturns.size();
        double pendingRefundAmt = 0.0;
        int pendingRefundCount = 0;
        double settledRefundAmt = 0.0;

        for (ReturnRequest r : returns) {
            double amt = r.getRefundAmount() != null ? r.getRefundAmount().doubleValue() : 0.0;
            String st = r.getStatus() != null ? r.getStatus() : "";
            if ("Item Received".equalsIgnoreCase(st) || "Ready for Refund".equalsIgnoreCase(st)) {
                pendingRefundAmt += amt;
                pendingRefundCount++;
            } else if ("Refund Completed".equalsIgnoreCase(st)) {
                settledRefundAmt += amt;
            }
        }

        double netRevenue = Math.max(0.0, turnover - settledRefundAmt);

        Map<String, Object> m = new HashMap<>();
        m.put("id", "metric_" + tf);
        m.put("timeframe", tf);
        m.put("new_users_count", newUsersCount);
        m.put("total_orders_count", scopedOrders.size());
        m.put("turnover_amount", turnover);
        m.put("net_revenue_amount", netRevenue);
        m.put("delivered_orders_count", delivered);
        m.put("in_shipping_count", inShipping);
        m.put("pending_approval_count", pendingApproval);
        m.put("declined_orders_count", declined);
        m.put("total_returns_count", totalReturns);
        m.put("pending_refund_amount", pendingRefundAmt);
        m.put("pending_refund_count", pendingRefundCount);
        m.put("settled_refund_amount", settledRefundAmt);
        m.put("razorpay_payments_amount", razorpayAmt);
        m.put("wallet_payments_amount", walletAmt);
        m.put("cod_payments_amount", codAmt);
        m.put("last_calculated_at", now.toString());
        return m;
    }

    private void persistOverviewMetrics(Map<String, Object> m) {
        try {
            String sql = "INSERT INTO public.shop_overview_metrics " +
                "(id, timeframe, new_users_count, total_orders_count, turnover_amount, net_revenue_amount, " +
                "delivered_orders_count, in_shipping_count, pending_approval_count, declined_orders_count, " +
                "total_returns_count, pending_refund_amount, pending_refund_count, settled_refund_amount, " +
                "razorpay_payments_amount, wallet_payments_amount, cod_payments_amount, last_calculated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW()) " +
                "ON CONFLICT (id) DO UPDATE SET " +
                "timeframe = EXCLUDED.timeframe, " +
                "new_users_count = EXCLUDED.new_users_count, " +
                "total_orders_count = EXCLUDED.total_orders_count, " +
                "turnover_amount = EXCLUDED.turnover_amount, " +
                "net_revenue_amount = EXCLUDED.net_revenue_amount, " +
                "delivered_orders_count = EXCLUDED.delivered_orders_count, " +
                "in_shipping_count = EXCLUDED.in_shipping_count, " +
                "pending_approval_count = EXCLUDED.pending_approval_count, " +
                "declined_orders_count = EXCLUDED.declined_orders_count, " +
                "total_returns_count = EXCLUDED.total_returns_count, " +
                "pending_refund_amount = EXCLUDED.pending_refund_amount, " +
                "pending_refund_count = EXCLUDED.pending_refund_count, " +
                "settled_refund_amount = EXCLUDED.settled_refund_amount, " +
                "razorpay_payments_amount = EXCLUDED.razorpay_payments_amount, " +
                "wallet_payments_amount = EXCLUDED.wallet_payments_amount, " +
                "cod_payments_amount = EXCLUDED.cod_payments_amount, " +
                "last_calculated_at = NOW()";

            jdbcTemplate.update(sql,
                m.get("id"),
                m.get("timeframe"),
                m.get("new_users_count"),
                m.get("total_orders_count"),
                m.get("turnover_amount"),
                m.get("net_revenue_amount"),
                m.get("delivered_orders_count"),
                m.get("in_shipping_count"),
                m.get("pending_approval_count"),
                m.get("declined_orders_count"),
                m.get("total_returns_count"),
                m.get("pending_refund_amount"),
                m.get("pending_refund_count"),
                m.get("settled_refund_amount"),
                m.get("razorpay_payments_amount"),
                m.get("wallet_payments_amount"),
                m.get("cod_payments_amount")
            );
        } catch (Exception e) {
            System.err.println("Note persisting shop_overview_metrics: " + e.getMessage());
        }
    }
}


