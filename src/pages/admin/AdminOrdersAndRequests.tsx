import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Check, Eye, Lock, Search, XCircle } from 'lucide-react';
import { db, handleFirestoreError, isFirebaseConfigured, OperationType } from '../../lib/firebase';
import {
  CustomBouquetRequest,
  CustomRequestStatus,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
} from '../../types/store';
import { formatINR } from '../../utils/commerce';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { ADMIN_ORDER_STATUSES, canTransitionPaymentStatus } from '../../utils/adminAuth';
import { recordAdminAuditLog } from '../../utils/auditLog';

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Pending Verification',
  'Awaiting Payment',
  'Verified',
  'Refunded',
];

const CUSTOM_STATUSES: CustomRequestStatus[] = [
  'New Inquiry',
  'Quoted',
  'Confirmed',
  'In Crafting',
  'Completed',
  'Declined',
  'Archived',
];

function formatTimestamp(ts: unknown): string {
  if (!ts) return '—';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime())
      ? ts
      : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return '—';
}

export function AdminOrdersPage() {
  const { showToast } = useStore();
  const { adminRole, adminProfile, getAdminHeaders } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [demoOrders, setDemoOrders] = useState<OrderRecord[]>([]);
  const [orderTab, setOrderTab] = useState<'live' | 'demo'>('live');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [savingOrder, setSavingOrder] = useState<string | null>(null);

  const loadServerOrders = async () => {
    try {
      const res = await fetch('/api/admin/orders', { credentials: 'include' });
      if (res.ok) {
        const body = (await res.json()) as { orders?: OrderRecord[]; demoOrders?: OrderRecord[] };
        if (Array.isArray(body.orders)) setOrders(body.orders);
        if (Array.isArray(body.demoOrders)) setDemoOrders(body.demoOrders);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadServerOrders();
  }, []);

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    return onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        if (!snap.empty) {
          setOrders(snap.docs.map((d) => d.data() as OrderRecord));
        }
      },
      () => {}
    );
  }, []);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const source = orderTab === 'live' ? orders : demoOrders;
    return source.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (
        q &&
        !`${o.orderNumber} ${o.customerName} ${o.customerEmail} ${o.city} ${o.items
          .map((i) => i.name)
          .join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, demoOrders, orderTab, search, statusFilter]);

  const updateOrderStatus = async (
    order: OrderRecord,
    nextStatus: OrderStatus,
    nextPaymentStatus: PaymentStatus
  ) => {
    if (!canTransitionPaymentStatus(order.paymentStatus, nextPaymentStatus, adminRole)) {
      showToast('Verified payment records are locked and cannot be downgraded.');
      return;
    }

    setSavingOrder(order.orderNumber);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.orderNumber)}/status`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          credentials: 'include',
          body: JSON.stringify({ status: nextStatus, trackingNote: order.trackingNote || '' }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: OrderRecord;
        error?: string;
      };
      if (res.ok && body.ok && body.order) {
        setOrders((prev) =>
          prev.map((o) => (o.orderNumber === order.orderNumber ? body.order! : o))
        );
        showToast(`Order ${order.orderNumber} updated to "${nextStatus}".`);
        setSavingOrder(null);
        return;
      }
      if (res.status === 409) {
        showToast(body.error || 'Verify payment before confirming this order.');
        setSavingOrder(null);
        return;
      }

      if (!db) throw new Error(body.error || 'Unable to update order.');
      const batch = writeBatch(db);
      const note = order.trackingNote || '';
      batch.update(doc(db, 'orders', order.orderNumber), {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        trackingNote: note,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'orderTracking', order.orderNumber), {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        trackingNote: note,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      if (adminProfile) {
        void recordAdminAuditLog({
          actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
          action: 'ORDER_STATUS_CHANGED',
          targetType: 'order',
          targetId: order.orderNumber,
          summary: `Order ${order.orderNumber} updated: status=${nextStatus}, payment=${nextPaymentStatus}.`,
        });
      }

      showToast(`Order ${order.orderNumber} updated to "${nextStatus}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setSavingOrder(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">Fulfillment</p>
          <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
            Orders ({filteredOrders.length})
          </h1>
          <p className="mt-1 text-xs text-[#512D3B]/65">
            Manage order statuses, verify payments, and inspect personalization notes. Demo test
            orders are kept separate from live orders.
          </p>
        </div>
        <div className="inline-flex rounded-full border border-[#D88CA0]/40 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setOrderTab('live')}
            className={`rounded-full px-3.5 py-1.5 font-medium ${
              orderTab === 'live' ? 'bg-[#C2185B] text-white' : 'text-[#512D3B]/75'
            }`}
          >
            Live Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setOrderTab('demo')}
            className={`rounded-full px-3.5 py-1.5 font-medium ${
              orderTab === 'demo' ? 'bg-[#512D3B] text-white' : 'text-[#512D3B]/75'
            }`}
          >
            Demo Test Orders ({demoOrders.length})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D88CA0]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order ID, customer name, city, or product…"
            aria-label="Search orders"
            className="w-full rounded-full border border-[#D88CA0]/40 bg-white py-2 pl-10 pr-4 text-xs text-[#512D3B]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'All' | OrderStatus)}
          aria-label="Filter orders by status"
          className="rounded-full border border-[#D88CA0]/40 bg-white px-4 py-2 text-xs text-[#512D3B]"
        >
          <option value="All">All Statuses</option>
          {ADMIN_ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-10 text-center text-sm text-[#512D3B]/70">
          {orders.length === 0
            ? 'No customer orders recorded yet. Real orders placed via checkout appear here automatically.'
            : 'No orders match the current filter.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#D88CA0]/25 bg-white">
          <table className="w-full min-w-[960px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF9FB] text-[11px] font-semibold tracking-wide text-[#512D3B]/70 uppercase">
                <th className="px-4 py-3.5">Order ID</th>
                <th className="px-4 py-3.5">Customer</th>
                <th className="px-4 py-3.5">Ordered Products</th>
                <th className="px-4 py-3.5 text-right">Total Amount</th>
                <th className="px-4 py-3.5">Payment Status</th>
                <th className="px-4 py-3.5">Order Status</th>
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {filteredOrders.map((order) => {
                const isVerifiedLocked = order.paymentStatus === 'Verified';
                return (
                  <tr key={order.orderNumber} className="hover:bg-[#FFF9FB]">
                    <td className="px-4 py-3 font-semibold text-[#512D3B] tabular-nums">
                      <Link
                        to={`/admin/orders/${encodeURIComponent(order.orderNumber)}`}
                        className="text-[#C2185B] hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#512D3B]">{order.customerName}</p>
                      <p className="text-[11px] text-[#512D3B]/65">
                        {order.city} · {order.customerPhone}
                      </p>
                    </td>
                    <td className="px-4 py-3 max-w-[220px]">
                      <ul className="space-y-0.5 text-[#512D3B]/80">
                        {order.items.slice(0, 2).map((item, idx) => (
                          <li key={item.lineItemId || `${item.productId}-${idx}`} className="truncate">
                            {item.quantity} × {item.name}
                          </li>
                        ))}
                        {order.items.length > 2 && (
                          <li className="text-[10px] text-[#C2185B]">
                            +{order.items.length - 2} more item(s)
                          </li>
                        )}
                      </ul>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#512D3B] tabular-nums">
                      {formatINR(order.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {isVerifiedLocked && (
                          <span title="Verified payment locked">
                            <Lock className="h-3.5 w-3.5 text-emerald-600" />
                          </span>
                        )}
                        <select
                          aria-label={`Payment status for ${order.orderNumber}`}
                          disabled={savingOrder === order.orderNumber}
                          value={order.paymentStatus}
                          onChange={(e) =>
                            void updateOrderStatus(
                              order,
                              order.status,
                              e.target.value as PaymentStatus
                            )
                          }
                          className="rounded-lg border border-[#D88CA0]/40 bg-[#FFF9FB] px-2 py-1.5 text-[11px]"
                        >
                          {PAYMENT_STATUSES.map((ps) => (
                            <option
                              key={ps}
                              value={ps}
                              disabled={!canTransitionPaymentStatus(order.paymentStatus, ps, adminRole)}
                            >
                              {ps}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Order status for ${order.orderNumber}`}
                        disabled={savingOrder === order.orderNumber}
                        value={order.status}
                        onChange={(e) =>
                          void updateOrderStatus(
                            order,
                            e.target.value as OrderStatus,
                            order.paymentStatus
                          )
                        }
                        className="rounded-lg border border-[#D88CA0]/40 bg-[#FFF9FB] px-2 py-1.5 text-[11px]"
                      >
                        {ADMIN_ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-[#512D3B]/65 tabular-nums">
                      {formatTimestamp(order.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/admin/orders/${encodeURIComponent(order.orderNumber)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D88CA0]/45 px-2.5 py-1.5 font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Details</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminCustomRequestsPage() {
  const { showToast } = useStore();
  const [requests, setRequests] = useState<CustomBouquetRequest[]>([]);
  const [draftQuotes, setDraftQuotes] = useState<Record<string, { price: string; notes: string }>>({});
  const [savingCode, setSavingCode] = useState<string | null>(null);

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    return onSnapshot(
      collection(db, 'customRequests'),
      (snap) => setRequests(snap.docs.map((d) => d.data() as CustomBouquetRequest)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'customRequests')
    );
  }, []);

  const updateRequest = async (
    req: CustomBouquetRequest,
    updates: Partial<Pick<CustomBouquetRequest, 'status' | 'quotedPrice' | 'adminNotes'>>
  ) => {
    if (!db) return;
    setSavingCode(req.requestCode);
    try {
      await updateDoc(doc(db, 'customRequests', req.requestCode), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      showToast(`Custom request ${req.requestCode} updated.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customRequests/${req.requestCode}`);
    } finally {
      setSavingCode(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">
          Bespoke Studio
        </p>
        <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
          Custom Bouquet Requests ({requests.length})
        </h1>
        <p className="mt-1 text-xs text-[#512D3B]/65">
          Review bespoke customer inquiries, provide INR price quotations, add studio notes, and
          accept or decline requests.
        </p>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-10 text-center text-sm text-[#512D3B]/70">
          No custom bouquet inquiries submitted yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {requests.map((req) => {
            const draft = draftQuotes[req.requestCode] || {
              price: String(req.quotedPrice ?? req.estimatedBudget),
              notes: req.adminNotes || '',
            };
            return (
              <div
                key={req.requestCode}
                className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#C2185B] tabular-nums">
                      {req.requestCode}
                    </p>
                    <h2 className="font-display text-lg font-medium text-[#512D3B]">
                      {req.customerName}
                    </h2>
                    <p className="text-xs text-[#512D3B]/70">
                      {req.customerPhone} {req.customerEmail ? `· ${req.customerEmail}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-[#512D3B]/60">Customer Budget</p>
                    <span className="text-base font-semibold text-[#512D3B] tabular-nums">
                      {formatINR(req.estimatedBudget)}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#FFF9FB] p-4 text-xs space-y-1.5 text-[#512D3B]/80">
                  <p>
                    <strong>Style:</strong> {req.baseStyle} · <strong>Occasion:</strong>{' '}
                    {req.occasion}
                  </p>
                  <p>
                    <strong>Wrap:</strong> {req.wrapPalette}
                    {req.ribbonColor ? ` · Ribbon: ${req.ribbonColor}` : ''}
                    {req.preferredDate ? ` · Target Date: ${req.preferredDate}` : ''}
                  </p>
                  {req.addons?.length > 0 && (
                    <p>
                      <strong>Add-Ons:</strong> {req.addons.join(', ')}
                    </p>
                  )}
                  {req.personalMessage && (
                    <p>
                      <strong>Personal Message:</strong> {req.personalMessage}
                    </p>
                  )}
                  {req.referencePhotoUrl && (
                    <div className="pt-2">
                      <p className="mb-1 text-[11px] font-medium text-[#C2185B]">
                        Private Customer Reference Photo:
                      </p>
                      <img
                        src={req.referencePhotoUrl}
                        alt="Customer reference"
                        className="h-24 w-24 rounded-lg border border-[#D88CA0]/35 object-cover"
                      />
                    </div>
                  )}
                </div>

                {/* Quotation & Studio Notes */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#512D3B]/75">
                      Studio Quote (INR ₹)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={draft.price}
                      onChange={(e) =>
                        setDraftQuotes((prev) => ({
                          ...prev,
                          [req.requestCode]: { ...draft, price: e.target.value },
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#512D3B]/75">
                      Admin Notes / Quote Details
                    </label>
                    <input
                      type="text"
                      value={draft.notes}
                      onChange={(e) =>
                        setDraftQuotes((prev) => ({
                          ...prev,
                          [req.requestCode]: { ...draft, notes: e.target.value },
                        }))
                      }
                      placeholder="Wrapping notes, timeline, or quotation breakdown"
                      className="mt-1 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Quick Actions & Status Selector */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#FCE4EC] pt-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={savingCode === req.requestCode}
                      onClick={() =>
                        void updateRequest(req, {
                          status: 'Quoted',
                          quotedPrice: Math.max(1, Math.round(Number(draft.price) || req.estimatedBudget)),
                          adminNotes: draft.notes.trim(),
                        })
                      }
                      className="rounded-full border border-[#C2185B]/45 bg-[#FFF4F8] px-3.5 py-1.5 text-[11px] font-medium text-[#C2185B] hover:bg-[#FCE4EC]"
                    >
                      Save Quote
                    </button>
                    <button
                      type="button"
                      disabled={savingCode === req.requestCode}
                      onClick={() =>
                        void updateRequest(req, {
                          status: 'Confirmed',
                          quotedPrice: Math.max(1, Math.round(Number(draft.price) || req.estimatedBudget)),
                          adminNotes: draft.notes.trim(),
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-[#C2185B] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#a6144d]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingCode === req.requestCode}
                      onClick={() =>
                        void updateRequest(req, {
                          status: 'Declined',
                          adminNotes: draft.notes.trim(),
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[#D88CA0]/45 px-3 py-1.5 text-[11px] font-medium text-[#512D3B]/75 hover:border-[#C2185B] hover:text-[#C2185B]"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>

                  <select
                    aria-label={`Status for ${req.requestCode}`}
                    value={req.status}
                    onChange={(e) =>
                      void updateRequest(req, { status: e.target.value as CustomRequestStatus })
                    }
                    className="rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-1.5 text-xs"
                  >
                    {CUSTOM_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
