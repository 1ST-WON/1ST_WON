package com.woncoin.issuer.company.controller;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.issuer.company.dto.CompanyDocumentResponse;
import com.woncoin.issuer.company.entity.CompanyDocumentType;
import com.woncoin.issuer.company.service.CompanyDocumentService;
import com.woncoin.issuer.company.service.CompanyService;
import com.woncoin.issuer.global.security.SecurityTestConfig;
import com.woncoin.issuer.global.security.TestTokens;
import com.woncoin.issuer.global.storage.DocumentFile;
import com.woncoin.issuer.global.storage.DocumentFormat;
import com.woncoin.issuer.global.storage.TestDocuments;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.mock.web.MockPart;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

@WebMvcTest(
    controllers = CompanyDocumentController.class,
    properties = "jwt.secret=" + TestTokens.SECRET)
@Import(SecurityTestConfig.class)
class CompanyDocumentControllerTest {

  private static final String URL = "/api/v1/companies/{companyId}/documents";
  private static final String KEY = "document-key-1";
  private static final UUID COMPANY_ID = UUID.fromString("0b6a1a9e-2f4e-4c9b-9a51-3a3c2d1e0f11");
  private static final String DOCUMENT_ID = "7c2e4a10-1b3d-4e5f-8a9b-0c1d2e3f4a5b";

  @Autowired private MockMvc mockMvc;

  @MockitoBean private CompanyDocumentService companyDocumentService;
  @MockitoBean private CompanyService companyService;

  @Test
  void 정상_요청이면_201과_documentId_documentType_version_uploadedAt을_돌려준다() throws Exception {
    // given
    byte[] content = TestDocuments.pdf(128);
    given(
            companyDocumentService.upload(
                eq(1L),
                eq(KEY),
                eq(COMPANY_ID),
                eq(CompanyDocumentType.BUSINESS_REGISTRATION),
                any(DocumentFile.class)))
        .willReturn(
            new CompanyDocumentResponse(
                DOCUMENT_ID,
                CompanyDocumentType.BUSINESS_REGISTRATION,
                0,
                Instant.parse("2026-12-03T01:02:03.123456Z")));

    // when
    ResultActions result =
        mockMvc.perform(
            request(file(content)).part(TestDocuments.documentType("BUSINESS_REGISTRATION")));

    // then
    result
        .andExpect(status().isCreated())
        .andExpect(
            content()
                .json(
                    "{\"documentId\":\""
                        + DOCUMENT_ID
                        + "\",\"documentType\":\"BUSINESS_REGISTRATION\",\"version\":0,"
                        + "\"uploadedAt\":\"2026-12-03T01:02:03.123456Z\"}",
                    JsonCompareMode.STRICT));
    ArgumentCaptor<DocumentFile> captor = ArgumentCaptor.forClass(DocumentFile.class);
    then(companyDocumentService)
        .should()
        .upload(
            eq(1L),
            eq(KEY),
            eq(COMPANY_ID),
            eq(CompanyDocumentType.BUSINESS_REGISTRATION),
            captor.capture());
    assertThat(captor.getValue().content()).isEqualTo(content);
    assertThat(captor.getValue().format()).isEqualTo(DocumentFormat.PDF);
    assertThat(captor.getValue().checksum()).isEqualTo(TestDocuments.sha256(content));
  }

  @ParameterizedTest
  @MethodSource("invalidFiles")
  void 파일이_비었거나_10MiB를_넘거나_PDF_JPG_PNG가_아니면_400_COMMON_001이다(byte[] content) throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        request(file(content)).part(TestDocuments.documentType("OTHER"));

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  static Stream<byte[]> invalidFiles() {
    return Stream.of(
        new byte[0],
        TestDocuments.pdf(TestDocuments.MAX_SIZE + 1),
        TestDocuments.bytes("hello"),
        TestDocuments.bytes(" %PDF-1.7"),
        TestDocuments.bytes("GIF89a......"));
  }

