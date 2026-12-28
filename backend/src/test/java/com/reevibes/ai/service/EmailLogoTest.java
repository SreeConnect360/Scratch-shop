package com.reevibes.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class EmailLogoTest {

    @Test
    void everyEmailCarriesTheLogoItShows() throws Exception {
        EmailService service = new EmailService();
        ReflectionTestUtils.setField(service, "fromName", "ReeVibes");
        ReflectionTestUtils.setField(service, "replyToEmail", "help@example.com");

        for (String html : new String[] {service.getOtpEmailTemplate("123456"), service.getWelcomeEmailTemplate("Asha")}) {
            MimeMessage email = service.buildMessage("shop@example.com", "asha@example.com", "Hello", html);
            email.saveChanges();

            MimeMultipart parts = (MimeMultipart) email.getContent();
            MimeBodyPart logo = (MimeBodyPart) parts.getBodyPart(1);
            assertThat(parts.getContentType()).startsWith("multipart/related");
            assertThat(html).contains("cid:reevibes-logo").doesNotContain("cloudinary");
            assertThat(logo.getContentID()).isEqualTo("<reevibes-logo>");
            assertThat(logo.getInputStream().readAllBytes()).startsWith(0x89, 'P', 'N', 'G');
        }
    }
}
