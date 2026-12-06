package com.woncoin.issuer.project;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class ProjectQueryIntegrationTest extends IntegrationTestSupport {

  private static final String URL = "/api/v1/projects";
  private static final Instant BASE_TIME = Instant.parse("2026-12-01T00:00:00Z");

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  private int createdCount;

  @Test
  void 기업_필터는_소속_조건과_함께_항목과_건수를_그_기업으로_제한한다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID mine = createCompany("1111111111", me);
    createProject(mine, "A", "DRAFT");
    createProject(mine, "B", "SUBMITTED");
    createProject(createCompany("3333333333", me), "C", "DRAFT");
    createProject(createCompany("2222222222", createUser("ceo02", "ACTIVE")), "D", "DRAFT");

    // when
    String selected = body(perform(me, get(URL).param("companyId", mine.toString())));

    // then
    assertThat(JsonPath.<List<String>>read(selected, "$.items[*].name"))
        .containsExactlyInAnyOrder("A", "B");
    assertThat(JsonPath.<Integer>read(selected, "$.totalCount")).isEqualTo(2);
  }

  @Test
  void 비소속_기업과_없는_기업으로_거르면_같은_404_COMMON_004다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    createProject(createCompany("1111111111", me), "A", "DRAFT");
    UUID foreign = createCompany("2222222222", createUser("ceo02", "ACTIVE"));
    createProject(foreign, "B", "DRAFT");

    // when
    ResultActions notMember = perform(me, get(URL).param("companyId", foreign.toString()));
    ResultActions missing = perform(me, get(URL).param("companyId", UUID.randomUUID().toString()));

    // then
    expectProblem(notMember, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(body(missing)).isEqualTo(body(notMember));
  }

  @Test
  void 빈_companyId는_지정하지_않은_것과_같다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    createProject(createCompany("1111111111", me), "A", "DRAFT");
    createProject(createCompany("3333333333", me), "B", "DRAFT");

    // when
    String result = body(perform(me, get(URL).param("companyId", "")));

    // then
    assertThat(JsonPath.<Integer>read(result, "$.totalCount")).isEqualTo(2);
  }

  @ParameterizedTest
  @ValueSource(strings = {"not-a-uuid", " 00000000-0000-0000-0000-000000000001"})
  void companyId_형식이_틀리면_400_COMMON_001이다(String companyId) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = perform(me, get(URL).param("companyId", companyId));

    // then
    expectProblem(result, 400, "COMMON-001");
  }

  @Test
  void companyId가_두_번_오면_400_COMMON_001이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID mine = createCompany("1111111111", me);

    // when
    ResultActions result =
        perform(me, get(URL).param("companyId", mine.toString(), mine.toString()));

    // then
    expectProblem(result, 400, "COMMON-001");
  }

  @ParameterizedTest
  @ValueSource(ints = {0, 1, 2})
  void 내_소속_기업만_건수와_목록에_포함한다(int count) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    var expected = new java.util.ArrayList<String>();
    for (int i = 0; i < count; i++) {
      expected.add(createCompany("111111111" + i, me).toString());
    }
    createCompany("2222222222", createUser("ceo02", "ACTIVE"));

    // when
    String result = body(perform(me, get("/api/v1/companies")));

    // then
    assertThat(JsonPath.<List<String>>read(result, "$.items[*].companyId"))
        .containsExactlyInAnyOrderElementsOf(expected);
    assertThat(JsonPath.<Integer>read(result, "$.totalCount")).isEqualTo(count);
  }

  @Test
  void 기업_목록은_page와_size_쿼리만_반영한다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    createCompany("1111111111", me);
    createCompany("1111111112", me);

    // when
    String exact =
        body(perform(me, get("/api/v1/companies").param("page", "1").param("size", "1")));

    // then
    assertThat(JsonPath.<Integer>read(exact, "$.page")).isOne();
    assertThat(JsonPath.<Integer>read(exact, "$.size")).isOne();
    assertThat(JsonPath.<List<?>>read(exact, "$.items")).hasSize(1);
    assertThat(JsonPath.<Integer>read(exact, "$.totalCount")).isEqualTo(2);
  }

  @ParameterizedTest
  @ValueSource(strings = {"!page=1&!size=1", "_page=1&_size=1", "!page=1&_page=x"})
  void 기업_목록은_접두사가_붙은_파라미터로_페이지가_바뀌지_않는다(String query) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    createCompany("1111111111", me);
    createCompany("1111111112", me);

    // when
    String result = body(perform(me, get("/api/v1/companies?" + query)));

    // then
    assertThat(JsonPath.<Integer>read(result, "$.page")).isZero();
    assertThat(JsonPath.<Integer>read(result, "$.size")).isEqualTo(20);
    assertThat(JsonPath.<List<?>>read(result, "$.items")).hasSize(2);
  }

  @Test
  void 기업_목록은_같은_이름의_헤더로_페이지가_바뀌지_않는다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    createCompany("1111111111", me);
    createCompany("1111111112", me);

    // when
    String result =
        body(perform(me, get("/api/v1/companies").header("page", "1").header("size", "1")));

    // then
    assertThat(JsonPath.<Integer>read(result, "$.page")).isZero();
    assertThat(JsonPath.<List<?>>read(result, "$.items")).hasSize(2);
  }

  @Test
  void 토큰_없이_기업_목록을_조회하면_401이다() throws Exception {
    // given
    var request = get("/api/v1/companies");

    // when
    var result = mockMvc.perform(request);

    // then
    result.andExpect(status().isUnauthorized());
  }

  @Test
  void 소속_기업들의_사업만_페이지와_totalCount에_들어가고_타사_사업은_빠진다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    List<String> foreign = createMixedProjects(me);

    // when
    String first = body(perform(me, get(URL).param("page", "0").param("size", "2")));
    String last = body(perform(me, get(URL).param("page", "2").param("size", "2")));

    // then
    assertThat(JsonPath.<List<String>>read(first, "$.items[*].name")).containsExactly("B5", "B4");
    assertThat(JsonPath.<List<String>>read(last, "$.items[*].name")).containsExactly("B1", "B0");
    assertThat(JsonPath.<List<String>>read(first, "$.items[*].projectId"))
        .doesNotContainAnyElementsOf(foreign);
    assertThat(JsonPath.<Integer>read(first, "$.totalCount")).isEqualTo(6);
    assertThat(JsonPath.<Integer>read(last, "$.totalCount")).isEqualTo(6);
  }

  @Test
  void 소속_기업이_없으면_빈_목록이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long other = createUser("ceo02", "ACTIVE");
    createProject(createCompany("1111111111", other), "A", "DRAFT");

    // when
    ResultActions result = perform(me, get(URL));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"items\":[],\"page\":0,\"size\":20,\"totalCount\":0}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void status를_주면_소속_기업의_그_상태_사업만_페이지와_totalCount에_들어간다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    createMixedProjects(me);

    // when
    String first =
        body(perform(me, get(URL).param("status", "DRAFT").param("page", "0").param("size", "2")));
    String second =
        body(perform(me, get(URL).param("status", "DRAFT").param("page", "1").param("size", "2")));

    // then
    assertThat(JsonPath.<List<String>>read(first, "$.items[*].name")).containsExactly("B5", "B4");
    assertThat(JsonPath.<List<String>>read(second, "$.items[*].name")).containsExactly("B3", "B2");
    assertThat(JsonPath.<Integer>read(first, "$.totalCount")).isEqualTo(5);
    assertThat(JsonPath.<Integer>read(second, "$.totalCount")).isEqualTo(5);
  }

  @Test
  void 세_건을_size_2로_나누면_늦게_등록한_순으로_페이지_0은_2건_1은_1건_2는_0건이고_totalCount는_3이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany("1111111111", me);
    String c = createProject(company, "C", "DRAFT");
    String a = createProject(company, "A", "DRAFT");
    String b = createProject(company, "B", "DRAFT");

    // when
    List<String> pages =
        List.of(
            body(perform(me, get(URL).param("page", "0").param("size", "2"))),
            body(perform(me, get(URL).param("page", "1").param("size", "2"))),
            body(perform(me, get(URL).param("page", "2").param("size", "2"))));

    // then
    assertThat(JsonPath.<List<String>>read(pages.get(0), "$.items[*].projectId"))
        .containsExactly(b, a);
    assertThat(JsonPath.<List<String>>read(pages.get(1), "$.items[*].projectId"))
        .containsExactly(c);
    assertThat(JsonPath.<List<String>>read(pages.get(2), "$.items[*].projectId")).isEmpty();
    for (int page = 0; page < 3; page++) {
      assertThat(JsonPath.<Integer>read(pages.get(page), "$.page")).isEqualTo(page);
      assertThat(JsonPath.<Integer>read(pages.get(page), "$.size")).isEqualTo(2);
      assertThat(JsonPath.<Integer>read(pages.get(page), "$.totalCount")).isEqualTo(3);
    }
  }

  @Test
  void page와_size의_곱이_int_범위_안이면_범위_밖_페이지는_200_빈_목록이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    createProject(createCompany("1111111111", me), "A", "DRAFT");

    // when
    ResultActions result = perform(me, get(URL).param("page", "21474836").param("size", "100"));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"items\":[],\"page\":21474836,\"size\":100,\"totalCount\":1}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void 등록_시각이_같으면_id_오름차순으로_정렬한다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany("1111111111", me);
    String larger =
        createProject(company, "A", "DRAFT", "ffffffff-ffff-4fff-8fff-ffffffffffff", BASE_TIME);
    String smaller =
        createProject(company, "B", "DRAFT", "00000000-0000-4000-8000-000000000000", BASE_TIME);

    // when
    ResultActions result = perform(me, get(URL));

    // then
    assertThat(JsonPath.<List<String>>read(body(result), "$.items[*].projectId"))
        .containsExactly(smaller, larger);
  }

  @Test
  void 목록_항목은_정해진_필드만_있고_연결_ID는_null이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    String projectId = createProject(createCompany("1111111111", me), "A", "DRAFT");

    // when
    ResultActions result = perform(me, get(URL));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"items\":[{\"projectId\":\""
                        + projectId
                        + "\",\"name\":\"A\",\"status\":\"DRAFT\",\"offeringId\":null,\"securityId\":null}]"
                        + ",\"page\":0,\"size\":20,\"totalCount\":1}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void 내_사업_상세는_200이고_추가_필드와_문자열_businessCost를_돌려준다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany("1111111111", me);
    String projectId = createProject(company, "A", "APPROVED");

    // when
    ResultActions result = perform(me, get(URL + "/" + projectId));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"projectId\":\""
                        + projectId
                        + "\",\"companyId\":\""
                        + company
                        + "\",\"name\":\"A\",\"summary\":\"요약\",\"fundingPurpose\":\"외주 생산\""
                        + ",\"businessCost\":\"9999999999999999999\",\"status\":\"APPROVED\""
                        + ",\"offeringId\":null,\"securityId\":null,\"issuanceApplicationId\":null}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void 발행_신청한_내_사업_상세는_issuanceApplicationId를_돌려준다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    String projectId = createProject(createCompany("1111111111", me), "A", "APPROVED");
    UUID application = UUID.randomUUID();
    ADMIN_JDBC.update(
        "UPDATE issuer.projects SET issuance_application_id = ? WHERE id = ?",
        application,
        UUID.fromString(projectId));

    // when
    String detail = body(perform(me, get(URL + "/" + projectId)));

    // then
    assertThat(JsonPath.<String>read(detail, "$.issuanceApplicationId"))
        .isEqualTo(application.toString());
  }

  @Test
  void 남의_사업은_발행_신청이_있어도_404_COMMON_004이고_issuanceApplicationId를_노출하지_않는다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long other = createUser("ceo02", "ACTIVE");
    createCompany("1111111111", me);
    String foreign = createProject(createCompany("2222222222", other), "A", "APPROVED");
    UUID application = UUID.randomUUID();
    ADMIN_JDBC.update(
        "UPDATE issuer.projects SET issuance_application_id = ? WHERE id = ?",
        application,
        UUID.fromString(foreign));

    // when
    ResultActions result = perform(me, get(URL + "/" + foreign));

    // then
    expectProblem(result, 404, "COMMON-004");
    assertThat(body(result)).doesNotContain(application.toString());
  }

  @Test
  void Broker_연결_통보로_받은_공모와_종목_ID를_목록과_상세에_돌려준다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    String projectId = createProject(createCompany("1111111111", me), "A", "IN_PROGRESS");
    UUID offering = UUID.randomUUID();
    UUID security = UUID.randomUUID();
    ADMIN_JDBC.update(
        "UPDATE issuer.projects SET offering_id = ?, security_id = ? WHERE id = ?",
        offering,
        security,
        UUID.fromString(projectId));

    // when
    String list = body(perform(me, get(URL)));
    String detail = body(perform(me, get(URL + "/" + projectId)));

    // then
    assertThat(JsonPath.<String>read(list, "$.items[0].offeringId")).isEqualTo(offering.toString());
    assertThat(JsonPath.<String>read(list, "$.items[0].securityId")).isEqualTo(security.toString());
    assertThat(JsonPath.<String>read(detail, "$.offeringId")).isEqualTo(offering.toString());
    assertThat(JsonPath.<String>read(detail, "$.securityId")).isEqualTo(security.toString());
  }

  @Test
  void 남의_사업_상세와_없는_사업_상세는_같은_404_COMMON_004_본문이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long other = createUser("ceo02", "ACTIVE");
    createCompany("1111111111", me);
    String foreign = createProject(createCompany("2222222222", other), "A", "DRAFT");

    String foreignPath = URL + "/" + foreign;
    String missingPath = URL + "/" + UUID.randomUUID();

    // when
    ResultActions notMember = perform(me, get(foreignPath));
    ResultActions missing = perform(me, get(missingPath));

    // then
    expectProblem(notMember, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    Map<String, Object> notMemberBody = JsonPath.read(body(notMember), "$");
    Map<String, Object> missingBody = JsonPath.read(body(missing), "$");
    assertThat(notMemberBody).containsEntry("instance", foreignPath);
    assertThat(missingBody).containsEntry("instance", missingPath);
    notMemberBody.remove("instance");
    missingBody.remove("instance");
    assertThat(missingBody).isEqualTo(notMemberBody);
  }

  @ParameterizedTest
  @ValueSource(strings = {"", "/00000000-0000-4000-8000-000000000000"})
  void 비활성_사용자가_조회하면_403_AUTH_002다(String path) throws Exception {
    // given
    long me = createUser("ceo01", "INACTIVE");
    createProject(
        createCompany("1111111111", me), "A", "DRAFT", "00000000-0000-4000-8000-000000000000");

    // when
    ResultActions result = perform(me, get(URL + path));

    // then
    expectProblem(result, 403, "AUTH-002");
  }

  @ParameterizedTest
  @ValueSource(strings = {"", "/00000000-0000-4000-8000-000000000000"})
  void 토큰의_사용자가_DB에_없으면_401_AUTH_004다(String path) throws Exception {
    // given
    long missingUser = 999999L;

    // when
    ResultActions result = perform(missingUser, get(URL + path));

    // then
    expectProblem(result, 401, "AUTH-004");
  }

  @Test
  void 상세의_하위_경로는_정상_토큰이어도_403_COMMON_003이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    String projectId = createProject(createCompany("1111111111", me), "A", "DRAFT");

    // when
    ResultActions result = perform(me, get(URL + "/" + projectId + "/documents"));

    // then
    expectProblem(result, 403, "COMMON-003");
  }

  @ParameterizedTest
  @ValueSource(strings = {URL, URL + "/00000000-0000-4000-8000-000000000000"})
  void HEAD_요청은_정상_토큰이어도_403이다(String path) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = perform(me, head(path));

    // then
    result.andExpect(status().isForbidden());
  }

  @ParameterizedTest
  @ValueSource(strings = {"POST", "PATCH"})
  void 상세_경로의_POST_PATCH는_정상_토큰이어도_403_COMMON_003이다(String method) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    String projectId = createProject(createCompany("1111111111", me), "A", "DRAFT");

    // when
    ResultActions result =
        perform(
            me,
            request(HttpMethod.valueOf(method), URL + "/" + projectId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"));

    // then
    expectProblem(result, 403, "COMMON-003");
  }

  private List<String> createMixedProjects(long me) {
    long other = createUser("ceo02", "ACTIVE");
    UUID first = createCompany("1111111111", me);
    UUID second = createCompany("2222222222", me);
    UUID foreignCompany = createCompany("3333333333", other);
    createProject(first, "B0", "APPROVED");
    createProject(first, "B1", "DRAFT");
    createProject(second, "B2", "DRAFT");
    createProject(first, "B3", "DRAFT");
    createProject(second, "B4", "DRAFT");
    createProject(first, "B5", "DRAFT");
    return List.of(
        createProject(foreignCompany, "A0", "DRAFT"),
        createProject(foreignCompany, "B15", "DRAFT"),
        createProject(foreignCompany, "B35", "DRAFT"));
  }

  private long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  private UUID createCompany(String businessNumber, long ownerId) {
    UUID companyId =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status) VALUES (?, '원코인', 'APPROVED')"
                + " RETURNING id",
            UUID.class,
            businessNumber);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        companyId,
        ownerId);
    return companyId;
  }

  // 만든 순서대로 1분씩 늦은 등록 시각을 준다. 정렬 기준인 created_at을 DB 기본값에 맡기지 않는다.
  private String createProject(UUID companyId, String name, String status) {
    return createProject(companyId, name, status, UUID.randomUUID().toString());
  }

  private String createProject(UUID companyId, String name, String status, String id) {
    return createProject(
        companyId, name, status, id, BASE_TIME.plus(Duration.ofMinutes(++createdCount)));
  }

  private String createProject(
      UUID companyId, String name, String status, String id, Instant createdAt) {
    ADMIN_JDBC.update(
        "INSERT INTO issuer.projects"
            + " (id, company_id, name, summary, funding_purpose, business_cost, status, created_at)"
            + " VALUES (?::uuid, ?, ?, '요약', '외주 생산', 9999999999999999999, ?, ?)",
        id,
        companyId,
        name,
        status,
        Timestamp.from(createdAt));
    return id;
  }

  private ResultActions perform(long userId, MockHttpServletRequestBuilder request)
      throws Exception {
    return mockMvc.perform(
        request.header(
            HttpHeaders.AUTHORIZATION, "Bearer " + jwtTokenProvider.issue(userId, "USER").value()));
  }

  private static String body(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
