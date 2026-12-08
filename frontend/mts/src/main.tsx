import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import AuthPage from "./pages/AuthPage";
import DiscoverPage from "./pages/DiscoverPage";
import MarketHomePage from "./pages/MarketHomePage";
import MarketSearchPage from "./pages/MarketSearchPage";
import MtsMenuPage from "./pages/MtsMenuPage";
import ProductHomePage from "./pages/ProductHomePage";
import StockDetailPage from "./pages/StockDetailPage";
import DemoAuthProvider from "./features/auth/components/DemoAuthProvider";
import AuthProvider from "./features/auth/components/AuthProvider";
import AssetsPage from "./pages/AssetsPage";
import OrdersPage from "./pages/OrdersPage";
import PayoutsPage from "./pages/PayoutsPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import TokenAllPage from "./pages/TokenAllPage";
import TokenHubPage from "./pages/TokenHubPage";
import TokenListPage from "./pages/TokenListPage";
import TradingFavoritesPage from "./pages/TradingFavoritesPage";
import TradingLayout from "./features/trading/components/TradingLayout";
import OfferingDemoProvider from "./features/offering/components/OfferingDemoProvider";
import SubscriptionDetailPage from "./pages/SubscriptionDetailPage";
import MySubscriptionDetailPage from "./pages/MySubscriptionDetailPage";
import SubscriptionsPage from "./pages/SubscriptionsPage";
import MtsLayout from "./shared/components/MtsLayout";
import { MtsDemoGuide } from "./shared/MtsDemoGuide";
import "./globals.css";

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <DemoAuthProvider>
          <OfferingDemoProvider>
            <MtsDemoGuide />
            <Routes>
              <Route element={<MtsLayout />}>
                <Route element={<TradingLayout />}>
                  <Route index element={<Home />} />
                  <Route path="auth" element={<AuthPage />} />
                  <Route path="discover" element={<DiscoverPage />} />
                  <Route path="market" element={<MarketHomePage />} />
                  <Route
                    path="stocks"
                    element={<MarketSearchPage overseas={false} />}
                  />
                  <Route
                    path="overseas"
                    element={<MarketSearchPage overseas />}
                  />
                  <Route path="stock/005930" element={<StockDetailPage />} />
                  <Route path="products" element={<ProductHomePage />} />
                  <Route path="menu" element={<MtsMenuPage />} />
                  <Route path="guide" element={<MtsMenuPage guide />} />
                  <Route path="issuers" element={<TokenHubPage />} />
                  <Route path="tokens" element={<TokenListPage />} />
                  <Route path="tokenlist" element={<TokenAllPage />} />
                  <Route
                    path="products/:productId"
                    element={<ProductDetailPage />}
                  />
                  <Route path="favorites" element={<TradingFavoritesPage />} />
                  <Route path="assets" element={<AssetsPage />} />
                  <Route path="orders" element={<OrdersPage />} />
                  <Route path="payouts" element={<PayoutsPage />} />
                  <Route path="subscriptions" element={<SubscriptionsPage />} />
                  <Route
                    path="subscriptions/history/:subscriptionId"
                    element={<MySubscriptionDetailPage />}
                  />
                  <Route
                    path="subscriptions/:offeringId"
                    element={<SubscriptionDetailPage />}
                  />
                </Route>
              </Route>
              <Route
                path="*"
                element={
                  <main>
                    <h1>페이지를 찾을 수 없습니다.</h1>
                  </main>
                }
              />
            </Routes>
          </OfferingDemoProvider>
        </DemoAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  </QueryClientProvider>,
);
