import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Heart, Lock, Menu, ShoppingBag, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { BRAND } from '../../data/catalog';
import { useStore } from '../../context/StoreContext';

const NAV_ITEMS = [
  { label: 'Shop', to: '/shop' },
  { label: 'Collections', to: '/collections' },
  { label: 'Custom Studio', to: '/custom-bouquet' },
  { label: 'Track Order', to: '/track-order' },
  { label: 'Story', to: '/about' },
];

export function Navbar() {
  const { settings, cartTotals, cartPulse, wishlist, setCartDrawerOpen } = useStore();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isHome = pathname === '/';
  const isTransparentHero = isHome && !scrolled && !mobileMenuOpen;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  return (
    <div className={isHome ? 'fixed inset-x-0 top-0 z-40' : 'sticky top-0 z-40'}>
      {/* Slim Announcement Bar (hidden over transparent hero top for pure cinema, visible on scroll & inner pages) */}
      {!bannerDismissed && !isTransparentHero && (
        <div className="relative bg-[#512D3B] px-9 py-1.5 text-center text-[11px] font-normal tracking-wide text-[#FFF9FB] sm:py-2 sm:text-xs">
          <p className="truncate">{settings.announcementText}</p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement bar"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#F8C8DC]/80 transition-colors hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main 3-Zone Editorial Navigation */}
      <header
        className={`transition-all duration-500 ${
          isTransparentHero
            ? 'border-b border-[#512D3B]/10 bg-gradient-to-b from-[#FFF9FB]/82 via-[#FFF9FB]/50 to-transparent'
            : 'border-b border-[#D88CA0]/25 bg-[#FFF9FB]/96 shadow-[0_8px_30px_rgba(81,45,59,0.06)]'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-4 sm:h-[74px] sm:gap-8 sm:px-8">
          {/* Zone 1: Brand Lockup (Official Logo + Brand Name only) */}
          <Link
            to="/"
            className="flex min-w-0 shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:rounded-lg sm:gap-3"
            aria-label="The Bouquet Studio 30 Home"
          >
            <img
              src={BRAND.logo}
              alt="The Bouquet Studio 30 Logo"
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-full object-contain ring-1 ring-[#D4AF37]/50 sm:h-11 sm:w-11"
            />
            <span className="truncate font-editorial text-lg font-semibold tracking-tight text-[#512D3B] sm:text-2xl">
              {BRAND.name}
            </span>
          </Link>

          {/* Zone 2: 5 Clean Single-Line Navigation Links */}
          <nav
            aria-label="Primary Storefront Navigation"
            className="hidden items-center gap-7 lg:flex"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative whitespace-nowrap shrink-0 py-1 text-[13px] font-medium tracking-wide transition-colors ${
                    isActive
                      ? 'text-[#C2185B]'
                      : 'text-[#512D3B]/90 hover:text-[#C2185B]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.label}
                    {isActive && (
                      <span className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-[#C2185B]" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Wishlist & Animated Shopping Bag */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <Link
              to="/wishlist"
              aria-label={`Wishlist (${wishlist.length} items)`}
              className="relative flex h-11 w-11 items-center justify-center rounded-full text-[#512D3B] transition-colors hover:bg-[#FCE4EC]/80 hover:text-[#C2185B]"
            >
              <Heart className="h-[18px] w-[18px]" />
              {wishlist.length > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C2185B] px-1 text-[10px] font-semibold text-white tabular-nums">
                  {wishlist.length}
                </span>
              )}
            </Link>

            <motion.button
              key={`bag-pulse-${cartPulse}`}
              type="button"
              initial={cartPulse > 0 ? { scale: 1.08 } : false}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Open shopping bag (${cartTotals.itemCount} items)`}
              className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full bg-[#512D3B] px-3.5 py-2 text-xs font-medium text-[#FFF9FB] shadow-[0_8px_22px_rgba(81,45,59,0.2)] transition-colors hover:bg-[#C2185B] sm:gap-2 sm:px-4.5"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Bag</span>
              <span className="tabular-nums" data-testid="navbar-bag-count">
                ({cartTotals.itemCount})
              </span>
            </motion.button>

            <Link
              to="/admin/login"
              aria-label="Admin Portal Login"
              className="group flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#D88CA0]/60 bg-[#FCE4EC]/90 px-3 py-1.5 text-xs font-medium text-[#512D3B] shadow-[0_4px_14px_rgba(194,24,91,0.1)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C2185B] hover:bg-[#FCE4EC] hover:text-[#C2185B] sm:min-h-[42px] sm:px-3.5"
            >
              <Lock className="h-3.5 w-3.5 text-[#C2185B] transition-transform duration-200 group-hover:scale-110" />
              <span>Admin</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#512D3B]/20 bg-[#FFF9FB]/80 text-[#512D3B] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            aria-label="Mobile Navigation"
            className="border-b border-[#D88CA0]/30 bg-[#FFF9FB] px-6 py-5 shadow-xl lg:hidden"
          >
            <div className="flex flex-col gap-2">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 text-base font-medium text-[#512D3B] transition-colors hover:text-[#C2185B]"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                to="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="py-2.5 text-base font-medium text-[#512D3B] transition-colors hover:text-[#C2185B]"
              >
                Contact
              </Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}
