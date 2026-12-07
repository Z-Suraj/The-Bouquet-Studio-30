import React, { useEffect, useState } from 'react';
import { Check, Globe, ShieldCheck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { containsUnsafeMarkup } from '../../utils/adminAuth';

const DEFAULT_MARQUEE = [
  'The Blooming Wonderland',
  'Handcrafted Bouquets',
  'Artisanal Chocolate Hampers',
  'Forever Velvet Flowers',
  'Personalized Polaroid Memories',
  'Little Gifts, Endless Feelings',
];

export function AdminWebsiteManagerPage() {
  const { settings, allProducts, categories, saveStoreSettingsAdmin, showToast } = useStore();

  const [announcementText, setAnnouncementText] = useState(settings.announcementText);
  const [promoBannerText, setPromoBannerText] = useState(settings.promoBannerText || '');
  const [marqueeText, setMarqueeText] = useState(
    (settings.marqueeItems && settings.marqueeItems.length > 0
      ? settings.marqueeItems
      : DEFAULT_MARQUEE
    ).join('\n')
  );
  const [featuredIds, setFeaturedIds] = useState<string[]>(
    settings.featuredProductIds ||
      allProducts.filter((p) => p.featured).map((p) => p.id)
  );
  const [instagramHandle, setInstagramHandle] = useState(settings.instagramHandle);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail || '');
  const [contactPhone, setContactPhone] = useState(settings.contactPhone || '');
  const [studioCity, setStudioCity] = useState(settings.studioCity || 'India');
  const [founderDescription, setFounderDescription] = useState(settings.founderDescription || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAnnouncementText(settings.announcementText);
    setPromoBannerText(settings.promoBannerText || '');
    if (settings.marqueeItems && settings.marqueeItems.length > 0) {
      setMarqueeText(settings.marqueeItems.join('\n'));
    }
    if (settings.featuredProductIds) {
      setFeaturedIds(settings.featuredProductIds);
    }
    setInstagramHandle(settings.instagramHandle);
    setContactEmail(settings.contactEmail || '');
    setContactPhone(settings.contactPhone || '');
    setStudioCity(settings.studioCity || 'India');
    setFounderDescription(settings.founderDescription || '');
  }, [settings]);

  const toggleFeatured = (productId: string) => {
    setFeaturedIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId].slice(0, 12)
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const fieldsToCheck = [
      announcementText,
      promoBannerText,
      marqueeText,
      instagramHandle,
      contactEmail,
      contactPhone,
      studioCity,
      founderDescription,
    ];

    if (fieldsToCheck.some((val) => containsUnsafeMarkup(val))) {
      setError(
        'HTML tags, inline scripts, and javascript: links are blocked for security. Please use plain text only.'
      );
      return;
    }

    const parsedMarquee = marqueeText
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 12);

    setSaving(true);
    try {
      await saveStoreSettingsAdmin({
        ...settings,
        announcementText: announcementText.trim() || settings.announcementText,
        promoBannerText: promoBannerText.trim() || undefined,
        marqueeItems: parsedMarquee.length >= 2 ? parsedMarquee : DEFAULT_MARQUEE,
        featuredProductIds: featuredIds,
        instagramHandle: instagramHandle.trim() || '@thebouquetstudio30',
        contactEmail: contactEmail.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        studioCity: studioCity.trim() || 'India',
        founderDescription: founderDescription.trim() || undefined,
      });
      showToast('Website Manager content published live to storefront.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save website content.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">
          Storefront CMS
        </p>
        <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
          Website Manager
        </h1>
        <p className="mt-1 text-xs text-[#512D3B]/65">
          Safely edit homepage announcements, scrolling marquee copy, featured products, founder
          bio, and contact details without altering cinematic animations or videos.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#D4AF37]/40 bg-[#FFF9FB] p-4 text-xs text-[#512D3B]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
        <p>
          <strong>Safe Plain-Text Editing:</strong> Raw HTML and script injection are strictly
          rejected. Leave optional fields blank to keep the studio’s original curated copy.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cms-announcement" className="block text-xs font-medium text-[#512D3B]">
              Homepage Announcement Text *
            </label>
            <input
              id="cms-announcement"
              type="text"
              required
              maxLength={200}
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cms-promo" className="block text-xs font-medium text-[#512D3B]">
              Promotional Banner Text (Optional)
            </label>
            <input
              id="cms-promo"
              type="text"
              maxLength={220}
              value={promoBannerText}
              onChange={(e) => setPromoBannerText(e.target.value)}
              placeholder="e.g., Festive gifting pre-orders now open across India"
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="cms-marquee" className="block text-xs font-medium text-[#512D3B]">
            Brand Marquee Ribbon Lines (One Phrase Per Line)
          </label>
          <textarea
            id="cms-marquee"
            rows={4}
            value={marqueeText}
            onChange={(e) => setMarqueeText(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-xs leading-relaxed"
          />
        </div>

        {/* Featured Products Selector */}
        <div>
          <p className="text-xs font-medium text-[#512D3B]">
            Featured Storefront Products ({featuredIds.length} selected)
          </p>
          <div className="mt-2 grid max-h-52 grid-cols-1 gap-2 overflow-y-auto rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] p-3 sm:grid-cols-2">
            {allProducts
              .filter((p) => !p.archived)
              .map((product) => {
                const checked = featuredIds.includes(product.id);
                return (
                  <label
                    key={product.id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition-colors ${
                      checked ? 'bg-[#FCE4EC]/75 font-medium text-[#512D3B]' : 'hover:bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFeatured(product.id)}
                      className="accent-[#C2185B]"
                    />
                    <span className="truncate">
                      {product.id} · {product.name}
                    </span>
                  </label>
                );
              })}
          </div>
        </div>

        {/* Active Collections Order Overview */}
        <div className="rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#512D3B]">
              <Globe className="h-3.5 w-3.5 text-[#C2185B]" />
              <span>Active Collection Order ({categories.length})</span>
            </span>
            <span className="text-[11px] text-[#512D3B]/65">
              Reorder or edit in Collections tab
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {categories.map((cat, idx) => (
              <span
                key={cat.id}
                className="rounded-full border border-[#D88CA0]/40 bg-white px-3 py-1 text-[11px] text-[#512D3B]"
              >
                {idx + 1}. {cat.name}
              </span>
            ))}
          </div>
        </div>

        {/* Store Contact & Social Links */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="cms-ig" className="block text-xs font-medium text-[#512D3B]">
              Instagram Handle
            </label>
            <input
              id="cms-ig"
              type="text"
              maxLength={60}
              value={instagramHandle}
              onChange={(e) => setInstagramHandle(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="cms-email" className="block text-xs font-medium text-[#512D3B]">
              Studio Contact Email
            </label>
            <input
              id="cms-email"
              type="email"
              maxLength={160}
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="studio@thebouquetstudio30.in"
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="cms-phone" className="block text-xs font-medium text-[#512D3B]">
              Studio Contact Phone
            </label>
            <input
              id="cms-phone"
              type="text"
              maxLength={30}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+91 ..."
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="cms-city" className="block text-xs font-medium text-[#512D3B]">
              Studio City / Region
            </label>
            <input
              id="cms-city"
              type="text"
              maxLength={80}
              value={studioCity}
              onChange={(e) => setStudioCity(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Founder Spotlight Description */}
        <div>
          <label htmlFor="cms-founder" className="block text-xs font-medium text-[#512D3B]">
            Founder Section Editorial Description (Optional — blank preserves default story)
          </label>
          <textarea
            id="cms-founder"
            rows={4}
            maxLength={1200}
            value={founderDescription}
            onChange={(e) => setFounderDescription(e.target.value)}
            placeholder="Separate paragraphs with a new line. Leave empty to keep Anushka's original editorial story."
            className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-xs leading-relaxed"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-[#FCE4EC] px-4 py-3 text-xs font-medium text-[#C2185B]">
            {error}
          </p>
        )}

        <div className="flex justify-end border-t border-[#FCE4EC] pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-[#C2185B] px-6 py-2.5 text-xs font-medium text-white shadow-sm hover:bg-[#a6144d] disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            <span>{saving ? 'Publishing…' : 'Save & Publish Website Content'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