  @Test
  void file_파트가_없으면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        request().part(TestDocuments.documentType("OTHER"));

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void file_파트가_두_개면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        request(file(TestDocuments.pdf(64)), file(TestDocuments.pdf(64)))
            .part(TestDocuments.documentType("OTHER"));

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {"", " OTHER", "OTHER ", "other", "UNKNOWN", "BUSINESS_PLAN", "OTHER\u0000"})
  void documentType이_허용_값과_정확히_같지_않으면_400_COMMON_001이다(String documentType) throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        request(file(TestDocuments.pdf(64))).part(TestDocuments.documentType(documentType));

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void documentType이_없거나_두_번_오면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder missing = request(file(TestDocuments.pdf(64)));
    MockMultipartHttpServletRequestBuilder twice =
        request(file(TestDocuments.pdf(64)))
            .part(TestDocuments.documentType("OTHER"), TestDocuments.documentType("OTHER"));

    // when
    ResultActions missingResult = mockMvc.perform(missing);
    ResultActions twiceResult = mockMvc.perform(twice);

    // then
    expectProblem(missingResult, 400, "COMMON-001");
    expectProblem(twiceResult, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void documentType을_헤더로만_보내면_바인딩하지_않아_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request = request(file(TestDocuments.pdf(64)));
    request.header("documentType", "OTHER");

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void documentType을_쿼리로만_보내면_파트가_없어_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        multipart(URL + "?documentType=OTHER", COMPANY_ID)
            .file(file(TestDocuments.pdf(64)))
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid())
            .header("Idempotency-Key", KEY);

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void documentType이_파트와_쿼리에_모두_있으면_쿼리는_무시하고_파트_값만_쓴다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        multipart(URL + "?documentType=FINANCIAL_STATEMENT", COMPANY_ID)
            .file(file(TestDocuments.pdf(64)))
            .part(TestDocuments.documentType("OTHER"))
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid())
            .header("Idempotency-Key", KEY);

    // when
    mockMvc.perform(request);

    // then
    then(companyDocumentService)
        .should()
        .upload(eq(1L), eq(KEY), eq(COMPANY_ID), eq(CompanyDocumentType.OTHER), any());
  }

  @Test
  void documentType을_파일_파트로_보내면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        request(file(TestDocuments.pdf(64)))
            .part(
                new MockPart("documentType", "type.txt", "OTHER".getBytes(StandardCharsets.UTF_8)));

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void 경로의_companyId가_UUID가_아니면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        multipart(URL, "not-a-uuid")
            .file(file(TestDocuments.pdf(64)))
            .part(TestDocuments.documentType("OTHER"))
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid())
            .header("Idempotency-Key", KEY);

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void multipart가_아니면_415_COMMON_002다() throws Exception {
    // given
    String body = "{\"documentType\":\"OTHER\"}";

    // when
    ResultActions result =
        mockMvc.perform(
            post(URL, COMPANY_ID)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid())
                .header("Idempotency-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));

    // then
    expectProblem(result, 415, "COMMON-002");
    assertNotCalled();
  }

  @Test
  void 토큰이_없으면_401_AUTH_003이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        multipart(URL, COMPANY_ID)
            .file(file(TestDocuments.pdf(64)))
            .part(TestDocuments.documentType("OTHER"))
            .header("Idempotency-Key", KEY);

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 401, "AUTH-003");
    assertNotCalled();
  }

  private void assertNotCalled() {
    then(companyDocumentService)
        .should(never())
        .upload(anyLong(), anyString(), any(), any(), any());
  }

  private static MockMultipartFile file(byte[] content) {
    return new MockMultipartFile("file", "원본.pdf", "application/pdf", content);
  }

  private static MockMultipartHttpServletRequestBuilder request(MockMultipartFile... files) {
    MockMultipartHttpServletRequestBuilder request =
        multipart(URL, COMPANY_ID)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid())
            .header("Idempotency-Key", KEY);
    for (MockMultipartFile file : files) {
      request.file(file);
    }
    return request;
  }
}
