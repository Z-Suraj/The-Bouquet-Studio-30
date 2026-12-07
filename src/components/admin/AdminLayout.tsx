import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ExternalLink,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BRAND } from '../../data/catalog';
import { db, isFirebaseConfigured } from '../../lib/firebase';
import {
  AdminPermission,
  canAccessAdminRoute,
  ROLE_LABELS,
} from '../../utils/adminAuth';
import { ContactMessageRecord, CustomBouquetRequest, OrderRecord } from '../../types/store';

interface AdminNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: AdminPermission;
  end?: boolean;
}

const ADMIN_NAV: AdminNavItem[] = [
  { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard, permission: 'dashboard:view' },
  { to: '/admin/products', label: 'Products', icon: Package, permission: 'products:view', end: true },
  { to: '/admin/products/new', label: 'Add New Product', icon: PlusCircle, permission: 'products:write' },
  { to: '/admin/media', label: 'Media Manager', icon: ImageIcon, permission: 'media:manage' },
  { to: '/admin/categories', label: 'Collections', icon: FolderKanban, permission: 'categories:write' },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag, permission: 'orders:view', end: true },
  { to: '/admin/custom-requests', label: 'Custom Bouquet Requests', icon: Sparkles, permission: 'custom_requests:view' },
  { to: '/admin/customers', label: 'Customers', icon: Users, permission: 'customers:view' },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard, permission: 'payments:view' },
  { to: '/admin/delivery', label: 'Delivery Management', icon: Truck, permission: 'delivery:manage' },
  { to: '/admin/website', label: 'Website Manager', icon: Globe, permission: 'website:manage' },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3, permission: 'analytics:view' },
  { to: '/admin/settings', label: 'Settings', icon: Settings, permission: 'settings:write' },
];

function getPageTitle(pathname: string): string {
  if (pathname.startsWith('/admin/products/new')) return 'Add Product';
  if (/^\/admin\/products\/[^/]+\/edit/.test(pathname)) return 'Edit Product';
  if (pathname.startsWith('/admin/products')) return 'Products';
  if (pathname.startsWith('/admin/media')) return 'Media Manager';
  if (pathname.startsWith('/admin/categories') || pathname.startsWith('/admin/collections')) {
    return 'Collections';
  }
  if (/^\/admin\/orders\/[^/]+/.test(pathname)) return 'Order Details';
  if (pathname.startsWith('/admin/orders')) return 'Orders';
  if (pathname.startsWith('/admin/custom-requests')) return 'Custom Requests';
  if (pathname.startsWith('/admin/customers')) return 'Customers';
  if (pathname.startsWith('/admin/payments')) return 'Payments';
  if (pathname.startsWith('/admin/delivery')) return 'Delivery';
  if (pathname.startsWith('/admin/website')) return 'Website Manager';
  if (pathname.startsWith('/admin/analytics')) return 'Analytics';
  if (pathname.startsWith('/admin/settings')) return 'Settings';
  return 'Studio Overview';
}

