package com.reevibes.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.reevibes.ai.service.ProductBackup;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;

import java.util.HashMap;
import java.util.Map;
import java.util.stream.StreamSupport;

import static org.assertj.core.api.Assertions.assertThat;

/** Vendors and the second copy of the products, on tables laid out like the live ones. */
class ProductBackupTest extends ApiTestBase {

    private static int sequence;

    @Autowired private ProductBackup backups;
    private String admin;
    private String id;

    @BeforeEach
    void shop() throws Exception {
        sequence++;
        admin = adminToken("backup" + sequence + "@example.com");
        id = "backup-" + sequence;
    }

    @Test
    @DisplayName("vendors can be listed, added and changed")
    void vendors_liveTable_work() throws Exception {
        jdbc.update("insert into vendors (id, company_name, revenue) values (?, 'Blank Apparel', 12.50)", id);

        Response listed = get("/api/vendors", admin);
        assertThat(listed.status()).isEqualTo(200);
        assertThat(listed.body()).contains("Blank Apparel");

        assertThat(call(HttpMethod.PUT, "/api/vendors/" + id, admin, Map.of("phone", "123", "revenue", 99.5)).status()).isEqualTo(200);
        assertThat(jdbc.queryForObject("select phone || ' ' || revenue from vendors where id = ?", String.class, id)).isEqualTo("123 99.50");
        assertThat(post("/api/vendors", admin, Map.of("companyName", "New Vendor")).status()).isEqualTo(200);
    }

    @Test
    @DisplayName("every saved product reaches the backup, and a deleted one leaves it")
    void save_product_isBackedUp() throws Exception {
        create("₹1,299");
        assertThat(backup("price")).isEqualTo("1299.00");
        assertThat(backup("vendor_id")).isNotBlank();
        assertThat(json.readTree(backup("full_json")).path("fabric").asText()).isEqualTo("Cotton");

        change(Map.of("name", "Blue Shirt", "price", "999"));
        assertThat(backup("name")).isEqualTo("Blue Shirt");
        assertThat(backup("price")).isEqualTo("999.00");
        assertThat(json.readTree(backup("full_json")).path("fabric").asText()).isEqualTo("Cotton");

        assertThat(call(HttpMethod.DELETE, "/api/products/" + id, admin, null).status()).isEqualTo(200);
        assertThat(jdbc.queryForObject("select count(*) from vendor_products where id = ?", Integer.class, id)).isZero();
    }

    @Test
    @DisplayName("hiding a product does not bring back stock that has been sold")
    void hide_afterASale_keepsTheStock() throws Exception {
        create("500");
        sellDownTo(3);

        change(Map.of("visibility", "HIDDEN"));

        assertThat(catalogue("visibility")).isEqualTo("HIDDEN");
        assertThat(catalogue("stock_quantity")).isEqualTo("3");
        assertThat(json.readTree(catalogue("stock_per_size_json")).path("M").asInt()).isEqualTo(3);
        assertThat(listed().path("stockPerSize").path("M").asInt()).isEqualTo(3);
        assertThat(listed().path("stockQuantity").asInt()).isEqualTo(3);
        assertThat(json.readTree(backup("full_json")).path("stockPerSize").path("M").asInt()).isEqualTo(3);
    }

    @Test
    @DisplayName("an old backup never overwrites the catalogue")
    void change_withOldBackup_usesTheCatalogue() throws Exception {
        create("500");
        jdbc.update("update admin_product_catalog set price = '700', raw_json = replace(raw_json, '500', '700') where id = ?", id);

        change(Map.of("visibility", "HIDDEN"));

        assertThat(catalogue("price")).isEqualTo("700");
        assertThat(backup("price")).isEqualTo("700.00");
    }

    @Test
    @DisplayName("a product that only the backup still has is not offered")
    void list_productOnlyInBackup_isLeftOut() throws Exception {
        create("500");
        jdbc.update("delete from admin_product_catalog where id = ?", id);

        assertThat(listed()).isNull();
    }

    @Test
    @DisplayName("the shop shows the backup while the catalogue cannot be read")
    void list_catalogueBroken_comesFromTheBackup() throws Exception {
        create("₹1,299");
        jdbc.execute("alter table admin_product_catalog rename to catalogue_away");
        try {
            JsonNode product = listed();
            assertThat(product).isNotNull();
            assertThat(product.path("name").asText()).isEqualTo("Red Shirt");
            assertThat(product.path("price").asText()).isEqualTo("₹1,299");
            assertThat(product.path("sizes")).hasSize(1);
        } finally {
            jdbc.execute("alter table catalogue_away rename to admin_product_catalog");
        }
    }

    @Test
    @DisplayName("a start fills in missing products, and one without a price does not hold up the others")
    void copyAll_missingProducts_areFilledIn() throws Exception {
        create("500");
        jdbc.update("delete from vendor_products where id = ?", id);
        jdbc.update("insert into admin_product_catalog (id, name, price) values (?, 'Priceless', 'soon')", id + "-free");

        backups.copyAll();

        assertThat(backup("price")).isEqualTo("500.00");
        assertThat(jdbc.queryForObject("select count(*) from vendor_products where id = ?", Integer.class, id + "-free")).isZero();
    }

    private void create(String price) throws Exception {
        Map<String, Object> product = new HashMap<>(Map.of("id", id, "name", "Red Shirt", "price", price, "category", "Shirts",
                "fabric", "Cotton", "status", "PUBLISHED", "visibility", "VISIBLE", "stockQuantity", 5));
        product.put("sizes", new String[] {"M"});
        product.put("stockPerSize", Map.of("M", 5));
        assertThat(post("/api/products", admin, product).status()).isEqualTo(200);
    }

    private void change(Map<String, Object> changes) throws Exception {
        assertThat(call(HttpMethod.PUT, "/api/products/" + id, admin, changes).status()).isEqualTo(200);
    }

    /** What an order does: it changes the columns, not the stored description. */
    private void sellDownTo(int left) {
        jdbc.update("update admin_product_catalog set stock_per_size_json = ?, stock_quantity = ? where id = ?",
                "{\"M\":" + left + "}", left, id);
    }

    private JsonNode listed() throws Exception {
        return StreamSupport.stream(get("/api/products", null).json().spliterator(), false)
                .filter(product -> id.equals(product.path("id").asText())).findFirst().orElse(null);
    }

    private String backup(String column) {
        return jdbc.queryForObject("select " + column + "::text from vendor_products where id = ?", String.class, id);
    }

    private String catalogue(String column) {
        return jdbc.queryForObject("select " + column + "::text from admin_product_catalog where id = ?", String.class, id);
    }
}
