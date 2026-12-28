package com.woncoin.broker.offering.service;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.storage.DocumentFile;
import com.woncoin.broker.global.storage.DocumentFingerprint;
import com.woncoin.broker.global.storage.DocumentUploader;
import com.woncoin.broker.global.storage.ObjectStorage;
import com.woncoin.broker.global.storage.UploadedObject;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.offering.dto.SettlementProgress;
import com.woncoin.broker.offering.repository.OfferingDocumentRepository;
import com.woncoin.broker.offering.repository.OfferingDocumentRepository.View;
import com.woncoin.broker.offering.repository.OfferingRepository;
import com.woncoin.broker.offering.repository.SettlementProgressRepository.Row;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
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
  public enum AttachmentType {
    FILING("filing", "filing.pdf"),
    DISCLOSURE("disclosure", "disclosure.pdf"),
    IP_VALUATION("ipValuation", "ip-valuation.pdf");

    private final String part;
    private final String fileName;

    AttachmentType(String part, String fileName) {
      this.part = part;
      this.fileName = fileName;
    }

    public String part() {
      return part;
    }

    public String fileName() {
      return fileName;
    }
  }

  public record Attachment(AttachmentType type, String fileName, String fileUrl) {}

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
      List<Attachment> attachments,
      List<History> history) {}

  public record Publication(
      UUID offeringId,
      String title,
      String companyName,
      String productType,
      String offeringAmount,
      String targetQuantity,
      String unitPrice,
      String subscriptionLimit,
      int marginRateBps,
      Instant opensAt,
      Instant closesAt,
      String publicationStatus,
      Instant publishedAt,
      String status,
      long version,
      String riskSummary,
      Integer disclosureVersion,
      String disclosureFileUrl,
      List<History> history,
      @JsonInclude(JsonInclude.Include.NON_NULL) SettlementProgress settlement) {}

  private final BrokerStaffAccess staff;
  private final OfferingRepository offerings;
  private final OfferingDocumentRepository documents;
  private final SettlementProgressService settlementProgress;
  private final BrokerIdempotencyService idempotency;
  private final DocumentUploader uploader;
  private final ObjectStorage storage;
  private final ShowcaseDisclosures showcaseDisclosures;
  private final PlatformTransactionManager transactionManager;
  private final Clock clock;
  private final IssuerCompanyClient companies;

  public Page<Filing> filings(String actor, String filter, int page, int size) {
    staff.requireActiveStaff(actor);
    validatePage(page, size, filter, "PENDING", "SUBMITTED");
    Map<UUID, String> names = new HashMap<>();
    var items =
        documents.views(false, filter, page, size).stream()
            .map(view -> filing(view, companyName(view, names), List.of()))
            .toList();
    return new Page<>(items, page, size, documents.count(false, filter));
  }

  public Filing filing(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    var view = view(id);
    return filing(view, companyName(view, new HashMap<>()), attachments(view));
  }

  public Page<Publication> publications(
      String actor, String filter, int page, int size, boolean includeSettlement) {
    staff.requireActiveStaff(actor);
    validatePage(page, size, filter, "READY", "COMPLETE");
    Map<UUID, String> names = new HashMap<>();
    var views = documents.views(true, filter, page, size);
    Map<UUID, Row> progress = includeSettlement ? settlementProgress.rows(views) : Map.of();
    var items =
        views.stream()
            .map(view ->
                publication(
                    view,
                    companyName(view, names),
                    settlementProgress.describe(view, progress.get(view.id()), false)))
            .toList();
    return new Page<>(items, page, size, documents.count(true, filter));
  }

  public Publication publication(String actor, UUID id, boolean includeSettlement) {
    staff.requireActiveStaff(actor);
    var view = view(id);
    Row row = includeSettlement ? settlementProgress.rows(List.of(view)).get(id) : null;
    return publication(
        view, companyName(view, new HashMap<>()), settlementProgress.describe(view, row, true));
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

  private List<Attachment> attachments(View view) {
    if (view.filingId() == null) {
      return List.of();
    }
    String base = Kind.FILING.path(view.id());
    var attachments =
        documents.attachmentTypes(view.filingId()).stream()
            .map(AttachmentType::valueOf)
            .map(type -> new Attachment(type, type.fileName(), base + "/attachments/" + type))
            .toList();
    if (attachments.isEmpty() && view.filingFile()) {
      return List.of(new Attachment(AttachmentType.FILING, Kind.FILING.fileName(), base + "/file"));
    }
    return attachments;
  }

  private Filing filing(View view, String companyName, List<Attachment> attachments) {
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
        attachments,
        view.submittedAt() == null
            ? List.of()
            : List.of(new History("FILING_SUBMITTED", view.submittedAt())));
  }

  private Publication publication(View view, String companyName, SettlementProgress settlement) {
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
        view.targetQuantity(),
        view.unitPrice(),
        view.subscriptionLimit(),
        view.marginRateBps(),
        view.opensAt(),
        view.closesAt(),
        view.publishedAt() != null ? "COMPLETE" : "READY",
        view.publishedAt(),
        view.status(),
        view.version(),
        view.riskSummary(),
        view.disclosureAt() == null ? null : view.disclosureVersion(),
        view.disclosureAt() == null ? null : Kind.DISCLOSURE.path(view.id()) + "/file",
        List.copyOf(history),
        settlement);
  }

  private static void validatePage(int page, int size, String filter, String first, String second) {
    if (page < 0
        || size < 1
        || size > 100
        || (filter != null && !filter.equals(first) && !filter.equals(second))) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
  }

  public Saved upload(String actor, String key, UUID id, Map<AttachmentType, DocumentFile> files) {
    if (key == null
        || key.isBlank()
        || key.length() > 255
        || !files.containsKey(AttachmentType.FILING)
        || !files.containsKey(AttachmentType.DISCLOSURE)
        || files.values().stream().mapToLong(DocumentFile::size).sum() > DocumentFile.MAX_SIZE) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    staff.requireActiveStaff(actor);
    Kind kind = Kind.FILING;
    var transaction = new TransactionTemplate(transactionManager);
    var request =
        files.entrySet().stream()
            .sorted(Map.Entry.comparingByKey())
            .map(entry -> DocumentFingerprint.of(id, entry.getKey(), entry.getValue()))
            .toList();
    return uploadAttachments(
        id,
        files.entrySet().stream().sorted(Map.Entry.comparingByKey()).toList(),
        0,
        new EnumMap<>(AttachmentType.class),
        uploaded ->
            transaction.execute(status -> {
              staff.lockActiveStaff(actor);
              return idempotency.execute(
                  actor,
                  kind.path(id),
                  key,
                  request,
                  HttpStatus.OK,
                  Saved.class,
                  () -> {
                    Map<String, String> keys = new LinkedHashMap<>();
                    uploaded.forEach((type, object) -> keys.put(type.name(), object.key()));
                    var saved = save(id, keys);
                    uploaded.values().forEach(UploadedObject::markSaved);
                    return saved;
                  });
            }));
  }

  private Saved uploadAttachments(
      UUID id,
      List<Map.Entry<AttachmentType, DocumentFile>> files,
      int index,
      Map<AttachmentType, UploadedObject> uploaded,
      java.util.function.Function<Map<AttachmentType, UploadedObject>, Saved> save) {
    if (index == files.size()) {
      return save.apply(uploaded);
    }
    var file = files.get(index);
    return uploader.upload(
        "offerings/" + id,
        file.getValue(),
        object -> {
          uploaded.put(file.getKey(), object);
          return uploadAttachments(id, files, index + 1, uploaded, save);
        },
        documents::references);
  }

  private Saved save(UUID id, Map<String, String> keys) {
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
        documents.submitFiling(id, keys, at),
        at,
        at,
        at,
        Kind.FILING.path(id) + "/file");
  }

  public byte[] downloadPublicDisclosure(UUID id) {
    offerings
        .publicOffering(id)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    var document =
        documents
            .publicDisclosureDocument(id)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    return showcaseDisclosures
        .read(id, document.version(), document.key())
        .orElseGet(() -> storage.get(document.key()));
  }

  public byte[] download(String actor, UUID id, Kind kind) {
    staff.requireActiveStaff(actor);
    String key =
        (kind == Kind.FILING ? documents.filingDocument(id) : documents.disclosureDocument(id))
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    return storage.get(key);
  }

  public byte[] downloadAttachment(String actor, UUID id, AttachmentType type) {
    staff.requireActiveStaff(actor);
    var view = view(id);
    if (view.filingId() == null) {
      throw new BusinessException(CommonErrorCode.NOT_FOUND);
    }
    return storage.get(
        documents
            .attachment(view.filingId(), type.name())
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND)));
  }
}
