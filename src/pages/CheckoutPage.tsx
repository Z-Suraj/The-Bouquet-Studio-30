import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OrderRecord } from '../types/store';
import { formatINR, formatPersonalizationSummary, validateCheckoutForm } from '../utils/commerce';
import { buildWhatsAppClickToChatUrl } from '../utils/whatsapp';
import { ChapterRibbonHeader } from '../components/storefront/SatinRibbonDivider';

interface CreatedCheckoutState {
  order: OrderRecord;
  paymentMode: 'DEMO' | 'LIVE';
  isDemoOrder: boolean;
  isPrivateTestOrder?: boolean;
  qrDataUrl: string | null;
  upiConfigured: boolean;
  whatsappFallbackUrl: string | null;
}

export function CheckoutPage() {
  const { cart, cartTotals, settings, clearCart, showToast } = useStore();

  const [form, setForm] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    shippingAddress: '',
    city: '',
    state: '',
    pincode: '',
    preferredDeliveryDate: '',
    giftNote: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [idempotencyKey] = useState(
    () => `CHK_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  // Payment Screen State after pending order creation
  const [checkoutResult, setCheckoutResult] = useState<CreatedCheckoutState | null>(null);
  const [utr, setUtr] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [utrError, setUtrError] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [livePaymentActive, setLivePaymentActive] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/store/public-config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { paymentActive?: boolean } | null) => {
        if (cfg && typeof cfg.paymentActive === 'boolean') {
          setLivePaymentActive(cfg.paymentActive);
        }
      })
      .catch(() => {});
  }, []);

  const isPrivateTestCart =
    cart.length > 0 &&
    cart.every((item) => item.freeShippingOverride || item.productId === 'TBS-TEST-001');
  const taxRate = isPrivateTestCart ? 0 : Math.max(0, Number(settings.taxRatePercent || 0));
  const estimatedTax = isPrivateTestCart ? 0 : Math.round((cartTotals.subtotal * taxRate) / 100);
  const estimatedTotal = cartTotals.subtotal + cartTotals.shippingFee + estimatedTax;

  const isMobileDevice = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''),
    []
  );

  if (cart.length === 0 && !checkoutResult) {
    return (
      <div className="paper-grain min-h-screen py-20 text-center">
        <div className="mx-auto max-w-xl px-5">
          <h1 className="font-editorial text-4xl font-semibold text-[#512D3B]">
            Your bag is empty
          </h1>
          <p className="mt-3 text-sm text-[#512D3B]/75">
            Select a bouquet or gift hamper before checking out.
          </p>
          <Link
            to="/shop"
            className="mt-6 inline-block rounded-full bg-[#C2185B] px-7 py-3 text-sm font-medium text-white hover:bg-[#a6144d]"
          >
            Return to Boutique
          </Link>
        </div>
      </div>
    );
  }

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const validation = validateCheckoutForm({
      customerName: form.customerName,
      customerEmail: form.customerEmail.trim() || 'guest@thebouquetstudio30.in',
      customerPhone: form.customerPhone,
      shippingAddress: form.shippingAddress,
      city: form.city,
      state: form.state,
      pincode: form.pincode,
    });
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          idempotencyKey,
          ...form,
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            customNote: item.customNote,
            personalization: item.personalization,
          })),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: OrderRecord;
        paymentMode?: 'DEMO' | 'LIVE';
        isDemoOrder?: boolean;
        isPrivateTestOrder?: boolean;
        qrDataUrl?: string | null;
        upiConfigured?: boolean;
        whatsappFallbackUrl?: string | null;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.order) {
        throw new Error(body.error || 'Unable to create pending order.');
      }

      setCheckoutResult({
        order: body.order,
        paymentMode: body.paymentMode || body.order.paymentMode || 'DEMO',
        isDemoOrder: Boolean(body.isDemoOrder ?? body.order.isDemoOrder),
        isPrivateTestOrder: Boolean(body.isPrivateTestOrder),
        qrDataUrl: body.qrDataUrl || null,
        upiConfigured: Boolean(body.upiConfigured),
        whatsappFallbackUrl: body.whatsappFallbackUrl || null,
      });
      clearCart();
      showToast(`Pending order ${body.order.orderNumber} created.`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to place order right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyUpi = async (upiId: string) => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      showToast('Copy failed. Please copy the UPI ID manually.');
    }
  };

  const submitPaymentReference = async (overrideUtr?: string) => {
    if (!checkoutResult) return;
    setUtrError(null);
    setSubmittingUtr(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(checkoutResult.order.orderNumber)}/submit-payment`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trackingToken: checkoutResult.order.trackingToken,
            utr: overrideUtr ?? utr,
          }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: OrderRecord;
        whatsappFallbackUrl?: string | null;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.order) {
        throw new Error(body.error || 'Unable to submit payment details.');
      }
      setCheckoutResult((prev) =>
        prev
          ? {
              ...prev,
              order: body.order!,
              whatsappFallbackUrl: body.whatsappFallbackUrl ?? prev.whatsappFallbackUrl,
            }
          : null
      );
      showToast('Payment reference submitted. Status: Awaiting Verification.');
    } catch (err) {
      setUtrError(err instanceof Error ? err.message : 'Unable to submit payment details.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPaymentReference();
  };

  /* ============================================================================
   * PINK-WHITE PAYMENT INTERFACE (Rendered once pending order is persisted)
   * ========================================================================== */
  if (checkoutResult) {
    const { order, qrDataUrl, upiConfigured, whatsappFallbackUrl } = checkoutResult;
    const upiDest = order.paymentDestinationSnapshot;
    const isSubmitted = order.paymentStatus === 'Awaiting Verification';
    const trackingPath = `/track-order?order=${encodeURIComponent(
      order.orderNumber
    )}&token=${encodeURIComponent(order.trackingToken || '')}`;

    return (
      <div className="paper-grain min-h-screen py-12 lg:py-16">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <div className="rounded-[2.25rem] border border-[#D88CA0]/40 bg-white p-6 shadow-[0_24px_64px_rgba(81,45,59,0.09)] sm:p-10">
            <div className="text-center">
              <p className="text-xs font-semibold tracking-[0.22em] text-[#C2185B] uppercase">
                The Bouquet Studio 30 · Payment
              </p>
              <h1 className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B] sm:text-4xl">
                {isSubmitted ? 'Payment Details Submitted' : 'Complete Your UPI Payment'}
              </h1>
              <p className="mt-2 text-xs text-[#512D3B]/75">
                Order Reference:{' '}
                <strong className="font-semibold text-[#C2185B] tabular-nums">
                  {order.orderNumber}
                </strong>{' '}
                · Status: <strong>{order.paymentStatus}</strong>
              </p>
            </div>

            {/* Amount & Merchant Summary */}
            <div className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] p-5 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium text-[#512D3B]/65 uppercase">
                  Final Payable Amount
                </p>
                <p className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
                  {formatINR(order.totalAmount)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#512D3B]/65 uppercase">
                  Payment Receiver
                </p>
                <p className="mt-1 text-sm font-semibold text-[#512D3B]">
                  {upiDest?.receiverName || 'Anushka (The Bouquet Studio 30)'}
                </p>
                <p className="mt-0.5 text-xs text-[#C2185B]">
                  {upiDest?.upiId || 'Awaiting merchant UPI activation'}
                </p>
              </div>
            </div>

            {/* Dynamic UPI QR & Mobile Deep Link (or Non-Payable Test QR for Private Test Product) */}
            {(!upiConfigured && !(checkoutResult.isPrivateTestOrder && qrDataUrl)) || !qrDataUrl ? (
              <div className="mt-6 rounded-2xl border border-[#D4AF37]/50 bg-[#FFF9FB] p-5 text-xs text-[#512D3B]">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
                  <div>
                    <p className="font-semibold">Online UPI Collection Pending Activation</p>
                    <p className="mt-1 leading-relaxed text-[#512D3B]/75">
                      Your order <strong>{order.orderNumber}</strong> is saved. Real UPI QR
                      collection requires the authorized studio owner to activate payments in Admin
                      Settings. Please send your order summary on WhatsApp (+91 98740 41803) for
                      assistance.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 items-center gap-6 rounded-2xl border border-[#D88CA0]/30 bg-[#FFF9FB] p-6 sm:grid-cols-12">
                <div className="flex flex-col items-center sm:col-span-6">
                  <div className="flex h-[280px] w-[280px] items-center justify-center rounded-2xl border border-[#D88CA0]/40 bg-white p-3 shadow-sm">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`UPI QR Code for ${order.orderNumber} (${formatINR(order.totalAmount)})`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <QrCode className="h-14 w-14 text-[#D88CA0]" />
                    )}
                  </div>
                  <p className="mt-2.5 text-center text-[11px] text-[#512D3B]/70">
                    {checkoutResult.isPrivateTestOrder
                      ? 'Non-Payable Private Test QR (Actual Payment Collection Disabled)'
                      : 'Scan with any compatible UPI app (Desktop)'}
                  </p>
                </div>

                <div className="space-y-4 sm:col-span-6">
                  <div>
                    <p className="text-xs font-semibold text-[#512D3B]">
                      {checkoutResult.isPrivateTestOrder
                        ? 'Private Test Checkout Verification'
                        : 'Instructions for Payment'}
                    </p>
                    {checkoutResult.isPrivateTestOrder ? (
                      <p className="mt-2 text-xs leading-relaxed text-[#512D3B]/80">
                        This test order uses a non-payable <code>DEMO-PAYMENT://</code> QR payload.
                        Real UPI payment collection and WhatsApp notifications are disabled. You may
                        submit a sample UTR below to verify payment status handling.
                      </p>
                    ) : (
                      <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#512D3B]/80">
                        <li>
                          Scan the QR code or tap <strong>Open UPI App</strong> on mobile.
                        </li>
                        <li>
                          Verify the amount is exactly{' '}
                          <strong>{formatINR(order.totalAmount)}</strong>.
                        </li>
                        <li>
                          After completing transfer, enter your{' '}
                          <strong>UTR / Transaction Reference</strong> below so Anushka can verify
                          receipt.
                        </li>
                      </ol>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    {!checkoutResult.isPrivateTestOrder && upiDest?.upiId && (
                      <button
                        type="button"
                        onClick={() => void handleCopyUpi(upiDest.upiId)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#D88CA0]/50 bg-white px-4 py-2 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
                      >
                        {copiedUpi ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedUpi ? 'Copied UPI ID' : 'Copy UPI ID'}</span>
                      </button>
                    )}

                    {order.upiUri && (
                      <a
                        href={order.upiUri}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#a6144d]"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        <span>
                          {isMobileDevice ? 'Open UPI App' : 'Open UPI App (Mobile)'}
                        </span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Payment Reference / UTR Submission */}
            {isSubmitted ? (
              <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-xs text-emerald-950">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">
                      Payment Reference Submitted ({order.paymentReference}) — Awaiting Verification
                    </p>
                    <p className="mt-1 leading-relaxed text-emerald-900/80">
                      Your order remains in <strong>Awaiting Verification</strong> until our studio
                      owner confirms receipt of funds.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitUtr}
                className="mt-6 space-y-3 rounded-2xl border border-[#D88CA0]/35 bg-white p-5"
              >
                <label htmlFor="utr-input" className="block text-xs font-semibold text-[#512D3B]">
                  Submit UPI Transaction Reference / UTR *
                </label>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    id="utr-input"
                    type="text"
                    required
                    value={utr}
                    onChange={(e) => setUtr(e.target.value)}
                    placeholder="e.g., 432819204512"
                    className="flex-1 rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-4 py-2.5 text-sm text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingUtr}
                    className="rounded-full bg-[#512D3B] px-6 py-2.5 text-xs font-medium text-white hover:bg-[#3d212c] disabled:opacity-60"
                  >
                    {submittingUtr ? 'Submitting…' : 'Submit Payment Details'}
                  </button>
                </div>
                {utrError && <p className="text-xs text-[#C2185B]">{utrError}</p>}
              </form>
            )}

            {/* WhatsApp Order Notification Status & Manual Click-to-Chat Fallback */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#FCE4EC] pt-5">
              {checkoutResult.isPrivateTestOrder ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/40 bg-[#FFF9FB] px-4 py-2 text-xs text-[#512D3B]/75">
                  <MessageCircle className="h-4 w-4 text-[#D88CA0]" />
                  <span>WhatsApp notifications disabled for private test orders</span>
                </span>
              ) : order.notificationMode === 'automatic' && order.notificationStatus === 'Sent' ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-900">
                  <MessageCircle className="h-4 w-4 text-emerald-700" />
                  <span>Automatic WhatsApp notification sent to studio</span>
                </span>
              ) : (
                <a
                  href={
                    whatsappFallbackUrl ||
                    buildWhatsAppClickToChatUrl(
                      `Hello The Bouquet Studio 30! Order ID: ${order.orderNumber} | Items: ${order.items
                        .map((i) => `${i.name} x${i.quantity}`)
                        .join(', ')} | Total: INR ${order.totalAmount} | Payment Status: ${
                        order.paymentStatus
                      }`
                    )
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/50 bg-[#FFF9FB] px-4 py-2 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
                >
                  <MessageCircle className="h-4 w-4 text-[#C2185B]" />
                  <span>Send Manual Order Summary on WhatsApp</span>
                </a>
              )}

              <Link
                to={trackingPath}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE4EC] px-5 py-2 text-xs font-medium text-[#C2185B] hover:bg-[#F8C8DC]/60"
              >
                <span>Track Order Status</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ============================================================================
   * CHECKOUT FORM
   * ========================================================================== */
  return (
    <div className="paper-grain min-h-screen py-12 lg:py-16">
      <div className="mx-auto max-w-[1260px] px-5 sm:px-8">
        <ChapterRibbonHeader
          chapter="Checkout"
          title="Delivery & Order Details"
          subtitle="All prices are calculated and verified on the server in Indian Rupees (₹)."
        />

        <form
          onSubmit={handleCheckoutSubmit}
          noValidate
          className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12"
        >
          {/* Left Form */}
          <div className="space-y-7 lg:col-span-7">
            <section className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-6 sm:p-8">
              <h2 className="font-display text-xl font-medium text-[#512D3B]">
                1. Contact & Delivery Information
              </h2>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="chk-name" className="block text-xs font-medium text-[#512D3B]">
                    Customer Name *
                  </label>
                  <input
                    id="chk-name"
                    type="text"
                    required
                    value={form.customerName}
                    onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                  {errors.customerName && (
                    <p className="mt-1 text-xs text-[#C2185B]">{errors.customerName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-phone" className="block text-xs font-medium text-[#512D3B]">
                    Mobile Number *
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    required
                    placeholder="+91 98740 41803"
                    value={form.customerPhone}
                    onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                  {errors.customerPhone && (
                    <p className="mt-1 text-xs text-[#C2185B]">{errors.customerPhone}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-email" className="block text-xs font-medium text-[#512D3B]">
                    Optional Email
                  </label>
                  <input
                    id="chk-email"
                    type="email"
                    value={form.customerEmail}
                    onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="chk-address" className="block text-xs font-medium text-[#512D3B]">
                    Delivery Address *
                  </label>
                  <textarea
                    id="chk-address"
                    rows={2}
                    required
                    value={form.shippingAddress}
                    onChange={(e) => setForm({ ...form, shippingAddress: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                  {errors.shippingAddress && (
                    <p className="mt-1 text-xs text-[#C2185B]">{errors.shippingAddress}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="chk-city" className="block text-xs font-medium text-[#512D3B]">
                    City *
                  </label>
                  <input
                    id="chk-city"
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                  {errors.city && <p className="mt-1 text-xs text-[#C2185B]">{errors.city}</p>}
                </div>

                <div>
                  <label htmlFor="chk-state" className="block text-xs font-medium text-[#512D3B]">
                    State *
                  </label>
                  <input
                    id="chk-state"
                    type="text"
                    required
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                  {errors.state && <p className="mt-1 text-xs text-[#C2185B]">{errors.state}</p>}
                </div>

                <div>
                  <label htmlFor="chk-pin" className="block text-xs font-medium text-[#512D3B]">
                    PIN Code *
                  </label>
                  <input
                    id="chk-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={form.pincode}
                    onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B] tabular-nums"
                  />
                  {errors.pincode && <p className="mt-1 text-xs text-[#C2185B]">{errors.pincode}</p>}
                </div>

                <div>
                  <label htmlFor="chk-date" className="block text-xs font-medium text-[#512D3B]">
                    Preferred Delivery Date
                  </label>
                  <input
                    id="chk-date"
                    type="date"
                    value={form.preferredDeliveryDate}
                    onChange={(e) => setForm({ ...form, preferredDeliveryDate: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="chk-gift" className="block text-xs font-medium text-[#512D3B]">
                    Gift Message & Special Delivery Instructions
                  </label>
                  <textarea
                    id="chk-gift"
                    rows={2}
                    maxLength={500}
                    placeholder="Handwritten card message, delivery timing, or recipient notes…"
                    value={form.giftNote}
                    onChange={(e) => setForm({ ...form, giftNote: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right Order Summary */}
          <aside className="lg:col-span-5">
            <div className="sticky top-24 rounded-[2rem] border border-[#D88CA0]/35 bg-[#FFF4F8] p-6 sm:p-8">
              <h2 className="font-display text-xl font-medium text-[#512D3B]">
                Order Summary ({cartTotals.itemCount})
              </h2>

              <ul className="mt-5 divide-y divide-[#D88CA0]/20">
                {cart.map((item) => {
                  const customSummary = formatPersonalizationSummary(
                    item.personalization,
                    item.customNote
                  );
                  return (
                    <li
                      key={item.lineItemId || item.productId}
                      className="flex items-start gap-3 py-3 text-sm"
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-[#D88CA0]/30"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[#512D3B]">
                          {item.name} × {item.quantity}
                        </p>
                        {customSummary && (
                          <p className="mt-0.5 text-xs text-[#C2185B]">{customSummary}</p>
                        )}
                      </div>
                      <span className="font-semibold text-[#512D3B] tabular-nums">
                        {formatINR(item.price * item.quantity)}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-4 space-y-2 border-t border-[#D88CA0]/25 pt-4 text-sm">
                <div className="flex justify-between text-[#512D3B]/80">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatINR(cartTotals.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#512D3B]/80">
                  <span>Delivery Charges</span>
                  <span className="tabular-nums">
                    {cartTotals.shippingFee === 0 ? 'Complimentary' : formatINR(cartTotals.shippingFee)}
                  </span>
                </div>
                {taxRate > 0 && (
                  <div className="flex justify-between text-[#512D3B]/80">
                    <span>Configured Tax ({taxRate}%)</span>
                    <span className="tabular-nums">{formatINR(estimatedTax)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#D88CA0]/25 pt-3 text-base font-semibold text-[#512D3B]">
                  <span>Final Payable Amount</span>
                  <span className="font-editorial text-2xl tabular-nums">
                    {formatINR(estimatedTotal)}
                  </span>
                </div>
              </div>

              {submitError && (
                <div role="alert" className="mt-4 rounded-xl bg-[#FCE4EC] px-4 py-3 text-xs text-[#C2185B]">
                  {submitError}
                </div>
              )}

              {livePaymentActive === false && (
                <div className="mt-4 rounded-xl border border-[#D4AF37]/45 bg-white px-4 py-3 text-xs text-[#512D3B]">
                  <p className="font-semibold text-[#C2185B]">
                    Online UPI Collection Pending Activation
                  </p>
                  <p className="mt-0.5 text-[#512D3B]/75">
                    You can still place your order now; payment instructions will be shared via
                    WhatsApp (+91 98740 41803) until the owner activates live UPI QR.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-6 w-full rounded-full bg-[#C2185B] px-6 py-4 text-sm font-medium text-white shadow-md transition-colors hover:bg-[#a6144d] disabled:opacity-60"
              >
                {submitting ? 'Creating Order…' : 'Place Order & Proceed to Payment'}
              </button>

              <div className="mt-4 flex items-start gap-2 text-xs text-[#512D3B]/70">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
                <span>
                  Totals are validated on the server. Payments remain Awaiting Verification until
                  confirmed by the owner.
                </span>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}
