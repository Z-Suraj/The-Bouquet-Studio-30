import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, CheckCircle2, Clock, MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OrderStatus, OrderTrackingRecord } from '../types/store';
import { formatINR } from '../utils/commerce';
import { buildWhatsAppClickToChatUrl } from '../utils/whatsapp';
import { ChapterRibbonHeader } from '../components/storefront/SatinRibbonDivider';

const STEPS: OrderStatus[] = [
  'Pending Payment',
  'Awaiting Verification',
  'Confirmed',
  'Preparing',
  'Ready for Dispatch',
  'Shipped',
  'Delivered',
];

export function TrackOrderPage() {
  const [searchParams] = useSearchParams();
  const { lookupOrderTracking, settings } = useStore();

  const [orderInput, setOrderInput] = useState(searchParams.get('order') || '');
  const [tokenInput, setTokenInput] = useState(searchParams.get('token') || '');
  const [result, setResult] = useState<OrderTrackingRecord | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const performLookup = async (code: string, token: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;
    setLoading(true);
    setSearched(true);

    if (token.trim()) {
      try {
        const res = await fetch(
          `/api/orders/track/${encodeURIComponent(cleanCode)}?token=${encodeURIComponent(
            token.trim()
          )}`
        );
        if (res.ok) {
          const data = (await res.json()) as OrderTrackingRecord;
          setResult(data);
          setLoading(false);
          return;
        }
      } catch {
        // Fallback to public lookup below
      }
    }

    const found = await lookupOrderTracking(cleanCode);
    setResult(found);
    setLoading(false);
  };

  useEffect(() => {
    const initial = searchParams.get('order') || '';
    const initialToken = searchParams.get('token') || '';
    if (initial) {
      setOrderInput(initial);
      setTokenInput(initialToken);
      void performLookup(initial, initialToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(orderInput, tokenInput);
  };

  const currentStepIdx = result ? STEPS.indexOf(result.status) : -1;

  return (
    <div className="paper-grain min-h-screen py-12 lg:py-16">
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        <ChapterRibbonHeader
          chapter="Studio Tracking"
          title="Track Your Bouquet Order"
          subtitle="Enter your order number (for example, TBS-261130-XXXX) to see real-time crafting and dispatch progress."
          align="center"
        />

        <form
          onSubmit={handleSubmit}
          className="mt-10 flex flex-col gap-3 rounded-[2rem] border border-[#D88CA0]/30 bg-white p-4 shadow-sm sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D88CA0]" />
            <input
              type="text"
              value={orderInput}
              onChange={(e) => setOrderInput(e.target.value)}
              placeholder="Order number (e.g., TBS-261201-A1B2)"
              aria-label="Order Number"
              className="w-full rounded-full bg-[#FFF9FB] py-3 pl-11 pr-4 text-sm text-[#512D3B] uppercase placeholder:normal-case focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Private tracking token"
            aria-label="Private tracking token"
            className="rounded-full bg-[#FFF9FB] px-4 py-3 text-sm text-[#512D3B] placeholder:text-[#512D3B]/45 focus:outline-none sm:w-48"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-full bg-[#C2185B] px-7 py-3 text-sm font-medium text-white transition-colors hover:bg-[#a6144d] disabled:opacity-60"
          >
            {loading ? 'Checking…' : 'Track Order'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <a
            href={buildWhatsAppClickToChatUrl(
              `Hello The Bouquet Studio 30! I need support with order ${
                orderInput.trim() || 'my recent order'
              }.`,
              settings.whatsappNumber
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/45 bg-white px-5 py-2 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
          >
            <MessageCircle className="h-4 w-4 text-[#C2185B]" />
            <span>Order Support on WhatsApp ({settings.supportPhone || '+91 98740 41803'})</span>
          </a>
        </div>

        {searched && !loading && !result && (
          <div className="mt-8 rounded-[2rem] border border-[#D88CA0]/25 bg-white p-8 text-center">
            <p className="font-display text-xl text-[#512D3B]">No order found for “{orderInput}”</p>
            <p className="mt-2 text-xs text-[#512D3B]/70">
              Please verify the exact order code from your confirmation screen.
            </p>
          </div>
        )}

        {result && (
          <div className="mt-8 rounded-[2rem] border border-[#D88CA0]/30 bg-white p-7 shadow-sm sm:p-10">
            <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#FCE4EC] pb-5">
              <div>
                <p className="text-xs font-medium tracking-wider text-[#C2185B] uppercase">
                  Order Reference
                </p>
                <h2 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
                  {result.orderNumber}
                </h2>
              </div>
              <div className="text-right text-xs text-[#512D3B]/75">
                <p>
                  Items: <strong className="text-[#512D3B] tabular-nums">{result.itemCount}</strong> ·{' '}
                  <strong className="text-[#512D3B] tabular-nums">
                    {formatINR(result.totalAmount)}
                  </strong>
                </p>
                <p className="mt-1">
                  Payment: <strong className="text-[#C2185B]">{result.paymentStatus}</strong>
                </p>
              </div>
            </div>

            {result.status === 'Cancelled' ? (
              <p className="mt-6 rounded-2xl bg-[#FCE4EC] p-4 text-sm font-medium text-[#C2185B]">
                This order has been marked as Cancelled.
              </p>
            ) : (
              <ol className="mt-8 space-y-4">
                {STEPS.map((step, idx) => {
                  const completed = currentStepIdx >= idx;
                  const active = currentStepIdx === idx;
                  return (
                    <li key={step} className="flex items-center gap-4">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                          completed
                            ? 'border-[#C2185B] bg-[#C2185B] text-white'
                            : 'border-[#D88CA0]/40 bg-[#FFF9FB] text-[#D88CA0]'
                        }`}
                      >
                        {completed ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}
                      </span>
                      <div>
                        <p
                          className={`text-sm font-medium ${
                            active ? 'text-[#C2185B]' : completed ? 'text-[#512D3B]' : 'text-[#512D3B]/50'
                          }`}
                        >
                          {step}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {result.trackingNote && (
              <div className="mt-7 rounded-2xl bg-[#FFF9FB] p-4 text-xs leading-relaxed text-[#512D3B]/80 border border-[#D88CA0]/20">
                <strong className="text-[#512D3B]">Studio Note:</strong> {result.trackingNote}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
