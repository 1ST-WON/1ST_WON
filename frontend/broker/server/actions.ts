import * as module0 from "../src/features/allocation-mgmt/operations";
import * as module1 from "../src/features/applications/operations";
import * as module2 from "../src/features/business-closure/operations";
import * as module3 from "../src/features/chain-admin/operations";
import * as module4 from "../src/features/companies/operations";
import * as module5 from "../src/features/contracts/operations";
import * as module6 from "../src/features/distribution/operations";
import * as module7 from "../src/features/filings/operations";
import * as module8 from "../src/features/issuance/operations";
import * as module9 from "../src/features/issuance-requests/operations";
import * as module10 from "../src/features/ledger-issues/operations";
import * as module11 from "../src/features/listing-support/operations";
import * as module12 from "../src/features/offering-publish/operations";
import * as module13 from "../src/features/offering-terms/operations";
import * as module14 from "../src/features/offerings/operations";
import * as module15 from "../src/features/payment-refund/operations";
import * as module16 from "../src/features/payout/operations";
import * as module17 from "../src/features/products/operations";
import * as module18 from "../src/features/registrations/operations";
import * as module19 from "../src/features/subscription-status/operations";
import * as module20 from "../src/features/subscriptions/operations";
import * as module21 from "../src/features/token-issuance/operations";
import * as module22 from "../src/features/trade-settlement/operations";

