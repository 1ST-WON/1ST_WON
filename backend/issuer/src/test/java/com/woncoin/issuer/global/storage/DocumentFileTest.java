package com.woncoin.issuer.global.storage;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.mock.web.MockMultipartFile;

class DocumentFileTest {

  @ParameterizedTest
  @MethodSource("recognized")
  void 시그니처로_형식을_정하고_파일명과_Content_Type은_보지_않는다(
      byte[] content, DocumentFormat expected, String extension, String contentType) {
    // given
    MockMultipartFile file = new MockMultipartFile("file", "misleading.gif", "image/gif", content);

    // when
    DocumentFile read = DocumentFile.read(file);

    // then
    assertThat(DocumentFile.isAcceptable(file)).isTrue();
    assertThat(read.format()).isEqualTo(expected);
    assertThat(read.format().extension()).isEqualTo(extension);
    assertThat(read.format().contentType()).isEqualTo(contentType);
    assertThat(read.content()).isEqualTo(content);
    assertThat(read.size()).isEqualTo(content.length);
  }

  static Stream<Arguments> recognized() {
    return Stream.of(
        Arguments.of(TestDocuments.pdf(64), DocumentFormat.PDF, "pdf", "application/pdf"),
        Arguments.of(TestDocuments.pdf(5), DocumentFormat.PDF, "pdf", "application/pdf"),
        Arguments.of(TestDocuments.jpg(64), DocumentFormat.JPG, "jpg", "image/jpeg"),
        Arguments.of(TestDocuments.jpg(3), DocumentFormat.JPG, "jpg", "image/jpeg"),
        Arguments.of(TestDocuments.png(64), DocumentFormat.PNG, "png", "image/png"),
        Arguments.of(TestDocuments.png(8), DocumentFormat.PNG, "png", "image/png"));
  }

  @ParameterizedTest
  @MethodSource("unrecognized")
  void 시그니처가_PDF_JPG_PNG가_아니면_받지_않는다(byte[] content) {
    // given
    MockMultipartFile file = new MockMultipartFile("file", "a.pdf", "application/pdf", content);

    // when
    boolean acceptable = DocumentFile.isAcceptable(file);

    // then
    assertThat(acceptable).isFalse();
  }

  static Stream<byte[]> unrecognized() {
    return Stream.of(
        TestDocuments.bytes("plain text pretending to be pdf"),
        TestDocuments.bytes(" %PDF-1.7"),
        TestDocuments.bytes("%PDF"),
        TestDocuments.bytes("%pdf-1.7"),
        TestDocuments.bytes("GIF89a......"),
        new byte[] {'P', 'K', 0x03, 0x04, 0, 0, 0, 0},
        new byte[] {(byte) 0xFF, (byte) 0xD8},
        new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A});
  }

  @Test
  void 크기는_1바이트부터_10MiB까지만_받는다() {
    // given
    MockMultipartFile empty = new MockMultipartFile("file", new byte[0]);
    MockMultipartFile max =
        new MockMultipartFile("file", TestDocuments.pdf(TestDocuments.MAX_SIZE));
    MockMultipartFile over =
        new MockMultipartFile("file", TestDocuments.pdf(TestDocuments.MAX_SIZE + 1));

    // when
    // then
    assertThat(DocumentFile.isAcceptable(empty)).isFalse();
    assertThat(DocumentFile.isAcceptable(max)).isTrue();
    assertThat(DocumentFile.isAcceptable(over)).isFalse();
    assertThat(DocumentFile.isAcceptable(null)).isFalse();
  }

  @Test
  void checksum은_0x_없는_소문자_SHA_256이다() {
    // given
    byte[] content = TestDocuments.pdf(1024);

    // when
    String checksum = DocumentFile.read(new MockMultipartFile("file", content)).checksum();

    // then
    assertThat(checksum).isEqualTo(TestDocuments.sha256(content)).matches("^[0-9a-f]{64}$");
  }
}
