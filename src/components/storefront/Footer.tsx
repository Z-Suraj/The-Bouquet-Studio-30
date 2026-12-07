import { Link } from 'react-router-dom';
import { Instagram, MessageCircle, Sparkles } from 'lucide-react';
import { BRAND } from '../../data/catalog';
import { buildWhatsAppClickToChatUrl } from '../../utils/whatsapp';
import { SatinBowAccent } from './SatinRibbonDivider';

export function Footer({ onReplayIntro }: { onReplayIntro?: () => void }) {
  return (
    <footer className="border-t border-[#D88CA0]/25 bg-[#FFF4F8] text-[#512D3B]">
      <div className="mx-auto max-w-[1340px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-5">
            <div className="flex items-center gap-4">
              <img
                src={BRAND.logo}
                alt="The Bouquet Studio 30 Official Emblem"
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-full object-contain shadow-sm ring-1 ring-[#D4AF37]/45"
              />
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
                  {BRAND.name}
                </h2>
                <p className="font-script text-xl text-[#C2185B]">{BRAND.tagline}</p>
              </div>
            </div>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-[#512D3B]/75">
              Handcrafted chocolate bouquets, forever velvet and satin blooms, and personalized keepsakes created with care for celebrations across India.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/40 bg-[#FFF9FB] px-4 py-2 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
              >
                <Instagram className="h-4 w-4 text-[#C2185B]" />
                <span>{BRAND.instagramHandle}</span>
              </a>
              <a
                href={buildWhatsAppClickToChatUrl(
                  'Hello The Bouquet Studio 30! I have a question about your bouquets.',
                  BRAND.whatsappNumber
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/40 bg-[#FFF9FB] px-4 py-2 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
              >
                <MessageCircle className="h-4 w-4 text-[#C2185B]" />
                <span>WhatsApp {BRAND.whatsappDisplay}</span>
              </a>
              {onReplayIntro && (
                <button
                  type="button"
                  onClick={onReplayIntro}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#512D3B]/70 underline-offset-4 hover:text-[#C2185B] hover:underline"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Replay Intro</span>
                </button>
              )}
            </div>
          </div>

          {/* Shop Links */}
          <div className="md:col-span-3">
            <h3 className="font-display text-sm font-semibold tracking-wider text-[#512D3B] uppercase">
              Boutique
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#512D3B]/75">
              <li>
                <Link to="/shop" className="hover:text-[#C2185B] transition-colors">
                  All Bouquets & Gifts
                </Link>
              </li>
              <li>
                <Link
                  to="/shop?category=Chocolate+Bouquets"
                  className="hover:text-[#C2185B] transition-colors"
                >
                  Chocolate Bouquets
                </Link>
              </li>
              <li>
                <Link
                  to="/shop?category=Forever+Flowers"
                  className="hover:text-[#C2185B] transition-colors"
                >
                  Forever Flowers
                </Link>
              </li>
              <li>
                <Link
                  to="/shop?category=Personalized+Gifts"
                  className="hover:text-[#C2185B] transition-colors"
                >
                  Personalized Memories
                </Link>
              </li>
              <li>
                <Link to="/custom-bouquet" className="hover:text-[#C2185B] transition-colors">
                  Custom Bouquet Studio
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Care */}
          <div className="md:col-span-4">
            <h3 className="font-display text-sm font-semibold tracking-wider text-[#512D3B] uppercase">
              Client Care
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#512D3B]/75">
              <li>
                <Link to="/collections" className="hover:text-[#C2185B] transition-colors">
                  Curated Occasions
                </Link>
              </li>
              <li>
                <Link to="/track-order" className="hover:text-[#C2185B] transition-colors">
                  Track Your Order
                </Link>
              </li>
              <li>
                <Link to="/wishlist" className="hover:text-[#C2185B] transition-colors">
                  Saved Wishlist
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#C2185B] transition-colors">
                  Our Studio Story
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#C2185B] transition-colors">
                  Contact & Bulk Inquiries
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-[#D88CA0]/25 pt-8 sm:flex-row">
          <p className="text-xs text-[#512D3B]/65">
            © {new Date().getFullYear()} {BRAND.name}. All rights reserved. Handcrafted in India.
          </p>
          <SatinBowAccent className="h-6 w-12 opacity-80" />
          <div className="flex items-center gap-4 text-xs text-[#512D3B]/65">
            <span>Prices in Indian Rupees (INR ₹)</span>
            <span aria-hidden="true" className="text-[#D88CA0]/60">
              ·
            </span>
            <Link
              to="/admin/login"
              className="text-[#512D3B]/60 transition-colors hover:text-[#C2185B] hover:underline underline-offset-4"
            >
              Studio Login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
