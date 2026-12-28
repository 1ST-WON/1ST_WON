package com.woncoin.broker.offering.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.io.IOException;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
class ShowcaseDisclosures {
  private static final Pattern OFFERING =
      Pattern.compile("ad(21|22)0001-0000-4000-8000-000000002(101|202|303|404|505|606|707|808)");
  private final boolean enabled;

  ShowcaseDisclosures(@Value("${BROKER_SHOWCASE_PDFS_ENABLED:false}") boolean enabled) {
    this.enabled = enabled;
  }

  Optional<byte[]> read(UUID id, int version, String key) {
    var offering = OFFERING.matcher(id.toString());
    if (!enabled || version != 1 || !offering.matches()) return Optional.empty();
    String bundle = offering.group(1).equals("21") ? "rehearsal" : "judging";
    String code = offering.group(2);
    if (!key.equals("demo/showcase/" + bundle + "/WO" + code + "/stage-2/disclosure-v3.pdf")) {
      return Optional.empty();
    }
    var resource = new ClassPathResource("showcase-disclosures/" + id + "/1.pdf");
    if (!resource.exists()) return Optional.empty();
    try (var stream = resource.getInputStream()) {
      return Optional.of(stream.readAllBytes());
    } catch (IOException failure) {
      throw new BusinessException(CommonErrorCode.INTERNAL_ERROR, failure);
    }
  }
}