export function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const { loading, isAdmin, adminVerifiedOnServer, adminRole, firebaseReady, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF9FB] px-5">
        <div className="rounded-3xl border border-[#D88CA0]/30 bg-white px-8 py-7 text-center shadow-sm">
          <p className="font-editorial text-2xl font-semibold text-[#512D3B]">
            Verifying Studio Session…
          </p>
          <p className="mt-1.5 text-xs text-[#512D3B]/65">
            Validating Firebase credentials and administrator permissions
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseReady || !isAdmin || !adminVerifiedOnServer) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  if (!canAccessAdminRoute(adminRole, location.pathname)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF9FB] px-5">
        <div className="max-w-md rounded-[2rem] border border-[#D88CA0]/35 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#C2185B]" />
          <h1 className="mt-3 font-editorial text-3xl font-semibold text-[#512D3B]">
            Permission Restricted
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#512D3B]/75">
            Your role ({adminRole ? ROLE_LABELS[adminRole] : 'Staff'}) does not include access to
            this administration section.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link
              to="/admin/dashboard"
              className="rounded-full bg-[#C2185B] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#a6144d]"
            >
              Return to Overview
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-full border border-[#D88CA0]/50 px-5 py-2.5 text-xs font-medium text-[#512D3B]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function AdminLayout() {
  const { adminProfile, adminRole, can, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [newRequestsCount, setNewRequestsCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  // Close mobile drawer and popovers on route change
  useEffect(() => {
    setMobileDrawerOpen(false);
    setNotificationsOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  // Live lightweight counts for header notifications popover
  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    const u1 = onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as OrderRecord);
        setPendingOrdersCount(
          list.filter((o) => o.status !== 'Delivered' && o.status !== 'Cancelled').length
        );
      },
      () => {}
    );
    const u2 = onSnapshot(
      collection(db, 'customRequests'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CustomBouquetRequest);
        setNewRequestsCount(list.filter((r) => r.status === 'New Inquiry').length);
      },
      () => {}
    );
    const u3 = onSnapshot(
      collection(db, 'contactMessages'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ContactMessageRecord);
        setUnreadMessagesCount(list.filter((m) => m.status === 'Unread').length);
      },
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const visibleNav = useMemo(
    () => ADMIN_NAV.filter((item) => can(item.permission)),
    [can]
  );

  const totalAlerts = pendingOrdersCount + newRequestsCount + unreadMessagesCount;
  const pageTitle = getPageTitle(location.pathname);

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (!q) return;
    if (/^TBS-/i.test(q)) {
      navigate(`/admin/orders/${encodeURIComponent(q.toUpperCase())}`);
    } else if (/^REQ-/i.test(q)) {
      navigate('/admin/custom-requests');
    } else {
      navigate(`/admin/products?q=${encodeURIComponent(q)}`);
    }
    setQuickSearch('');
  };

  const renderSidebarLinks = (isCompact: boolean) => (
    <nav aria-label="Admin Portal Navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {visibleNav.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            title={isCompact ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-[#FCE4EC] text-[#C2185B] shadow-[inset_0_0_0_1px_rgba(194,24,91,0.16)]'
                  : 'text-[#512D3B]/78 hover:bg-[#FFF4F8] hover:text-[#C2185B]'
              } ${isCompact ? 'justify-center px-2' : ''}`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!isCompact && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#FFF9FB] text-[#512D3B]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-[#D88CA0]/25 bg-white transition-all duration-200 lg:flex ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#FCE4EC] px-4 py-4">
          <Link to="/admin/dashboard" className="flex min-w-0 items-center gap-2.5">
            <img
              src={BRAND.logo}
              alt="The Bouquet Studio 30"
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-full object-contain ring-1 ring-[#D4AF37]/45"
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate font-editorial text-base font-semibold text-[#512D3B]">
                  Studio Admin
                </p>
                <p className="truncate text-[10px] font-medium tracking-wider text-[#C2185B] uppercase">
                  {BRAND.name}
                </p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-[#512D3B]/60 hover:bg-[#FFF4F8] hover:text-[#C2185B]"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderSidebarLinks(collapsed)}

        <div className="border-t border-[#FCE4EC] p-3 space-y-2">
          <Link
            to="/"
            title={collapsed ? 'View Store' : undefined}
            className={`flex items-center gap-2 rounded-xl border border-[#D88CA0]/40 px-3 py-2 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B] ${
              collapsed ? 'justify-center px-2' : 'justify-center'
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>View Store</span>}
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            title={collapsed ? 'Logout' : undefined}
            className={`flex w-full items-center gap-2 rounded-xl bg-[#512D3B] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3d212c] ${
              collapsed ? 'justify-center px-2' : 'justify-center'
            }`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin Navigation Drawer"
        >
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 bg-[#512D3B]/45 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#FCE4EC] px-5 py-4">
              <div className="flex items-center gap-3">
                <img
                  src={BRAND.logo}
                  alt="The Bouquet Studio 30"
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full object-contain ring-1 ring-[#D4AF37]/45"
                />
                <div>
                  <p className="font-editorial text-base font-semibold text-[#512D3B]">
                    Studio Admin
                  </p>
                  <p className="text-[10px] font-medium text-[#C2185B]">{BRAND.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-[#512D3B] hover:bg-[#FFF4F8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderSidebarLinks(false)}

            <div className="border-t border-[#FCE4EC] p-4 space-y-2">
              <Link
                to="/"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D88CA0]/45 px-3 py-2.5 text-xs font-medium text-[#512D3B]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>View Store</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#512D3B] px-3 py-2.5 text-xs font-medium text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Admin Header Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#D88CA0]/25 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open admin menu"
              className="rounded-xl border border-[#D88CA0]/35 p-2 text-[#512D3B] hover:bg-[#FFF4F8] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate font-editorial text-xl font-semibold text-[#512D3B] sm:text-2xl">
                {pageTitle}
              </p>
            </div>
          </div>

          {/* Quick Search + Notifications + Owner Profile Menu */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <form onSubmit={handleQuickSearchSubmit} className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#D88CA0]" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search products or order ID…"
                aria-label="Quick admin search"
                className="w-56 rounded-full border border-[#D88CA0]/35 bg-[#FFF9FB] py-1.5 pl-8 pr-3 text-xs text-[#512D3B] placeholder:text-[#512D3B]/45 focus:border-[#C2185B] focus:outline-none lg:w-64"
              />
            </form>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileMenuOpen(false);
                }}
                aria-label="Studio notifications"
                aria-expanded={notificationsOpen}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#D88CA0]/35 bg-[#FFF9FB] text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
              >
                <Bell className="h-4 w-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C2185B] px-1 text-[10px] font-semibold text-white">
                    {totalAlerts > 99 ? '99+' : totalAlerts}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#D88CA0]/35 bg-white p-4 shadow-xl">
                  <p className="text-xs font-semibold text-[#512D3B]">Studio Activity</p>
                  <div className="mt-3 space-y-2 text-xs">
                    <Link
                      to="/admin/orders"
                      className="flex items-center justify-between rounded-xl bg-[#FFF9FB] px-3 py-2 hover:bg-[#FCE4EC]/50"
                    >
                      <span>Active / Pending Orders</span>
                      <span className="font-semibold text-[#C2185B] tabular-nums">
                        {pendingOrdersCount}
                      </span>
                    </Link>
                    <Link
                      to="/admin/custom-requests"
                      className="flex items-center justify-between rounded-xl bg-[#FFF9FB] px-3 py-2 hover:bg-[#FCE4EC]/50"
                    >
                      <span>New Custom Inquiries</span>
                      <span className="font-semibold text-[#C2185B] tabular-nums">
                        {newRequestsCount}
                      </span>
                    </Link>
                    <Link
                      to="/admin/settings"
                      className="flex items-center justify-between rounded-xl bg-[#FFF9FB] px-3 py-2 hover:bg-[#FCE4EC]/50"
                    >
                      <span>Unread Contact Messages</span>
                      <span className="font-semibold text-[#C2185B] tabular-nums">
                        {unreadMessagesCount}
                      </span>
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Owner Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                aria-label="Owner profile menu"
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2.5 rounded-full border border-[#D88CA0]/35 bg-[#FFF9FB] py-1 pl-1.5 pr-3 transition-colors hover:border-[#C2185B]"
              >
                <img
                  src="/assets/aistudio/founder-anushka.webp"
                  alt="Anushka — Studio Owner"
                  className="h-7 w-7 rounded-full object-cover object-top ring-1 ring-[#D4AF37]/50"
                />
                <div className="hidden text-left sm:block">
                  <p className="text-xs font-semibold leading-none text-[#512D3B]">
                    {adminProfile?.displayName || 'Anushka'}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-none text-[#C2185B]">
                    {adminRole ? ROLE_LABELS[adminRole] : 'Owner'}
                  </p>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-[#D88CA0]/35 bg-white p-4 shadow-xl">
                  <div className="flex items-center gap-3 border-b border-[#FCE4EC] pb-3">
                    <img
                      src="/assets/aistudio/founder-anushka.webp"
                      alt="Anushka"
                      className="h-10 w-10 rounded-full object-cover object-top ring-1 ring-[#D4AF37]/50"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#512D3B]">
                        {adminProfile?.displayName || 'Anushka'}
                      </p>
                      <p className="truncate text-[11px] text-[#C2185B]">
                        {adminRole ? ROLE_LABELS[adminRole] : 'Owner'} · {BRAND.name}
                      </p>
                      <p className="truncate text-[10px] text-[#512D3B]/60">
                        {adminProfile?.email}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-1 text-xs">
                    <Link
                      to="/admin/settings"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-[#512D3B] hover:bg-[#FFF4F8]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#C2185B]" />
                      <span>Owner Profile & Security</span>
                    </Link>
                    <Link
                      to="/"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-[#512D3B] hover:bg-[#FFF4F8]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>View Live Storefront</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[#C2185B] hover:bg-[#FCE4EC]/50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
