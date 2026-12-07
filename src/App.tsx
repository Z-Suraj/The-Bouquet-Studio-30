import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { CinematicIntro } from './components/three/CinematicIntro';
import { Navbar } from './components/storefront/Navbar';
import { Footer } from './components/storefront/Footer';
import { CartDrawer } from './components/storefront/CartDrawer';
import { QuickViewModal } from './components/storefront/QuickViewModal';
import { WhatsAppFloatingButton } from './components/storefront/WhatsAppFloatingButton';
import { AdminLayout, ProtectedAdminRoute } from './components/admin/AdminLayout';

// Customer Storefront Pages (HomePage eager for LCP; secondary routes lazy-loaded)
import { HomePage } from './pages/HomePage';
const ShopPage = lazy(() =>
  import('./pages/ShopPage').then((m) => ({ default: m.ShopPage }))
);
const CollectionsPage = lazy(() =>
  import('./pages/CollectionsPage').then((m) => ({ default: m.CollectionsPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const CustomBouquetPage = lazy(() =>
  import('./pages/CustomBouquetPage').then((m) => ({ default: m.CustomBouquetPage }))
);
const WishlistPage = lazy(() =>
  import('./pages/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);
const CartPage = lazy(() =>
  import('./pages/CartPage').then((m) => ({ default: m.CartPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrderConfirmationPage = lazy(() =>
  import('./pages/OrderConfirmationPage').then((m) => ({ default: m.OrderConfirmationPage }))
);
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);

// Private Admin Pages (lazy-loaded to keep storefront bundle lean)
const AdminLoginPage = lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminProductsPage = lazy(() =>
  import('./pages/admin/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage }))
);
const AdminNewProductPage = lazy(() =>
  import('./pages/admin/AdminNewProductPage').then((m) => ({ default: m.AdminNewProductPage }))
);
const AdminEditProductPage = lazy(() =>
  import('./pages/admin/AdminEditProductPage').then((m) => ({ default: m.AdminEditProductPage }))
);
const AdminTestPreviewPage = lazy(() =>
  import('./pages/admin/AdminTestPreviewPage').then((m) => ({ default: m.AdminTestPreviewPage }))
);
const AdminMediaPage = lazy(() =>
  import('./pages/admin/AdminMediaPage').then((m) => ({ default: m.AdminMediaPage }))
);
const AdminCustomRequestsPage = lazy(() =>
  import('./pages/admin/AdminOrdersAndRequests').then((m) => ({
    default: m.AdminCustomRequestsPage,
  }))
);
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminOrdersAndRequests').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminOrderDetailPage = lazy(() =>
  import('./pages/admin/AdminOrderDetailPage').then((m) => ({ default: m.AdminOrderDetailPage }))
);
const AdminDeliveryPage = lazy(() =>
  import('./pages/admin/AdminDeliveryPage').then((m) => ({ default: m.AdminDeliveryPage }))
);
const AdminWebsiteManagerPage = lazy(() =>
  import('./pages/admin/AdminWebsiteManagerPage').then((m) => ({
    default: m.AdminWebsiteManagerPage,
  }))
);
const AdminAnalyticsPage = lazy(() =>
  import('./pages/admin/AdminBusinessPages').then((m) => ({ default: m.AdminAnalyticsPage }))
);
const AdminCategoriesPage = lazy(() =>
  import('./pages/admin/AdminBusinessPages').then((m) => ({ default: m.AdminCategoriesPage }))
);
const AdminCustomersPage = lazy(() =>
  import('./pages/admin/AdminBusinessPages').then((m) => ({ default: m.AdminCustomersPage }))
);
const AdminPaymentsPage = lazy(() =>
  import('./pages/admin/AdminBusinessPages').then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminBusinessPages').then((m) => ({ default: m.AdminSettingsPage }))
);

const INTRO_SEEN_KEY = 'tbs30_intro_seen_v1';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function AdminEntryRedirect() {
  const { loading, isAdmin, adminVerifiedOnServer } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF9FB] text-sm text-[#512D3B]">
        Checking studio authorization…
      </div>
    );
  }
  return <Navigate to={isAdmin && adminVerifiedOnServer ? '/admin/dashboard' : '/admin/login'} replace />;
}

function StorefrontToast() {
  const { toastMessage, cartDrawerOpen } = useStore();
  return (
    <AnimatePresence>
      {!cartDrawerOpen && toastMessage && (
        <motion.div
          key={toastMessage}
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.22 }}
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-[#D88CA0]/45 bg-[#512D3B] px-5 py-3 text-xs font-medium text-[#FFF9FB] shadow-[0_14px_36px_rgba(81,45,59,0.22)] sm:bottom-6"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F8C8DC]" />
          <span>{toastMessage}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function shouldPlayIntroInitially(pathname: string, search: string): boolean {
  if (pathname !== '/') return false;
  const params = new URLSearchParams(search);
  if (params.get('autostart') === '1') return false;
  try {
    if (sessionStorage.getItem(INTRO_SEEN_KEY) === '1') return false;
  } catch {
    return false;
  }
  return true;
}

function StorefrontShell() {
  const location = useLocation();
  const [showIntro, setShowIntro] = useState<boolean>(() =>
    shouldPlayIntroInitially(location.pathname, location.search)
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('autostart') === '1' && showIntro) {
      setShowIntro(false);
    }
  }, [location.search, showIntro]);

  const handleCompleteIntro = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Ignore private browsing storage limits
    }
    setShowIntro(false);
  }, []);

  const handleReplayIntro = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setShowIntro(true);
  }, []);

  return (
    <div className="min-h-screen bg-[#FFF9FB] text-[#512D3B] selection:bg-[#F8C8DC] selection:text-[#512D3B]">
      <CinematicIntro visible={showIntro} onComplete={handleCompleteIntro} />
      <Navbar />
      <main id="main-content" className="min-h-[75vh]">
        <Outlet />
      </main>
      <Footer onReplayIntro={handleReplayIntro} />
      <CartDrawer />
      <QuickViewModal />
      <WhatsAppFloatingButton />
      <StorefrontToast />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <StoreProvider>
            <ScrollToTop />
            <Suspense
              fallback={
                <div className="flex min-h-[50vh] items-center justify-center text-xs tracking-widest text-[#C2185B] uppercase">
                  Loading Studio…
                </div>
              }
            >
              <Routes>
              {/* Public Storefront Routes */}
              <Route element={<StorefrontShell />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/shop" element={<ShopPage />} />
                <Route path="/collections" element={<CollectionsPage />} />
                <Route path="/product/:id" element={<ProductDetailPage />} />
                <Route path="/custom-bouquet" element={<CustomBouquetPage />} />
                <Route path="/wishlist" element={<WishlistPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/order-confirmation" element={<OrderConfirmationPage />} />
                <Route path="/track-order" element={<TrackOrderPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
              </Route>

              {/* Private Independent Admin Portal Routes */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin" element={<AdminEntryRedirect />} />
              <Route
                element={
                  <ProtectedAdminRoute>
                    <AdminLayout />
                  </ProtectedAdminRoute>
                }
              >
                <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                <Route path="/admin/products" element={<AdminProductsPage />} />
                <Route path="/admin/products/new" element={<AdminNewProductPage />} />
                <Route path="/admin/products/:id/edit" element={<AdminEditProductPage />} />
                <Route path="/admin/test-preview" element={<AdminTestPreviewPage />} />
                <Route path="/admin/media" element={<AdminMediaPage />} />
                <Route path="/admin/categories" element={<AdminCategoriesPage />} />
                <Route path="/admin/collections" element={<AdminCategoriesPage />} />
                <Route path="/admin/orders" element={<AdminOrdersPage />} />
                <Route path="/admin/orders/:orderNumber" element={<AdminOrderDetailPage />} />
                <Route path="/admin/custom-requests" element={<AdminCustomRequestsPage />} />
                <Route path="/admin/customers" element={<AdminCustomersPage />} />
                <Route path="/admin/payments" element={<AdminPaymentsPage />} />
                <Route path="/admin/delivery" element={<AdminDeliveryPage />} />
                <Route path="/admin/website" element={<AdminWebsiteManagerPage />} />
                <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
                <Route path="/admin/settings" element={<AdminSettingsPage />} />
              </Route>

              {/* Safe Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </StoreProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