export const actions = {
  "features/allocation-mgmt/actions/executeAllocationAction":
    module0.executeAllocationAction,
  "features/allocation-mgmt/actions/finalizeAllocationAction":
    module0.finalizeAllocationAction,
  "features/applications/actions/updateDocumentStatusAction":
    module1.updateDocumentStatusAction,
  "features/applications/actions/recordDocumentViewAction":
    module1.recordDocumentViewAction,
  "features/applications/actions/requestSupplementAction":
    module1.requestSupplementAction,
  "features/applications/actions/receiveApplicationAction":
    module1.receiveApplicationAction,
  "features/applications/actions/confirmReviewAction":
    module1.confirmReviewAction,
  "features/applications/actions/rejectAction": module1.rejectAction,
  "features/applications/actions/saveChecklistAction":
    module1.saveChecklistAction,
  "features/applications/actions/requestExternalValuationAction":
    module1.requestExternalValuationAction,
  "features/applications/actions/approveIpValuationAction":
    module1.approveIpValuationAction,
  "features/applications/actions/returnIpValuationAction":
    module1.returnIpValuationAction,
  "features/business-closure/actions/enterStandbyAction":
    module2.enterStandbyAction,
  "features/business-closure/actions/registerBurnApprovalAction":
    module2.registerBurnApprovalAction,
  "features/business-closure/actions/reconcileClosureAction":
    module2.reconcileClosureAction,
  "features/chain-admin/actions/createSecurityAction":
    module3.createSecurityAction,
  "features/chain-admin/actions/registerChainAction":
    module3.registerChainAction,
  "features/chain-admin/actions/verifyInvestorAction":
    module3.verifyInvestorAction,
  "features/chain-admin/actions/bindWalletAction": module3.bindWalletAction,
  "features/chain-admin/actions/registerIdentityAction":
    module3.registerIdentityAction,
  "features/companies/actions/approveCompanyAction":
    module4.approveCompanyAction,
  "features/companies/actions/rejectCompanyAction": module4.rejectCompanyAction,
  "features/companies/actions/requestSupplementAction":
    module4.requestSupplementAction,
  "features/companies/actions/saveMemoAction": module4.saveMemoAction,
  "features/companies/actions/setCheckAction": module4.setCheckAction,
  "features/contracts/actions/createContractAction":
    module5.createContractAction,
  "features/contracts/actions/updateTermsAction": module5.updateTermsAction,
  "features/contracts/actions/requestReviewAction": module5.requestReviewAction,
  "features/contracts/actions/completeSigningAction":
    module5.completeSigningAction,
  "features/contracts/actions/requestChangeAction": module5.requestChangeAction,
  "features/contracts/actions/saveContractMemoAction":
    module5.saveContractMemoAction,
  "features/distribution/actions/startReviewAction": module6.startReviewAction,
  "features/distribution/actions/confirmReportAction":
    module6.confirmReportAction,
  "features/distribution/actions/rejectReportAction":
    module6.rejectReportAction,
  "features/distribution/actions/createRoundAction": module6.createRoundAction,
  "features/distribution/actions/executePayoutAction":
    module6.executePayoutAction,
  "features/distribution/actions/retryPayoutAction": module6.retryPayoutAction,
  "features/filings/actions/submitFilingAction": module7.submitFilingAction,
  "features/filings/actions/startReviewAction": module7.startReviewAction,
  "features/filings/actions/acceptFilingAction": module7.acceptFilingAction,
  "features/filings/actions/requestCorrectionAction":
    module7.requestCorrectionAction,
  "features/filings/actions/registerEffectAction": module7.registerEffectAction,
  "features/issuance/actions/requestIssuanceAction":
    module8.requestIssuanceAction,
  "features/issuance/actions/mockKostoAction": module8.mockKostoAction,
  "features/issuance/actions/mockDepositoryAction":
    module8.mockDepositoryAction,
  "features/issuance-requests/actions/receiveRequestAction":
    module9.receiveRequestAction,
  "features/issuance-requests/actions/linkContractAction":
    module9.linkContractAction,
  "features/issuance-requests/actions/rejectRequestAction":
    module9.rejectRequestAction,
  "features/issuance-requests/actions/saveRequestMemoAction":
    module9.saveRequestMemoAction,
  "features/ledger-issues/actions/checkOriginalAction":
    module10.checkOriginalAction,
  "features/ledger-issues/actions/retryIssueAction": module10.retryIssueAction,
  "features/ledger-issues/actions/correctionAction": module10.correctionAction,
  "features/listing-support/actions/restrictTradingAction":
    module11.restrictTradingAction,
  "features/listing-support/actions/resumeTradingAction":
    module11.resumeTradingAction,
  "features/listing-support/actions/activateTradingAction":
    module11.activateTradingAction,
  "features/offering-publish/actions/savePublicInfoAction":
    module12.savePublicInfoAction,
  "features/offering-publish/actions/completeReviewAction":
    module12.completeReviewAction,
  "features/offering-publish/actions/publishAction": module12.publishAction,
  "features/offering-publish/actions/cancelPublicationAction":
    module12.cancelPublicationAction,
  "features/offering-terms/actions/saveDraftAction": module13.saveDraftAction,
  "features/offering-terms/actions/requestReviewAction":
    module13.requestReviewAction,
  "features/offering-terms/actions/confirmConditionsAction":
    module13.confirmConditionsAction,
  "features/offerings/actions/saveFilingDraftAction":
    module14.saveFilingDraftAction,
  "features/offerings/actions/submitFilingAction": module14.submitFilingAction,
  "features/offerings/actions/mockFilingResponseAction":
    module14.mockFilingResponseAction,
  "features/offerings/actions/registerProspectusAction":
    module14.registerProspectusAction,
  "features/offerings/actions/recordDueDiligenceAction":
    module14.recordDueDiligenceAction,
  "features/offerings/actions/schedulePublicationAction":
    module14.schedulePublicationAction,
  "features/offerings/actions/cancelPublicationAction":
    module14.cancelPublicationAction,
  "features/payment-refund/actions/completeProcessingAction":
    module15.completeProcessingAction,
  "features/payout/actions/registerPlanAction": module16.registerPlanAction,
  "features/payout/actions/requestPayoutAction": module16.requestPayoutAction,
  "features/payout/actions/completePayoutAction": module16.completePayoutAction,
  "features/products/actions/saveOfferingTermsAction":
    module17.saveOfferingTermsAction,
  "features/products/actions/saveJointVentureStructureAction":
    module17.saveJointVentureStructureAction,
  "features/products/actions/saveSubscriptionLimitAction":
    module17.saveSubscriptionLimitAction,
  "features/products/actions/checkSubscriptionAction":
    module17.checkSubscriptionAction,
  "features/registrations/actions/requestRegistrationAction":
    module18.requestRegistrationAction,
  "features/registrations/actions/startRegistrationProcessingAction":
    module18.startRegistrationProcessingAction,
  "features/registrations/actions/approveRegistrationAction":
    module18.approveRegistrationAction,
  "features/registrations/actions/rejectRegistrationAction":
    module18.rejectRegistrationAction,
  "features/subscription-status/actions/closeSubscriptionAction":
    module19.closeSubscriptionAction,
  "features/subscriptions/actions/mockSubscribeAction":
    module20.mockSubscribeAction,
  "features/subscriptions/actions/confirmClosingAction":
    module20.confirmClosingAction,
  "features/subscriptions/actions/runAllocationAction":
    module20.runAllocationAction,
  "features/subscriptions/actions/confirmAllocationAction":
    module20.confirmAllocationAction,
  "features/subscriptions/actions/processRefundsAction":
    module20.processRefundsAction,
  "features/token-issuance/actions/lockIssuanceManifestAction":
    module21.lockIssuanceManifestAction,
  "features/token-issuance/actions/registerOwnerApprovalAction":
    module21.registerOwnerApprovalAction,
  "features/token-issuance/actions/finalizeIssuanceAction":
    module21.finalizeIssuanceAction,
  "features/token-issuance/actions/simulateIssuanceFailureAction":
    module21.simulateIssuanceFailureAction,
  "features/token-issuance/actions/confirmIssuanceAction":
    module21.confirmIssuanceAction,
  "features/trade-settlement/actions/prepareSettlementAction":
    module22.prepareSettlementAction,
  "features/trade-settlement/actions/requestTransferAction":
    module22.requestTransferAction,
  "features/trade-settlement/actions/finalizeTransferAction":
    module22.finalizeTransferAction,
  "features/trade-settlement/actions/commitSettlementAction":
    module22.commitSettlementAction,
  "features/trade-settlement/actions/releaseHoldAction":
    module22.releaseHoldAction,
  "features/trade-settlement/actions/runReconAction": module22.runReconAction,
};
