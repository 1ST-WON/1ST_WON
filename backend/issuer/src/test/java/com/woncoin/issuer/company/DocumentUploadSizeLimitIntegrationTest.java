package com.woncoin.issuer.company;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.security.TestTokens;
import com.woncoin.issuer.global.storage.TestDocuments;
import com.woncoin.issuer.global.support.StorageIntegrationTestSupport;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

// MockMvc는 multipart 크기 제한을 적용하지 않아 실제 Tomcat으로 보낸다.
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "jwt.secret=" + TestTokens.SECRET)
class DocumentUploadSizeLimitIntegrationTest extends StorageIntegrationTestSupport {

  private static final String BOUNDARY = "won-boundary-7f3a";

  @LocalServerPort private int port;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @Test
  void 실제_서버에서_정확히_10MiB_파일은_201이다() throws Exception {
    // given
    long userId = createUser();
    UUID companyId = createCompany(userId);
    byte[] content = TestDocuments.pdf(TestDocuments.MAX_SIZE);

    // when
    HttpResponse<String> response = send(userId, companyId, content);

    // then
    assertThat(response.statusCode()).isEqualTo(201);
    assertThat(objectKeys()).hasSize(1);
  }

  @Test
  void 실제_서버에서_10MiB를_1바이트라도_넘으면_400_COMMON_001이고_업로드하지_않는다() throws Exception {
    // given
    long userId = createUser();
    UUID companyId = createCompany(userId);
    byte[] content = TestDocuments.pdf(TestDocuments.MAX_SIZE + 1);

    // when
    HttpResponse<String> response = send(userId, companyId, content);

    // then
    assertThat(response.statusCode()).isEqualTo(400);
    assertThat(response.headers().firstValue("Content-Type"))
        .hasValueSatisfying(type -> assertThat(type).startsWith("application/problem+json"));
    assertThat(JsonPath.<String>read(response.body(), "$.code")).isEqualTo("COMMON-001");
    assertThat(response.body()).doesNotContain("Exception");
    assertThat(objectKeys()).isEmpty();
    assertThat(
            ADMIN_JDBC.queryForObject(
                "SELECT count(*) FROM issuer.company_documents", Integer.class))
        .isZero();
  }

  @Test
  void 실제_서버에서_multipart_경계가_없으면_400_COMMON_001이다() throws Exception {
    // given
    long userId = createUser();
    UUID companyId = createCompany(userId);

    // when
    HttpResponse<String> response;
    try (HttpClient client = HttpClient.newHttpClient()) {
      response =
          client.send(
              HttpRequest.newBuilder(
                      URI.create(
                          "http://localhost:"
                              + port
                              + "/api/v1/companies/"
                              + companyId
                              + "/documents"))
                  .header(
                      "Authorization", "Bearer " + jwtTokenProvider.issue(userId, "USER").value())
                  .header("Idempotency-Key", "key-1")
                  .header("Content-Type", "multipart/form-data")
                  .POST(
                      HttpRequest.BodyPublishers.ofByteArray(multipartBody(TestDocuments.pdf(64))))
                  .build(),
              HttpResponse.BodyHandlers.ofString());
    }

    // then
    assertThat(response.statusCode()).isEqualTo(400);
    assertThat(JsonPath.<String>read(response.body(), "$.code")).isEqualTo("COMMON-001");
    assertThat(response.body()).doesNotContain("Exception").doesNotContain("boundary");
    assertThat(objectKeys()).isEmpty();
  }

  private HttpResponse<String> send(long userId, UUID companyId, byte[] content) throws Exception {
    try (HttpClient client = HttpClient.newHttpClient()) {
      return client.send(
          HttpRequest.newBuilder(
                  URI.create(
                      "http://localhost:" + port + "/api/v1/companies/" + companyId + "/documents"))
              .header("Authorization", "Bearer " + jwtTokenProvider.issue(userId, "USER").value())
              .header("Idempotency-Key", "key-1")
              .header("Content-Type", "multipart/form-data; boundary=" + BOUNDARY)
              .POST(HttpRequest.BodyPublishers.ofByteArray(multipartBody(content)))
              .build(),
          HttpResponse.BodyHandlers.ofString());
    }
  }

  private static byte[] multipartBody(byte[] content) {
    ByteArrayOutputStream body = new ByteArrayOutputStream();
    body.writeBytes(
        ("--"
                + BOUNDARY
                + "\r\n"
                + "Content-Disposition: form-data; name=\"documentType\"\r\n\r\n"
                + "OTHER\r\n"
                + "--"
                + BOUNDARY
                + "\r\n"
                + "Content-Disposition: form-data; name=\"file\"; filename=\"a.pdf\"\r\n"
                + "Content-Type: application/pdf\r\n\r\n")
            .getBytes(StandardCharsets.UTF_8));
    body.writeBytes(content);
    body.writeBytes(("\r\n--" + BOUNDARY + "--\r\n").getBytes(StandardCharsets.UTF_8));
    return body.toByteArray();
  }

  private long createUser() {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES ('ceo01', 'USER', 'ACTIVE')"
            + " RETURNING id",
        Long.class);
  }

  private UUID createCompany(long ownerId) {
    UUID companyId =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status)"
                + " VALUES ('1234567890', '원코인', 'APPROVED') RETURNING id",
            UUID.class);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        companyId,
        ownerId);
    return companyId;
  }
}
