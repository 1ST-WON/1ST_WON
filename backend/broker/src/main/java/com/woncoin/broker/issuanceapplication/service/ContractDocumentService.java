package com.woncoin.broker.issuanceapplication.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.storage.DocumentFile;
import com.woncoin.broker.global.storage.DocumentFingerprint;
import com.woncoin.broker.global.storage.DocumentUploader;
import com.woncoin.broker.global.storage.ObjectStorage;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Action;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractActions;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractDocument;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Contracts;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Status;
import com.woncoin.broker.issuanceapplication.repository.IssuanceApplicationRepository;
import com.woncoin.broker.issuerreport.repository.IssuerReportRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@RequiredArgsConstructor
public class ContractDocumentService {
  private static final String APPLICATIONS = "/api/v1/issuance-applications/";
  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final IssuanceApplicationRepository applications;
  private final IssuerReportRepository reports;
  private final DocumentUploader uploader;
  private final ObjectStorage storage;
  private final PlatformTransactionManager transactionManager;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Contracts versions(String actor, UUID applicationId) {
    staff.requireActiveStaff(actor);
    var detail =
        applications
            .findDetail(applicationId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    var items = applications.contracts(applicationId);
    boolean accepted = !items.isEmpty() && "ACCEPTED".equals(items.getFirst().status());
    boolean approved = detail.status() == Status.APPROVED;
    boolean canPropose = approved && !accepted;
    String scope = APPLICATIONS + applicationId;
    return new Contracts(
        items,
        new ContractActions(
            canPropose ? new Action("POST", scope + "/contract-documents") : null,
            canPropose ? new Action("POST", scope + "/contracts") : null,
            approved && accepted && detail.offeringId() == null
                ? new Action("POST", "/api/v1/offerings")
                : null));
  }

  public ContractDocument upload(String actor, UUID applicationId, String key, DocumentFile file) {
    IdempotencyService.requireValidKey(key);
    staff.requireActiveStaff(actor);
    var transaction = new TransactionTemplate(transactionManager);
    var fingerprint =
        new DocumentFingerprint(applicationId, "CONTRACT", file.checksum(), file.size());
    return uploader.upload(
        "investment-contracts/" + applicationId,
        file,
        object ->
            transaction.execute(status -> {
              staff.lockActiveStaff(actor);
              return idempotency.execute(
                  actor,
                  APPLICATIONS + applicationId + "/contract-documents",
                  key,
                  fingerprint,
                  HttpStatus.CREATED,
                  ContractDocument.class,
                  () -> {
                    var application =
                        applications
                            .lock(applicationId)
                            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
                    if (application.status() != Status.APPROVED
                        || applications
                            .latestContract(applicationId)
                            .filter(contract -> "ACCEPTED".equals(contract.status()))
                            .isPresent()) {
                      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
                    }
                    UUID documentId = UUID.randomUUID();
                    applications.insertDocument(applicationId, documentId, object.key());
                    object.markSaved();
                    return new ContractDocument(documentId);
                  });
            }),
        applications::referencesDocument);
  }

  public byte[] forStaff(String actor, UUID applicationId, UUID contractId) {
    staff.requireActiveStaff(actor);
    return storage.get(
        applications
            .contractPdf(applicationId, contractId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND)));
  }

  public byte[] forIssuer(UUID projectId, UUID scopedProject, UUID contractId, int version) {
    if (!projectId.equals(scopedProject)) throw new BusinessException(CommonErrorCode.NOT_FOUND);
    if (version < 0) throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    return storage.get(
        reports
            .currentContractPdf(projectId, contractId, version)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND)));
  }
}
