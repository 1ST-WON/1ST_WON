import * as route0 from "./routes/auth/login/route";
import * as route1 from "./routes/auth/logout/route";
import * as route2 from "./routes/v1/accounts/[accountNo]/eligibility/route";
import * as route3 from "./routes/v1/applications/[id]/issuance-requests/route";
import * as route4 from "./routes/v1/applications/[id]/supplements/route";
import * as route5 from "./routes/v1/contracts/[id]/consents/route";
import * as route6 from "./routes/v1/distributions/[roundId]/payout-requests/route";
import * as route7 from "./routes/v1/orders/[id]/fills/route";
import * as route8 from "./routes/v1/orders/[id]/route";
import * as route9 from "./routes/v1/orders/route";
import * as route10 from "./routes/v1/products/[id]/distribution-settlements/route";
import * as route11 from "./routes/v1/products/[id]/performance-reports/route";
import * as route12 from "./routes/v1/products/[id]/prospectus-confirmations/route";
import * as route13 from "./routes/v1/products/[id]/route";
import * as route14 from "./routes/v1/products/[id]/securities-summary/route";
import * as route15 from "./routes/v1/products/[id]/subscriptions/[investorId]/route";
import * as route16 from "./routes/v1/products/[id]/subscriptions/route";
import * as route17 from "./routes/v1/trades/route";

export const routes = [
  ["POST", "/api/auth/login", route0.POST],
  ["POST", "/api/auth/logout", route1.POST],
  ["PATCH", "/api/v1/accounts/:accountNo/eligibility", route2.PATCH],
  ["POST", "/api/v1/applications/:id/issuance-requests", route3.POST],
  ["POST", "/api/v1/applications/:id/supplements", route4.POST],
  ["POST", "/api/v1/contracts/:id/consents", route5.POST],
  ["POST", "/api/v1/distributions/:roundId/payout-requests", route6.POST],
  ["POST", "/api/v1/orders/:id/fills", route7.POST],
  ["PATCH", "/api/v1/orders/:id", route8.PATCH],
  ["DELETE", "/api/v1/orders/:id", route8.DELETE],
  ["POST", "/api/v1/orders", route9.POST],
  ["GET", "/api/v1/products/:id/distribution-settlements", route10.GET],
  ["POST", "/api/v1/products/:id/performance-reports", route11.POST],
  ["POST", "/api/v1/products/:id/prospectus-confirmations", route12.POST],
  ["GET", "/api/v1/products/:id", route13.GET],
  ["GET", "/api/v1/products/:id/securities-summary", route14.GET],
  ["GET", "/api/v1/products/:id/subscriptions/:investorId", route15.GET],
  ["POST", "/api/v1/products/:id/subscriptions", route16.POST],
  ["POST", "/api/v1/trades", route17.POST],
] as const;
