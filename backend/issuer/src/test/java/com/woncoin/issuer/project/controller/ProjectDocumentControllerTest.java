package com.woncoin.issuer.project.controller;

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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.issuer.global.security.SecurityTestConfig;
import com.woncoin.issuer.global.security.TestTokens;
import com.woncoin.issuer.global.storage.DocumentFile;
import com.woncoin.issuer.global.storage.TestDocuments;
import com.woncoin.issuer.project.dto.ProjectDocumentResponse;
import com.woncoin.issuer.project.entity.ProjectDocumentType;
import com.woncoin.issuer.project.service.ProjectDocumentService;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

@WebMvcTest(
    controllers = ProjectDocumentController.class,
    properties = "jwt.secret=" + TestTokens.SECRET)
@Import(SecurityTestConfig.class)
class ProjectDocumentControllerTest {

  private static final String URL = "/api/v1/projects/{id}/documents";
  private static final String KEY = "document-key-1";
  private static final UUID PROJECT_ID = UUID.fromString("5d1f6c2a-8b3e-4f7a-9c10-2e4b6a8d0f22");
  private static final String DOCUMENT_ID = "7c2e4a10-1b3d-4e5f-8a9b-0c1d2e3f4a5b";

  @Autowired private MockMvc mockMvc;

  @MockitoBean private ProjectDocumentService projectDocumentService;

  @Test
  void 정상_요청이면_201과_documentId_documentType_version_uploadedAt을_돌려준다() throws Exception {
    // given
    byte[] content = TestDocuments.png(64);
    given(
            projectDocumentService.upload(
                eq(1L),
                eq(KEY),
                eq(PROJECT_ID),
                eq(ProjectDocumentType.COST_ESTIMATE),
                any(DocumentFile.class)))
        .willReturn(
            new ProjectDocumentResponse(
                DOCUMENT_ID,
                ProjectDocumentType.COST_ESTIMATE,
                2,
                Instant.parse("2026-12-03T01:02:03Z")));

    // when
    ResultActions result =
        mockMvc.perform(
            request(PROJECT_ID.toString(), content)
                .part(TestDocuments.documentType("COST_ESTIMATE")));

    // then
    result
        .andExpect(status().isCreated())
        .andExpect(
            content()
                .json(
                    "{\"documentId\":\""
                        + DOCUMENT_ID
                        + "\",\"documentType\":\"COST_ESTIMATE\",\"version\":2,"
                        + "\"uploadedAt\":\"2026-12-03T01:02:03Z\"}",
                    JsonCompareMode.STRICT));
    ArgumentCaptor<DocumentFile> captor = ArgumentCaptor.forClass(DocumentFile.class);
    then(projectDocumentService)
        .should()
        .upload(
            eq(1L),
            eq(KEY),
            eq(PROJECT_ID),
            eq(ProjectDocumentType.COST_ESTIMATE),
            captor.capture());
    assertThat(captor.getValue().content()).isEqualTo(content);
  }

  @ParameterizedTest
  @ValueSource(strings = {"BUSINESS_REGISTRATION", "business_plan", " CONTRACT", ""})
  void documentType이_사업_증빙_허용_값이_아니면_400_COMMON_001이다(String documentType) throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        request(PROJECT_ID.toString(), TestDocuments.pdf(64))
            .part(TestDocuments.documentType(documentType));

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void 내용이_PDF_JPG_PNG가_아니면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        request(PROJECT_ID.toString(), TestDocuments.bytes("PK\u0003\u0004zip"))
            .part(TestDocuments.documentType("OTHER"));

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  @Test
  void 경로의_id가_UUID가_아니면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartHttpServletRequestBuilder request =
        request("123", TestDocuments.pdf(64)).part(TestDocuments.documentType("OTHER"));

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertNotCalled();
  }

  private void assertNotCalled() {
    then(projectDocumentService)
        .should(never())
        .upload(anyLong(), anyString(), any(), any(), any());
  }

  private static MockMultipartHttpServletRequestBuilder request(String id, byte[] content) {
    return multipart(URL, id)
        .file(new MockMultipartFile("file", "원본.pdf", "application/pdf", content))
        .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid())
        .header("Idempotency-Key", KEY);
  }
}
