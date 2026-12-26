package com.reevibes.ai;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Runs SQL the way Supabase's REST API does: as the anon role with the caller's request headers. */
class RowSecurityTest extends ApiTestBase {

    @Autowired private PlatformTransactionManager transactions;

    @Test
    void thePublicKeyAloneReadsNothingPrivate() throws Exception {
        Customer customer = signUp("rls1@example.com");
        jdbc.update("insert into user_addresses values ('ad1', ?, '{}')", customer.id());
        for (String table : List.of("customer_accounts", "shop_orders", "return_requests", "wallet_gift_cards",
                "user_addresses", "user_cart_items", "user_wishlists", "razorpay_webhook_events")) {
            assertThat(asAnon(null, () -> count(table))).as(table).isZero();
        }
        for (String table : List.of("auth_tokens", "admin_accounts", "wallet_redemptions")) {
            assertThatThrownBy(() -> asAnon(null, () -> count(table))).as(table)
                    .isInstanceOf(DataAccessException.class);
        }
        assertThatThrownBy(() -> asAnon(null, () -> jdbc.queryForList("select user_email from product_reviews")))
                .isInstanceOf(DataAccessException.class);
    }

    @Test
    void thePublicKeyAloneChangesNothing() {
        jdbc.update("insert into admin_product_catalog (id, name, price) values ('rls-p', 'P', '100')");

        assertThat(asAnon(null, () -> jdbc.update("update admin_product_catalog set price = '1'"))).isZero();
        assertThat(asAnon(null, () -> count("admin_product_catalog"))).isPositive();
        assertThatThrownBy(() -> asAnon(null, () ->
                jdbc.update("insert into shop_coupons (code, discount, type, expiry_date, usage_limit, "
                        + "user_eligibility, active) values ('FREE', 100, 'percentage', 'unlimited', -1, 'All', true)")))
                .isInstanceOf(DataAccessException.class);
    }

    @Test
    void customersReachOnlyTheirOwnRowsAndCannotRaiseTheirBalance() throws Exception {
        Customer a = signUp("rls2@example.com");
        Customer b = signUp("rls3@example.com");

        assertThat(asAnon(a.token(), () -> count("customer_accounts"))).isEqualTo(1);
        assertThat(asAnon(a.token(), () -> jdbc.update(
                "update customer_accounts set phone = 'x' where id = ?", b.id()))).isZero();
        assertThat(asAnon(a.token(), () -> jdbc.update(
                "update customer_accounts set phone = '55', wallet_balance = 9999, roles = 'Admin'"))).isEqualTo(1);

        assertThat(balance(a.id())).isZero();
        assertThat(jdbc.queryForMap("select phone, roles from customer_accounts where id = ?", a.id()))
                .containsEntry("phone", "55").containsEntry("roles", "General");
        assertThatThrownBy(() -> asAnon(a.token(), () ->
                jdbc.update("insert into user_wishlists values ('w', ?, 'p')", b.id())))
                .isInstanceOf(DataAccessException.class);
    }

    @Test
    void adminsManageEverything() throws Exception {
        Customer customer = signUp("rls4@example.com");
        String admin = adminToken("rls-admin@example.com");

        assertThat(asAnon(admin, () -> jdbc.update(
                "update customer_accounts set wallet_balance = 70 where id = ?", customer.id()))).isEqualTo(1);
        assertThat(balance(customer.id())).isEqualTo(70);
    }

    private int count(String table) {
        return jdbc.queryForObject("select count(*) from " + table, Integer.class);
    }

    private <T> T asAnon(String token, Supplier<T> work) {
        return new TransactionTemplate(transactions).execute(status -> {
            String headers = token == null ? "{}" : "{\"x-reevibes-token\":\"" + token + "\"}";
            jdbc.queryForObject("select set_config('request.headers', ?, true)", String.class, headers);
            jdbc.execute("set local role anon");
            return work.get();
        });
    }
}
