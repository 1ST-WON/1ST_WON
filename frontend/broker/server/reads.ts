import * as module0 from "../src/features/allocation-mgmt/store";
import * as module1 from "../src/features/applications/store";
import * as module2 from "../src/features/business-closure/store";
import * as module3 from "../src/features/chain-admin/store";
import * as module4 from "../src/features/companies/store";
import * as module5 from "../src/features/contracts/store";
import * as module6 from "../src/features/distribution/store";
import * as module7 from "../src/features/filings/store";
import * as module8 from "../src/features/offering-publish/store";
import * as module9 from "../src/features/issuance/store";
import * as module10 from "../src/features/issuance-requests/store";
import * as module11 from "../src/features/ledger-issues/store";
import * as module12 from "../src/features/token-issuance/store";
import * as module13 from "../src/features/listing-support/store";
import * as module14 from "../src/features/offering-terms/store";
import * as module15 from "../src/features/offerings/store";
import * as module16 from "../src/features/trade-settlement/store";
import * as module17 from "../src/features/order-management/store";
import * as module18 from "../src/features/payment-refund/store";
import * as module19 from "../src/features/payout/store";
import * as module20 from "../src/features/products/store";
import * as module21 from "../src/features/registrations/store";
import * as module22 from "../src/features/rights-ledger/store";
import * as module23 from "../src/features/subscription-status/store";
import * as module24 from "../src/features/subscriptions/store";

