package com.reevibes.ai;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SalesRankingTest extends ApiTestBase {

    @Test
    void anyoneCanReadTheRankingAndCancelledOrdersDoNotCount() throws Exception {
        order("rank-1", "Delivered", "[{\"productId\":\"rank-shirt\",\"qty\":900},{\"productId\":\"rank-cape\",\"qty\":950}]");
        order("rank-2", "Accepted", "[{\"productId\":\"rank-shirt\",\"qty\":100}]");
        order("rank-3", "Shipment Cancelled", "[{\"productId\":\"rank-hidden\",\"qty\":9999}]");
        order("rank-4", "Accepted", "not json");

        Response response = get("/api/products/best-sellers", null);

        assertThat(response.status()).isEqualTo(200);
        assertThat(response.json().get(0).asText()).isEqualTo("rank-shirt");
        assertThat(response.json().get(1).asText()).isEqualTo("rank-cape");
        assertThat(response.body()).doesNotContain("rank-hidden").doesNotContain("900");
        jdbc.update("delete from shop_orders where id like 'rank-%'");
    }

    private void order(String id, String status, String items) {
        jdbc.update("""
                insert into shop_orders (id, user_id, items_json, total, status, address, payment_status, order_date)
                values (?, 'rank-user', ?, 1, ?, 'x', 'Paid', now())
                """, id, items, status);
    }
}
