import React, { useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { buildWhatsAppClickToChatUrl } from '../utils/whatsapp';
import { Check, Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ChapterRibbonHeader, SatinBowAccent } from '../components/storefront/SatinRibbonDivider';
import {
  CUSTOM_ADDONS,
  CUSTOM_BASE_STYLES,
  calculateCustomBouquetEstimate,
  formatINR,
} from '../utils/commerce';
import { CustomBouquetRequest } from '../types/store';
import { TiltedCard } from '../components/motion/ReactBitsPrimitives';
import { CINEMATIC_ASSETS } from '../components/motion/SignatureRibbonAndPetals';

const WRAP_OPTIONS = [
  { name: 'Blush & Pearl', color: '#F8C8DC', accent: '#FFF9FB' },
  { name: 'Noir & Champagne Gold', color: '#241B20', accent: '#D4AF37' },
  { name: 'Royal Burgundy', color: '#6A1B3A', accent: '#D4AF37' },
  { name: 'Porcelain Ivory', color: '#FAF2F4', accent: '#D88CA0' },
  { name: 'Ocean Pastel Blue', color: '#B7D7EE', accent: '#FFF9FB' },
];

const RIBBON_OPTIONS = ['Raspberry Satin', 'Blush Pink Organza', 'Crimson Velvet', 'Champagne Gold', 'Pearl White'];

const OCCASIONS = ['Birthday', 'Anniversary', 'Best Friend', 'Proposal / Date', 'Graduation', 'Just Because'];

export function CustomBouquetPage() {
  const [searchParams] = useSearchParams();
  const { submitCustomBouquetRequest, showToast } = useStore();

  const [baseStyleId, setBaseStyleId] = useState(
    searchParams.get('style') || CUSTOM_BASE_STYLES[0].id
  );
  const [wrapPalette, setWrapPalette] = useState(
    searchParams.get('wrap') || WRAP_OPTIONS[0].name
  );
  const [ribbonColor, setRibbonColor] = useState(RIBBON_OPTIONS[0]);
  const [occasion, setOccasion] = useState(searchParams.get('occasion') || OCCASIONS[0]);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [personalMessage, setPersonalMessage] = useState('');
  const [preferredDate, setPreferredDate] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<CustomBouquetRequest | null>(null);

  const estimatedBudget = useMemo(
    () => calculateCustomBouquetEstimate(baseStyleId, selectedAddons),
    [baseStyleId, selectedAddons]
  );

  const selectedStyle =
    CUSTOM_BASE_STYLES.find((s) => s.id === baseStyleId) || CUSTOM_BASE_STYLES[0];
  const selectedWrapObj =
    WRAP_OPTIONS.find((w) => w.name === wrapPalette) || WRAP_OPTIONS[0];

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (customerName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    const digits = customerPhone.replace(/[\s\-+]/g, '');
    if (digits.length < 10 || !/^\d+$/.test(digits)) {
      setFormError('Please enter a valid 10-digit Indian phone or WhatsApp number.');
      return;
    }

    setSubmitting(true);
    try {
      const addonLabels = selectedAddons
        .map((id) => CUSTOM_ADDONS.find((a) => a.id === id)?.label)
        .filter((x): x is string => Boolean(x));

      const result = await submitCustomBouquetRequest({
        customerName,
        customerPhone,
        customerEmail: customerEmail || undefined,
        occasion,
        baseStyle: selectedStyle.label,
        wrapPalette,
        ribbonColor,
        addons: addonLabels,
        personalMessage: personalMessage || undefined,
        estimatedBudget,
        preferredDate: preferredDate || undefined,
      });

      setSubmittedRequest(result);
      showToast(`Custom bouquet request ${result.requestCode} submitted!`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRequest) {
    return (
      <div className="paper-grain min-h-screen py-16">
        <div className="mx-auto max-w-2xl px-5">
          <div className="rounded-[2.25rem] border border-[#D88CA0]/35 bg-white p-8 text-center shadow-sm sm:p-12">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FCE4EC] text-[#C2185B]">
              <Check className="h-7 w-7" />
            </div>
            <p className="mt-5 font-script text-3xl text-[#C2185B]">Bespoke Request Received</p>
            <h1 className="mt-2 font-editorial text-4xl font-semibold text-[#512D3B]">
              Reference {submittedRequest.requestCode}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#512D3B]/75">
              Thank you, {submittedRequest.customerName}. Our bouquet studio has logged your bespoke design inquiry ({submittedRequest.baseStyle} in {submittedRequest.wrapPalette}). We will confirm final pricing, photo uploads, and delivery timing directly with you.
            </p>
            <div className="mt-6 rounded-2xl bg-[#FFF9FB] p-5 text-left text-sm space-y-1.5 border border-[#D88CA0]/20">
              <div className="flex justify-between">
                <span className="text-[#512D3B]/65">Estimated Budget</span>
                <span className="font-semibold text-[#512D3B] tabular-nums">
                  {formatINR(submittedRequest.estimatedBudget)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#512D3B]/65">Occasion</span>
                <span className="text-[#512D3B]">{submittedRequest.occasion}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#512D3B]/65">Status</span>
                <span className="font-medium text-[#C2185B]">{submittedRequest.status}</span>
              </div>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to="/shop"
                className="rounded-full bg-[#C2185B] px-6 py-3 text-sm font-medium text-white hover:bg-[#a6144d]"
              >
                Explore Ready Bouquets
              </Link>
              <button
                type="button"
                onClick={() => setSubmittedRequest(null)}
                className="rounded-full border border-[#D88CA0]/50 px-6 py-3 text-sm font-medium text-[#512D3B] hover:border-[#C2185B]"
              >
                Create Another Design
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="paper-grain min-h-screen py-12 lg:py-16">
      <div className="mx-auto max-w-[1300px] px-5 sm:px-8">
        <ChapterRibbonHeader
          chapter="Bespoke Atelier"
          title="Create Your Custom Bouquet"
          subtitle="Tailor the base style, Korean wrapping palette, satin ribbon, chocolates, and personalized keepsakes. Submit your inquiry directly to our studio."
        />

        <form onSubmit={handleSubmit} className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Configurator Controls */}
          <div className="space-y-8 lg:col-span-7">
            {/* Step 1: Base Arrangement */}
            <section className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-6 sm:p-8">
              <h2 className="font-display text-xl font-medium text-[#512D3B]">
                01. Select Base Arrangement
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {CUSTOM_BASE_STYLES.map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => setBaseStyleId(style.id)}
                    className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
                      baseStyleId === style.id
                        ? 'border-[#C2185B] bg-[#FCE4EC]/45'
                        : 'border-[#D88CA0]/30 bg-[#FFF9FB] hover:border-[#D88CA0]'
                    }`}
                  >
                    <span className="text-sm font-medium text-[#512D3B]">{style.label}</span>
                    <span className="ml-3 shrink-0 text-sm font-semibold text-[#C2185B] tabular-nums">
                      {formatINR(style.price)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Step 2: Wrap & Ribbon Styling */}
            <section className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-6 sm:p-8">
              <h2 className="font-display text-xl font-medium text-[#512D3B]">
                02. Wrapping Palette & Satin Ribbon
              </h2>
              <div className="mt-4">
                <p className="text-xs font-medium text-[#512D3B]/65 uppercase tracking-wider">
                  Wrapping Paper Palette
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {WRAP_OPTIONS.map((w) => (
                    <button
                      key={w.name}
                      type="button"
                      onClick={() => setWrapPalette(w.name)}
                      className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                        wrapPalette === w.name
                          ? 'border-[#C2185B] bg-[#FCE4EC]/50 text-[#512D3B]'
                          : 'border-[#D88CA0]/35 bg-white text-[#512D3B]/80'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border"
                        style={{ backgroundColor: w.color, borderColor: w.accent }}
                      />
                      <span>{w.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6">
                <p className="text-xs font-medium text-[#512D3B]/65 uppercase tracking-wider">
                  Satin Ribbon Tie
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {RIBBON_OPTIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRibbonColor(r)}
                      className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                        ribbonColor === r
                          ? 'bg-[#512D3B] text-white'
                          : 'border border-[#D88CA0]/35 text-[#512D3B]/80 hover:border-[#512D3B]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Step 3: Add-Ons */}
            <section className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-6 sm:p-8">
              <h2 className="font-display text-xl font-medium text-[#512D3B]">
                03. Personal Add-Ons & Keepsakes
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {CUSTOM_ADDONS.map((addon) => {
                  const active = selectedAddons.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon.id)}
                      aria-pressed={active}
                      className={`flex items-center justify-between rounded-2xl border p-3.5 text-left text-xs transition-colors ${
                        active
                          ? 'border-[#C2185B] bg-[#FCE4EC]/50 text-[#512D3B]'
                          : 'border-[#D88CA0]/25 bg-[#FFF9FB] text-[#512D3B]/85'
                      }`}
                    >
                      <span className="font-medium">{addon.label}</span>
                      <span className="ml-2 shrink-0 font-semibold text-[#C2185B] tabular-nums">
                        +{formatINR(addon.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 4: Details & Contact */}
            <section className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-6 sm:p-8">
              <h2 className="font-display text-xl font-medium text-[#512D3B]">
                04. Occasion & Delivery Details
              </h2>
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="custom-occasion" className="block text-xs font-medium text-[#512D3B]">
                    Occasion
                  </label>
                  <select
                    id="custom-occasion"
                    value={occasion}
                    onChange={(e) => setOccasion(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  >
                    {OCCASIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="custom-date" className="block text-xs font-medium text-[#512D3B]">
                    Preferred Delivery Date
                  </label>
                  <input
                    id="custom-date"
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>

                <div>
                  <label htmlFor="custom-name" className="block text-xs font-medium text-[#512D3B]">
                    Your Full Name *
                  </label>
                  <input
                    id="custom-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g., Riya Verma"
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>

                <div>
                  <label htmlFor="custom-phone" className="block text-xs font-medium text-[#512D3B]">
                    Phone / WhatsApp Number *
                  </label>
                  <input
                    id="custom-phone"
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="10-digit Indian mobile number"
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="custom-email" className="block text-xs font-medium text-[#512D3B]">
                    Email Address (Optional)
                  </label>
                  <input
                    id="custom-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="custom-msg" className="block text-xs font-medium text-[#512D3B]">
                    Handwritten Card Note or Special Requests
                  </label>
                  <textarea
                    id="custom-msg"
                    rows={3}
                    maxLength={500}
                    value={personalMessage}
                    onChange={(e) => setPersonalMessage(e.target.value)}
                    placeholder="Tell us the recipient's favorite chocolates, flower shades, or card message..."
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>
              </div>

              {formError && (
                <p role="alert" className="mt-4 rounded-xl bg-[#FCE4EC] px-4 py-2.5 text-xs font-medium text-[#C2185B]">
                  {formError}
                </p>
              )}
            </section>
          </div>

          {/* Right Sticky Live Bespoke Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-[2.25rem] border border-[#D88CA0]/35 bg-white p-7 shadow-[0_20px_50px_rgba(81,45,59,0.07)] sm:p-8">
              {/* Floating 3D-Perspective Gift Box + Palette Preview */}
              <TiltedCard maxTilt={6} className="overflow-hidden rounded-[1.5rem]">
                <div
                  className="relative flex flex-col items-center justify-center rounded-[1.5rem] border p-6 text-center"
                  style={{
                    backgroundColor: selectedWrapObj.color,
                    borderColor: selectedWrapObj.accent,
                    color:
                      selectedWrapObj.color === '#241B20' || selectedWrapObj.color === '#6A1B3A'
                        ? '#FFF9FB'
                        : '#512D3B',
                  }}
                >
                  <img
                    src={CINEMATIC_ASSETS.giftBox}
                    alt="Luxury keepsake gift box tied with satin pink ribbon"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-32 w-auto object-contain drop-shadow-[0_14px_24px_rgba(81,45,59,0.22)]"
                  />
                  <SatinBowAccent className="mt-2 h-6 w-12" />
                  <p className="mt-2 font-editorial text-2xl font-semibold">{selectedStyle.label}</p>
                  <p className="mt-1 text-xs opacity-80">
                    {wrapPalette} · {ribbonColor}
                  </p>
                </div>
              </TiltedCard>

              <div className="mt-6 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#512D3B]/65">Base Arrangement</span>
                  <span className="font-medium text-[#512D3B] tabular-nums">
                    {formatINR(selectedStyle.price)}
                  </span>
                </div>

                {selectedAddons.map((id) => {
                  const addon = CUSTOM_ADDONS.find((a) => a.id === id);
                  if (!addon) return null;
                  return (
                    <div key={id} className="flex justify-between text-xs">
                      <span className="text-[#512D3B]/75">{addon.label}</span>
                      <span className="font-medium text-[#512D3B] tabular-nums">
                        +{formatINR(addon.price)}
                      </span>
                    </div>
                  );
                })}

                <div className="flex items-baseline justify-between border-t border-[#FCE4EC] pt-4">
                  <span className="text-xs font-medium tracking-wider text-[#512D3B]/70 uppercase">
                    Estimated Total
                  </span>
                  <span className="font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
                    {formatINR(estimatedBudget)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-7 flex w-full items-center justify-center gap-2 rounded-full bg-[#C2185B] px-6 py-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#a6144d] disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                <span>{submitting ? 'Submitting Inquiry…' : 'Submit Custom Bouquet Request'}</span>
              </button>

              <p className="mt-4 text-center text-[11px] leading-relaxed text-[#512D3B]/60">
                No payment is charged now. Our studio reviews your custom arrangement and confirms final availability before payment.
              </p>

              <a
                href={buildWhatsAppClickToChatUrl(
                  `Hello The Bouquet Studio 30! I am designing a custom ${baseStyleId} bouquet (${occasion}) with an estimated budget of ${formatINR(
                    estimatedBudget
                  )}.`
                )}
                target="_blank"
                rel="noreferrer"
                className="mt-4 flex w-full items-center justify-center rounded-full border border-[#D88CA0]/45 bg-[#FFF9FB] px-5 py-2.5 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
              >
                Chat on WhatsApp (+91 98740 41803)
              </a>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}
