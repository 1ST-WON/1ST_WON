package com.woncoin.broker.offering.service;

import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.storage.DocumentFile;
import com.woncoin.broker.global.storage.DocumentFingerprint;
import com.woncoin.broker.global.storage.DocumentUploader;
import com.woncoin.broker.global.storage.ObjectStorage;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.offering.repository.OfferingDocumentRepository;
import com.woncoin.broker.offering.repository.OfferingDocumentRepository.View;
import com.woncoin.broker.offering.repository.OfferingRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@RequiredArgsConstructor
public class OfferingDocumentService {
  public enum Kind {
    FILING("filing-results", "filing.pdf"),
    DISCLOSURE("disclosures", "disclosure.pdf");

    private final String route;
    private final String fileName;

    Kind(String route, String fileName) {
      this.route = route;
      this.fileName = fileName;
    }

    public String path(UUID id) {
      return "/api/v1/offerings/" + id + "/" + route;
    }

    public String fileName() {
      return fileName;
    }
  }

  public record Saved(
      UUID offeringId,
      String status,
      long version,
      Instant submittedAt,
      Instant effectiveAt,
      Instant registeredAt,
      String fileUrl) {}

  public record Page<T>(List<T> items, int page, int size, long totalCount) {}

  public record History(String action, Instant at) {}

  public record Filing(
      UUID offeringId,
      String title,
      String companyName,
      String filingType,
      String reference,
      String submissionStatus,
      Instant submittedAt,
      String effectiveStatus,
      Instant effectiveAt,
      String fileUrl,
      List<History> history) {}

  public record Publication(
      UUID offeringId,
      String title,
      String companyName,
      String productType,
      String offeringAmount,
      Instant opensAt,
      Instant closesAt,
      String publicationStatus,
      Instant publishedAt,
      String status,
      long version,
      String riskSummary,
      Integer disclosureVersion,
      String disclosureFileUrl,
      List<History> history) {}

  private final BrokerStaffAccess staff;
  private final OfferingRepository offerings;
  private final OfferingDocumentRepository documents;
  private final BrokerIdempotencyService idempotency;
  private final DocumentUploader uploader;
  private final ObjectStorage storage;
  private final PlatformTransactionManager transactionManager;
  private final Clock clock;
  private final IssuerCompanyClient companies;

  public Page<Filing> filings(String actor, String filter, int page, int size) {
    staff.requireActiveStaff(actor);
    validatePage(page, size, filter, "PENDING", "SUBMITTED");
    Map<UUID, String> names = new HashMap<>();
    var items =
        documents.views(false, filter, page, size).stream()
            .map(view -> filing(view, companyName(view, names)))
            .toList();
    return new Page<>(items, page, size, documents.count(false, filter));
  }

  public Filing filing(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    var view = view(id);
    return filing(view, companyName(view, new HashMap<>()));
  }

  public Page<Publication> publications(String actor, String filter, int page, int size) {
    staff.requireActiveStaff(actor);
    validatePage(page, size, filter, "READY", "COMPLETE");
    Map<UUID, String> names = new HashMap<>();
    var items =
        documents.views(true, filter, page, size).stream()
            .map(view -> publication(view, companyName(view, names)))
            .toList();
    return new Page<>(items, page, size, documents.count(true, filter));
  }

  public Publication publication(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    var view = view(id);
    return publication(view, companyName(view, new HashMap<>()));
  }

  private View view(UUID id) {
    return documents.view(id).orElseThrow(() -> new BusinessException(OfferingErrorCode.NOT_FOUND));
  }

  private String companyName(View view, Map<UUID, String> names) {
    UUID id = view.companyId();
    if (id != null && !names.containsKey(id)) {
      names.put(id, companies.get(id).name());
    }
    return names.get(id);
  }

  private Filing filing(View view, String companyName) {
    String effect =
        view.effectiveAt() == null
            ? null
            : view.effectiveAt().isAfter(clock.instant()) ? "WAITING" : "EFFECTIVE";
    return new Filing(
        view.id(),
        view.title(),
        companyName,
        "MOCK_SECURITIES_FILING",
        view.filingReference(),
        view.filingReference() == null ? "PENDING" : "SUBMITTED",
        view.submittedAt(),
        effect,
        view.effectiveAt(),
        view.filingFile() ? Kind.FILING.path(view.id()) + "/file" : null,
        view.submittedAt() == null
            ? List.of()
            : List.of(new History("FILING_SUBMITTED", view.submittedAt())));
  }

  private Publication publication(View view, String companyName) {
    var history = new ArrayList<History>();
    if (view.disclosureAt() != null) {
      history.add(
          new History(
              view.disclosureVersion() > 1 ? "DISCLOSURE_REPLACED" : "DISCLOSURE_REGISTERED",
              view.disclosureAt()));
    }
    if (view.publishedAt() != null) {
      history.add(new History("PUBLISHED", view.publishedAt()));
    }
    return new Publication(
        view.id(),
        view.title(),
        companyName,
        "INVESTMENT_CONTRACT",
        view.amount(),
        view.opensAt(),
        view.closesAt(),
        view.publishedAt() != null ? "COMPLETE" : "READY",
        view.publishedAt(),
        view.status(),
        view.version(),
        view.riskSummary(),
        view.disclosureAt() == null ? null : view.disclosureVersion(),
        view.disclosureAt() == null ? null : Kind.DISCLOSURE.path(view.id()) + "/file",
        List.copyOf(history));
  }

  private static void validatePage(int page, int size, String filter, String first, String second) {
    if (page < 0
        || size < 1
        || size > 100
        || (filter != null && !filter.equals(first) && !filter.equals(second))) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
  }

  public Saved upload(String actor, String key, UUID id, DocumentFile file) {
    if (key == null || key.isBlank() || key.length() > 255) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    staff.requireActiveStaff(actor);
    Kind kind = Kind.FILING;
    var transaction = new TransactionTemplate(transactionManager);
    return uploader.upload(
        "offerings/" + id,
        file,
        object ->
            transaction.execute(status -> {
              staff.lockActiveStaff(actor);
              return idempotency.execute(
                  actor,
                  kind.path(id),
                  key,
                  DocumentFingerprint.of(id, kind, file),
                  HttpStatus.OK,
                  Saved.class,
                  () -> {
                    var saved = save(id, object.key());
                    object.markSaved();
                    return saved;
                  });
            }),
        documents::references);
  }

  private Saved save(UUID id, String key) {
    var offering =
        offerings
            .lockForPublication(id)
            .orElseThrow(() -> new BusinessException(OfferingErrorCode.NOT_FOUND));
    String status = offering.status();
    Instant at = clock.instant().truncatedTo(ChronoUnit.MICROS);

    if (!"DRAFT".equals(status) && !"FILING_PENDING".equals(status)) {
      throw new BusinessException(OfferingErrorCode.CONFLICT);
    }
    return new Saved(
        id,
        "FILING_APPROVED",
        documents.submitFiling(id, key, at),
        at,
        at,
        at,
        Kind.FILING.path(id) + "/file");
  }

  public byte[] downloadPublicDisclosure(UUID id) {
    offerings
        .publicOffering(id)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    return storage.get(
        documents
            .publicDisclosureDocument(id)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND)));
  }

  public byte[] download(String actor, UUID id, Kind kind) {
    staff.requireActiveStaff(actor);
    String key =
        (kind == Kind.FILING ? documents.filingDocument(id) : documents.disclosureDocument(id))
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    return storage.get(key);
  }
}
