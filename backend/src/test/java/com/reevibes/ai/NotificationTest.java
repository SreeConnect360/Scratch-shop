package com.reevibes.ai;

import com.reevibes.ai.push.PushGateway;
import com.reevibes.ai.push.PushSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class NotificationTest extends ApiTestBase {

    private static final String BROWSER_KEY = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
    private static final String BROWSER_SECRET = "BTBZMqHH6r4Tts7J_aSIgg";

    @Autowired private PushSender sender;
    @Autowired private PlatformTransactionManager transactions;

    @BeforeEach
    void startEmpty() {
        jdbc.update("delete from shop_notifications");
        jdbc.update("delete from private.push_subscriptions");
        jdbc.update("delete from admin_product_catalog");
        jdbc.update("delete from product_buckets");
        jdbc.update("delete from private.announced_items");
    }

    @Test
    void announcesNewPiecesOnceAndGroupsThoseAddedTogether() {
        addProduct("n1", "1000", "HIDDEN");
        assertThat(titles(null)).isEmpty();

        jdbc.update("update admin_product_catalog set visibility = 'VISIBLE' where id = 'n1'");
        assertThat(titles(null)).containsExactly("New in: Piece n1");

        addProduct("n2", "1000", "VISIBLE");
        assertThat(titles(null)).containsExactly("2 new pieces are in");

        jdbc.update("update admin_product_catalog set visibility = 'HIDDEN' where id = 'n2'");
        jdbc.update("update admin_product_catalog set visibility = 'VISIBLE' where id = 'n2'");
        assertThat(titles(null)).containsExactly("2 new pieces are in");

        jdbc.update("insert into product_buckets (id, name, product_ids, hidden) values ('b1', 'Monsoon', 'n1', false)");
        assertThat(titles(null)).contains("New collection: Monsoon");
        jdbc.update("delete from product_buckets where id = 'b1'");
        assertThat(titles(null)).doesNotContain("New collection: Monsoon");
    }

    @Test
    void tellsPeopleWithThePieceInTheirBagAboutALowerPrice() throws Exception {
        Customer owner = signUp("bag-owner@example.com");
        Customer other = signUp("bag-other@example.com");
        addProduct("d1", "₹1,500", "VISIBLE");
        jdbc.update("delete from shop_notifications");
        fillBag(owner, "d1");

        jdbc.update("update admin_product_catalog set price = '₹1,200' where id = 'd1'");

        assertThat(titles(owner.id())).containsExactly("Price drop: Piece d1");
        assertThat(titles(other.id())).isEmpty();
        assertThat(titles(null)).containsExactly("Now for less: Piece d1");
        assertThat(jdbc.queryForObject("select body from shop_notifications where user_id = ?", String.class, owner.id()))
                .isEqualTo("It is in your bag and now costs ₹1,200 instead of ₹1,500.");

        jdbc.update("update admin_product_catalog set price = '₹1,900' where id = 'd1'");
        assertThat(titles(owner.id())).isEmpty();
        jdbc.update("update admin_product_catalog set discount = 10 where id = 'd1'");
        assertThat(titles(owner.id())).hasSize(1);
        jdbc.update("update admin_product_catalog set stock_quantity = 3, name = 'Renamed' where id = 'd1'");
        assertThat(titles(owner.id())).hasSize(1);
    }

    @Test
    void takesADeletedPieceOutOfEveryBagAndWishlist() throws Exception {
        Customer owner = signUp("deleted-piece@example.com");
        addProduct("gone", "100", "VISIBLE");
        addProduct("kept", "100", "VISIBLE");
        jdbc.update("""
                update customer_accounts set wishlist = '["gone", "kept"]',
                cart = '[{"productId": "gone", "qty": 1}, {"productId": "kept", "qty": 2}]' where id = ?""", owner.id());
        jdbc.update("update platform_users set wishlist = '[\"kept\",\"gone\"]', cart = null where id = ?", owner.id());
        jdbc.update("insert into user_cart_items values ('gone-c', ?, 'gone')", owner.id());
        jdbc.update("insert into user_wishlists values ('gone-w', ?, 'gone')", owner.id());

        jdbc.update("delete from admin_product_catalog where id = 'gone'");

        assertThat(json.readTree(value("select cart::text from customer_accounts where id = ?", owner)).size()).isEqualTo(1);
        assertThat(value("select wishlist::text from customer_accounts where id = ?", owner)).isEqualTo("[\"kept\"]");
        assertThat(value("select wishlist from platform_users where id = ?", owner)).isEqualTo("[\"kept\"]");
        assertThat(value("select count(*)::text from user_cart_items where user_id = ?", owner)).isEqualTo("0");
        assertThat(value("select count(*)::text from user_wishlists where user_id = ?", owner)).isEqualTo("0");
    }

    @Test
    void onlySignedInCustomersReadMessagesAndOnlyAdminsWriteThem() throws Exception {
        Customer a = signUp("reader-a@example.com");
        Customer b = signUp("reader-b@example.com");
        String admin = adminToken("notify-admin@example.com");
        asAnon(admin, () -> jdbc.update("insert into shop_notifications (kind, title) values ('info', 'For all')"));
        asAnon(admin, () -> jdbc.update("insert into shop_notifications (kind, title, user_id) values ('info', 'For a', ?)", a.id()));

        assertThat(asAnon(null, this::count)).isZero();
        assertThat(asAnon(a.token(), this::count)).isEqualTo(2);
        assertThat(asAnon(b.token(), this::count)).isEqualTo(1);
        assertThatThrownBy(() -> asAnon(a.token(), () ->
                jdbc.update("insert into shop_notifications (kind, title) values ('info', 'Spam')")))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> asAnon(admin, () ->
                jdbc.update("insert into shop_notifications (kind, title, link) values ('info', 'Away', '//evil.example')")))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> asAnon(admin, () -> jdbc.queryForList("select * from private.push_keys")))
                .isInstanceOf(DataAccessException.class);
        assertThat(asAnon(a.token(), () -> jdbc.update("insert into notification_state (user_id, read_at) values (?, now())", a.id())))
                .isEqualTo(1);
        assertThatThrownBy(() -> asAnon(a.token(), () -> jdbc.update("insert into notification_state (user_id) values (?)", b.id())))
                .isInstanceOf(DataAccessException.class);
    }

    @Test
    void sendsEachMessageOnceToTheRightBrowsers() throws Exception {
        Customer a = signUp("push-a@example.com");
        Customer b = signUp("push-b@example.com");
        assertThat(subscribe(a, "https://fcm.googleapis.com/fcm/send/a").status()).isEqualTo(200);
        assertThat(subscribe(b, "https://updates.push.services.mozilla.com/wpush/b").status()).isEqualTo(200);
        assertThat(subscribe(b, "https://internal.example.com/x").status()).isEqualTo(400);
        assertThat(subscribe(b, "http://fcm.googleapis.com/x").status()).isEqualTo(400);
        assertThat(post("/api/push/subscriptions", null, Map.of()).status()).isEqualTo(401);
        assertThat(post("/api/push/send", a.token(), Map.of()).status()).isEqualTo(403);
        assertThat(get("/api/push/key", null).json().get("publicKey").asText()).hasSize(87);
        when(pushGateway.send(any(), any())).thenReturn(CompletableFuture.completedFuture(PushGateway.Result.GONE));

        jdbc.update("insert into shop_notifications (kind, title, body, link, user_id) values ('info', 'Hello', 'B', '/', ?)", a.id());
        sender.sendDue();
        sender.sendDue();

        ArgumentCaptor<byte[]> content = ArgumentCaptor.forClass(byte[].class);
        verify(pushGateway, times(1)).send(any(), content.capture());
        assertThat(json.readTree(content.getValue()).get("title").asText()).isEqualTo("Hello");
        assertThat(jdbc.queryForList("select user_id from private.push_subscriptions", String.class)).containsExactly(b.id());
    }

    @Test
    void holdsAutomaticMessagesBackAndSparesBagOwnersASecondOne() throws Exception {
        Customer owner = signUp("push-owner@example.com");
        subscribe(owner, "https://fcm.googleapis.com/fcm/send/owner");
        when(pushGateway.send(any(), any())).thenReturn(CompletableFuture.completedFuture(PushGateway.Result.SENT));
        addProduct("s1", "500", "VISIBLE");
        jdbc.update("delete from shop_notifications");
        fillBag(owner, "s1");
        jdbc.update("update admin_product_catalog set price = '400' where id = 's1'");

        sender.sendDue();
        verify(pushGateway, never()).send(any(), any());
        jdbc.update("update shop_notifications set created_at = now() - interval '5 minutes'");
        sender.sendDue();
        verify(pushGateway, times(1)).send(any(), any());
    }

    @Test
    void refusesToSellAHiddenPiece() throws Exception {
        Customer buyer = signUp("hidden-buyer@example.com");
        jdbc.update("update customer_accounts set wallet_balance = 500 where id = ?", buyer.id());
        addProduct("h1", "100", "HIDDEN");
        Response answer = post("/api/orders", buyer.token(), Map.of("itemsJson", "[{\"productId\":\"h1\",\"name\":\"Piece h1\",\"qty\":1}]",
                "total", 100, "address", "Somewhere", "walletAmountUsed", 100, "razorpayAmountPaid", 0));
        assertThat(answer.status()).isEqualTo(409);
        assertThat(balance(buyer.id())).isEqualTo(500);
    }

    private Response subscribe(Customer customer, String endpoint) throws Exception {
        return post("/api/push/subscriptions", customer.token(),
                Map.of("endpoint", endpoint, "p256dh", BROWSER_KEY, "auth", BROWSER_SECRET));
    }

    private void addProduct(String id, String price, String visibility) {
        jdbc.update("insert into admin_product_catalog (id, name, price, discount, status, visibility, in_stock) "
                + "values (?, ?, ?, 0, 'PUBLISHED', ?, true)", id, "Piece " + id, price, visibility);
    }

    private void fillBag(Customer customer, String productId) {
        jdbc.update("update customer_accounts set cart = jsonb_build_array(jsonb_build_object('productId', ?::text, 'qty', 1)) where id = ?",
                productId, customer.id());
    }

    private List<String> titles(String userId) {
        return jdbc.queryForList("select title from shop_notifications where user_id is not distinct from ?::text",
                String.class, userId);
    }

    private String value(String sql, Customer customer) {
        return jdbc.queryForObject(sql, String.class, customer.id());
    }

    private int count() {
        return jdbc.queryForObject("select count(*) from shop_notifications", Integer.class);
    }

    private <T> T asAnon(String token, Supplier<T> work) {
        return new TransactionTemplate(transactions).execute(status -> {
            jdbc.queryForList("select set_config('request.headers', ?, true)",
                    token == null ? "{}" : "{\"x-reevibes-token\":\"" + token + "\"}");
            jdbc.execute("set local role anon");
            return work.get();
        });
    }
}