export const reads = {
  "features/allocation-mgmt/store/searchAllocations": module0.searchAllocations,
  "features/allocation-mgmt/store/getAllocRow": module0.getAllocRow,
  "features/applications/store/searchApplications": module1.searchApplications,
  "features/applications/store/countByStage": module1.countByStage,
  "features/applications/store/getApplication": module1.getApplication,
  "features/business-closure/store/readinessChecks": module2.readinessChecks,
  "features/business-closure/store/burnManifestOf": module2.burnManifestOf,
  "features/business-closure/store/burnOwnerAddress": module2.burnOwnerAddress,
  "features/business-closure/store/demoBurnApprovalTxHash":
    module2.demoBurnApprovalTxHash,
  "features/business-closure/store/searchClosures": module2.searchClosures,
  "features/business-closure/store/countClosures": module2.countClosures,
  "features/business-closure/store/getClosureRow": module2.getClosureRow,
  "features/chain-admin/store/listSecurities": module3.listSecurities,
  "features/chain-admin/store/getSecurity": module3.getSecurity,
  "features/chain-admin/store/listInvestors": module3.listInvestors,
  "features/chain-admin/store/findByTxHash": module3.findByTxHash,
  "features/chain-admin/store/listOperations": module3.listOperations,
  "features/chain-admin/store/getOperation": module3.getOperation,
  "features/companies/store/listCompanies": module4.listCompanies,
  "features/companies/store/countCompaniesByStatus":
    module4.countCompaniesByStatus,
  "features/companies/store/getCompany": module4.getCompany,
  "features/contracts/store/searchContracts": module5.searchContracts,
  "features/contracts/store/countContractsByStatus":
    module5.countContractsByStatus,
  "features/contracts/store/getContractRow": module5.getContractRow,
  "features/contracts/store/registerableRequests": module5.registerableRequests,
  "features/distribution/store/searchReports": module6.searchReports,
  "features/distribution/store/countReports": module6.countReports,
  "features/distribution/store/getReportRow": module6.getReportRow,
  "features/distribution/store/searchRounds": module6.searchRounds,
  "features/distribution/store/countRounds": module6.countRounds,
  "features/distribution/store/getRoundRow": module6.getRoundRow,
  "features/filings/store/eventsOf": module7.eventsOf,
  "features/offering-publish/store/periodLabelOf": module8.periodLabelOf,
  "features/filings/store/searchFilings": module7.searchFilings,
  "features/filings/store/countByStage": module7.countByStage,
  "features/filings/store/getFilingRow": module7.getFilingRow,
  "features/issuance/store/getIssuance": module9.getIssuance,
  "features/issuance-requests/store/checksOf": module10.checksOf,
  "features/issuance-requests/store/searchRequests": module10.searchRequests,
  "features/issuance-requests/store/countRequestsByStatus":
    module10.countRequestsByStatus,
  "features/issuance-requests/store/getRequestRow": module10.getRequestRow,
  "features/ledger-issues/store/ledgerRefOf": module11.ledgerRefOf,
  "features/ledger-issues/store/impactOf": module11.impactOf,
  "features/ledger-issues/store/searchIssues": module11.searchIssues,
  "features/ledger-issues/store/countIssues": module11.countIssues,
  "features/ledger-issues/store/getIssueRow": module11.getIssueRow,
  "features/token-issuance/store/issuanceOf": module12.issuanceOf,
  "features/listing-support/store/searchListings": module13.searchListings,
  "features/listing-support/store/getListingRow": module13.getListingRow,
  "features/offering-terms/store/draftOf": module14.draftOf,
  "features/offering-publish/store/searchPublish": module8.searchPublish,
  "features/offering-publish/store/countByStage": module8.countByStage,
  "features/offering-publish/store/getPublishRow": module8.getPublishRow,
  "features/contracts/store/contractOf": module5.contractOf,
  "features/offering-terms/store/checksForRow": module14.checksForRow,
  "features/offering-terms/store/searchConditions": module14.searchConditions,
  "features/offering-terms/store/countConditionsByStatus":
    module14.countConditionsByStatus,
  "features/offering-terms/store/getConditionRow": module14.getConditionRow,
  "features/offerings/store/getOffering": module15.getOffering,
  "features/trade-settlement/store/getTradeRow": module16.getTradeRow,
  "features/order-management/store/sellableUnits": module17.sellableUnits,
  "features/order-management/store/searchOrders": module17.searchOrders,
  "features/order-management/store/countOrdersByStatus":
    module17.countOrdersByStatus,
  "features/order-management/store/getOrderRow": module17.getOrderRow,
  "features/payment-refund/store/searchPayments": module18.searchPayments,
  "features/payment-refund/store/getPaymentRow": module18.getPaymentRow,
  "features/payout/store/searchPayouts": module19.searchPayouts,
  "features/payout/store/getPayoutRow": module19.getPayoutRow,
  "features/products/store/getProduct": module20.getProduct,
  "features/registrations/store/searchRegistrations":
    module21.searchRegistrations,
  "features/registrations/store/countRegistrationsByStatus":
    module21.countRegistrationsByStatus,
  "features/registrations/store/getRegistrationRow":
    module21.getRegistrationRow,
  "features/registrations/store/requestableProducts":
    module21.requestableProducts,
  "features/rights-ledger/store/holdersOfSecurity": module22.holdersOfSecurity,
  "features/rights-ledger/store/eventsOf": module22.eventsOf,
  "features/rights-ledger/store/searchSecurities": module22.searchSecurities,
  "features/rights-ledger/store/countSecurities": module22.countSecurities,
  "features/rights-ledger/store/getSecurityRow": module22.getSecurityRow,
  "features/subscription-status/store/scheduleOf": module23.scheduleOf,
  "features/subscription-status/store/searchStatus": module23.searchStatus,
  "features/subscription-status/store/countByStage": module23.countByStage,
  "features/subscription-status/store/getStatusRow": module23.getStatusRow,
  "features/subscriptions/store/getListing": module24.getListing,
  "features/offering-terms/store/confirmationOf": module14.confirmationOf,
  "features/token-issuance/store/demoApprovalTxHash":
    module12.demoApprovalTxHash,
  "features/token-issuance/store/searchIssuances": module12.searchIssuances,
  "features/token-issuance/store/countIssuancesByStatus":
    module12.countIssuancesByStatus,
  "features/token-issuance/store/getIssueRow": module12.getIssueRow,
  "features/trade-settlement/store/reservationOf": module16.reservationOf,
  "features/trade-settlement/store/reconRuns": module16.reconRuns,
  "features/trade-settlement/store/computeRecon": module16.computeRecon,
  "features/trade-settlement/store/reconTargets": module16.reconTargets,
  "features/trade-settlement/store/searchTrades": module16.searchTrades,
  "features/trade-settlement/store/countTradesByTab": module16.countTradesByTab,
  "features/order-management/store/confirmedUnitsOf": module17.confirmedUnitsOf,
  "features/trade-settlement/store/preTransferChecks":
    module16.preTransferChecks,
};
