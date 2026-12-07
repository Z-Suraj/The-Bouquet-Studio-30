import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ArrowLeft, Check, Lock, MapPin, Package, User } from 'lucide-react';
import { db, handleFirestoreError, isFirebaseConfigured, OperationType } from '../../lib/firebase';
import { OrderRecord, OrderStatus, PaymentStatus } from '../../types/store';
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

export function AdminOrderDetailPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const { showToast } = useStore();
  const { adminRole, adminProfile } = useAuth();

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<OrderStatus>('Pending');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Pending Verification');
  const [trackingNote, setTrackingNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!db || !isFirebaseConfigured || !orderNumber) {
      setLoading(false);
      return;
    }
    return onSnapshot(
      doc(db, 'orders', orderNumber),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as OrderRecord;
          setOrder(data);
          setStatus(data.status);
          setPaymentStatus(data.paymentStatus);
          setTrackingNote(data.trackingNote || '');
        } else {
          setOrder(null);
        }
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.GET, `orders/${orderNumber}`);
      }
    );
  }, [orderNumber]);

  const handleSave = async () => {
    if (!db || !order) return;
    if (!canTransitionPaymentStatus(order.paymentStatus, paymentStatus, adminRole)) {
      showToast('Verified payment records cannot be reverted.');
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.orderNumber), {
        status,
        paymentStatus,
        trackingNote: trackingNote.trim(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'orderTracking', order.orderNumber), {
        status,
        paymentStatus,
        trackingNote: trackingNote.trim(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      if (adminProfile) {
        void recordAdminAuditLog({
          actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
          action: 'ORDER_STATUS_CHANGED',
          targetType: 'order',
          targetId: order.orderNumber,
          summary: `Updated ${order.orderNumber}: status=${status}, payment=${paymentStatus}.`,
        });
      }
      showToast(`Saved updates for order ${order.orderNumber}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.orderNumber}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-8 text-center text-xs text-[#512D3B]/65">
        Loading order record…
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-lg rounded-3xl border border-[#D88CA0]/30 bg-white p-8 text-center">
        <h1 className="font-editorial text-2xl font-semibold text-[#512D3B]">Order Not Found</h1>
        <p className="mt-2 text-xs text-[#512D3B]/70">
          No order exists with reference “{orderNumber}”.
        </p>
        <Link
          to="/admin/orders"
          className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Orders</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <Link
          to="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C2185B] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Orders</span>
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
              Order {order.orderNumber}
            </h1>
            <p className="text-xs text-[#512D3B]/65">
              Payment Method: {order.paymentMethod} · Historical item prices are permanently
              preserved.
            </p>
          </div>
          <p className="font-editorial text-3xl font-semibold text-[#C2185B] tabular-nums">
            {formatINR(order.totalAmount)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Customer & Delivery Details */}
        <section className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C2185B] uppercase">
            <User className="h-4 w-4" />
            <span>Customer & Delivery</span>
          </div>
          <div className="space-y-1 text-xs text-[#512D3B]">
            <p className="text-sm font-semibold">{order.customerName}</p>
            <p>{order.customerEmail}</p>
            <p className="tabular-nums">{order.customerPhone}</p>
          </div>
          <div className="rounded-xl bg-[#FFF9FB] p-3.5 text-xs text-[#512D3B]/80">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#512D3B]">
              <MapPin className="h-3.5 w-3.5 text-[#C2185B]" />
              <span>Shipping Address</span>
            </div>
            <p>{order.shippingAddress}</p>
            <p>
              {order.city}, {order.state} — {order.pincode}
            </p>
          </div>
          {order.giftNote && (
            <div className="rounded-xl border border-[#D4AF37]/40 bg-[#FFF9FB] p-3.5 text-xs">
              <p className="font-semibold text-[#512D3B]">Order Gift Note</p>
              <p className="mt-1 italic text-[#512D3B]/80">“{order.giftNote}”</p>
            </div>
          )}
        </section>

        {/* Fulfillment & Payment Controls */}
        <section className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6 space-y-4 lg:col-span-2">
          <h2 className="font-display text-base font-medium text-[#512D3B]">
            Fulfillment & Tracking Controls
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="detail-status" className="block text-xs font-medium text-[#512D3B]">
                Order Status
              </label>
              <select
                id="detail-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2.5 text-xs"
              >
                {ADMIN_ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="detail-pay" className="flex items-center gap-1.5 text-xs font-medium text-[#512D3B]">
                <span>Payment Status</span>
                {order.paymentStatus === 'Verified' && (
                  <Lock className="h-3.5 w-3.5 text-emerald-600" />
                )}
              </label>
              <select
                id="detail-pay"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2.5 text-xs"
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
          </div>

          <div>
            <label htmlFor="detail-note" className="block text-xs font-medium text-[#512D3B]">
              Public Tracking Note (Visible to Customer on /track-order)
            </label>
            <textarea
              id="detail-note"
              rows={3}
              maxLength={300}
              value={trackingNote}
              onChange={(e) => setTrackingNote(e.target.value)}
              placeholder="e.g., Bouquet handcrafted and packed; courier AWB #..."
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-xs"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#a6144d] disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              <span>{saving ? 'Updating…' : 'Save & Sync Customer Tracking'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Ordered Items & Personalization Instructions */}
      <section className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#C2185B] uppercase">
          <Package className="h-4 w-4" />
          <span>Ordered Products & Personalization ({order.items.length})</span>
        </div>

        <ul className="mt-4 divide-y divide-[#FCE4EC]">
          {order.items.map((item, idx) => (
            <li
              key={item.lineItemId || `${item.productId}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-4 py-4"
            >
              <div className="flex items-center gap-3.5">
                <img
                  src={item.image}
                  alt={item.name}
                  className="h-16 w-14 rounded-xl border border-[#D88CA0]/25 object-cover"
                />
                <div>
                  <p className="text-sm font-semibold text-[#512D3B]">{item.name}</p>
                  <p className="text-xs text-[#512D3B]/65 tabular-nums">
                    ID: {item.productId} · Qty: {item.quantity} × {formatINR(item.price)}
                  </p>
                  {item.customNote && (
                    <p className="mt-1 rounded-lg bg-[#FFF4F8] px-2.5 py-1 text-xs text-[#C2185B]">
                      Personalization: {item.customNote}
                    </p>
                  )}
                </div>
              </div>
              <p className="text-sm font-semibold text-[#512D3B] tabular-nums">
                {formatINR(item.price * item.quantity)}
              </p>
            </li>
          ))}
        </ul>

        <div className="mt-4 border-t border-[#FCE4EC] pt-4 text-right text-xs space-y-1">
          <p className="text-[#512D3B]/75 tabular-nums">
            Subtotal: <strong>{formatINR(order.subtotal)}</strong>
          </p>
          <p className="text-[#512D3B]/75 tabular-nums">
            Delivery Fee: <strong>{formatINR(order.shippingFee)}</strong>
          </p>
          <p className="text-sm font-semibold text-[#512D3B] tabular-nums">
            Total Charged: {formatINR(order.totalAmount)}
          </p>
        </div>
      </section>
    </div>
  );
}
