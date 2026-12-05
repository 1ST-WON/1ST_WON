package com.woncoin.issuer.global.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.woncoin.common.security.JwtTokenProvider;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

// 설정을 더하지 않아 BrokerIntegrationTestSupport와 같은 스프링 컨텍스트를 쓴다.
public abstract class IssuerApiTestSupport extends BrokerIntegrationTestSupport {

  protected static final String CHECKSUM = "a".repeat(64);
  protected static final String INTERNAL = "/api/v1/internal/issuer/";

  @Autowired protected MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  protected ResultActions postJson(long userId, String url, String key, String body)
      throws Exception {
    MockHttpServletRequestBuilder request =
        post(url)
            .header(HttpHeaders.AUTHORIZATION, bearer(userId))
            .contentType(MediaType.APPLICATION_JSON)
            .content(body);
    if (key != null) {
      request.header("Idempotency-Key", key);
    }
    return mockMvc.perform(request);
  }

  protected ResultActions getAs(long userId, String url) throws Exception {
    return mockMvc.perform(get(url).header(HttpHeaders.AUTHORIZATION, bearer(userId)));
  }

  private String bearer(long userId) {
    return "Bearer " + jwtTokenProvider.issue(userId, "USER").value();
  }

  protected static long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  protected static UUID createCompany(long ownerId) {
    UUID company =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status)"
                + " VALUES (lpad((floor(random() * 1e10))::bigint::text, 10, '0'), '원코인', 'APPROVED')"
                + " RETURNING id",
            UUID.class);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        company,
        ownerId);
    return company;
  }

  protected static void addMember(UUID company, long userId) {
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        company,
        userId);
  }

  // 같은 순간에 시작해야 잠금·UNIQUE 경합이 실제로 생긴다. 각 요청은 자기 스레드에서 끝까지 실행된다.
  protected static List<ResultActions> concurrently(List<Callable<ResultActions>> requests)
      throws Exception {
    CountDownLatch ready = new CountDownLatch(requests.size());
    CountDownLatch start = new CountDownLatch(1);
    try (ExecutorService executor = Executors.newFixedThreadPool(requests.size())) {
      List<Future<ResultActions>> futures = new ArrayList<>();
      for (Callable<ResultActions> request : requests) {
        futures.add(
            executor.submit(() -> {
              ready.countDown();
              start.await();
              return request.call();
            }));
      }
      ready.await();
      start.countDown();
      List<ResultActions> results = new ArrayList<>();
      for (Future<ResultActions> future : futures) {
        results.add(future.get(10, TimeUnit.SECONDS));
      }
      return results;
    }
  }

  protected static UUID createProject(UUID company, String status, UUID reviewId) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.projects"
            + " (company_id, name, summary, funding_purpose, business_cost, status, current_review_id)"
            + " VALUES (?, 'A', '요약', '목적', 1, ?, ?) RETURNING id",
        UUID.class,
        company,
        status,
        reviewId);
  }

  protected static void linkSecurity(UUID project, UUID security) {
    ADMIN_JDBC.update("UPDATE issuer.projects SET security_id = ? WHERE id = ?", security, project);
  }

  protected static UUID createDocument(UUID project, String type, int version) {
    UUID id = UUID.randomUUID();
    long uploader =
        ADMIN_JDBC.queryForObject(
            "SELECT m.user_id FROM issuer.projects p"
                + " JOIN issuer.company_members m ON m.company_id = p.company_id"
                + " WHERE p.id = ? LIMIT 1",
            Long.class,
            project);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.project_documents"
            + " (id, project_id, document_type, version, object_ref, checksum, uploaded_by)"
            + " VALUES (?, ?, ?, ?, ?, ?, ?)",
        id,
        project,
        type,
        version,
        "project-documents/" + id + ".pdf",
        CHECKSUM,
        uploader);
    return id;
  }

  protected static Map<String, Object> projectRow(UUID id) {
    return ADMIN_JDBC.queryForMap(
        "SELECT status, issuance_application_id, offering_id, security_id"
            + " FROM issuer.projects WHERE id = ?",
        id);
  }

  protected static List<Map<String, Object>> outboxes() {
    return ADMIN_JDBC.queryForList(
        "SELECT event_type, aggregate_id, status, payload::text AS payload"
            + " FROM issuer.integration_outboxes ORDER BY delivery_order");
  }

  protected static int count(String table) {
    return ADMIN_JDBC.queryForObject("SELECT count(*) FROM " + table, Integer.class);
  }

  protected static String body(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
