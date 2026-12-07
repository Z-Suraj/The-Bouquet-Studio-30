import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { CheckCircle2, MapPin, PackageCheck, Truck } from 'lucide-react';
import { db, handleFirestoreError, isFirebaseConfigured, OperationType } from '../../lib/firebase';
import { OrderRecord, OrderStatus } from '../../types/store';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/commerce';

export function AdminDeliveryPage() {
  const { settings, showToast } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    return onSnapshot(
      collection(db, 'orders'),
      (snap) => setOrders(snap.docs.map((d) => d.data() as OrderRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );
  }, []);

  const summary = useMemo(() => {
    const ready = orders.filter(
      (o) => o.status === 'Ready for Dispatch' || o.status === 'Quality Check'
    ).length;
    const inTransit = orders.filter(
      (o) => o.status === 'Shipped' || o.status === 'Dispatched'
    ).length;
    const delivered = orders.filter((o) => o.status === 'Delivered').length;
    return { ready, inTransit, delivered };
  }, [orders]);

  const activeDeliveries = useMemo(
    () => orders.filter((o) => o.status !== 'Cancelled'),
    [orders]
  );

  const advanceDelivery = async (order: OrderRecord, nextStatus: OrderStatus) => {
    if (!db) return;
    setSavingId(order.orderNumber);
    try {
      const note = notes[order.orderNumber] ?? order.trackingNote ?? '';
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.orderNumber), {
        status: nextStatus,
        trackingNote: note.trim(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'orderTracking', order.orderNumber), {
        status: nextStatus,
        trackingNote: note.trim(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`${order.orderNumber} moved to "${nextStatus}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.orderNumber}`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">Logistics</p>
          <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
            Delivery & Dispatch
          </h1>
          <p className="mt-1 text-xs text-[#512D3B]/65">
            Track studio packing, courier dispatch notes, and pan-India delivery progress.
          </p>
        </div>

        <Link
          to="/admin/settings"
          className="rounded-full border border-[#D88CA0]/45 bg-white px-4 py-2 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
        >
          Delivery Fee: {formatINR(settings.shippingFee)} · Free over{' '}
          {formatINR(settings.freeShippingThreshold)}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Ready for Dispatch</span>
            <PackageCheck className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
            {summary.ready}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Shipped / In Transit</span>
            <Truck className="h-4 w-4 text-[#C2185B]" />
          </div>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
            {summary.inTransit}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Delivered</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
            {summary.delivered}
          </p>
        </div>
      </div>

      {activeDeliveries.length === 0 ? (
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-10 text-center text-sm text-[#512D3B]/70">
          No active shipments yet. Confirmed customer orders will populate the dispatch queue here.
        </div>
      ) : (
        <div className="space-y-4">
          {activeDeliveries.map((order) => (
            <div
              key={order.orderNumber}
              className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link
                    to={`/admin/orders/${encodeURIComponent(order.orderNumber)}`}
                    className="font-display text-base font-semibold text-[#C2185B] hover:underline tabular-nums"
                  >
                    {order.orderNumber}
                  </Link>
                  <p className="text-xs font-medium text-[#512D3B]">
                    {order.customerName} · {order.customerPhone}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#512D3B]/70">
                    <MapPin className="h-3.5 w-3.5 text-[#D88CA0]" />
                    <span>
                      {order.shippingAddress}, {order.city}, {order.state} — {order.pincode}
                    </span>
                  </p>
                </div>
                <span className="rounded-full bg-[#FCE4EC] px-3 py-1 text-xs font-medium text-[#C2185B]">
                  {order.status}
                </span>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={notes[order.orderNumber] ?? order.trackingNote ?? ''}
                  onChange={(e) =>
                    setNotes((prev) => ({ ...prev, [order.orderNumber]: e.target.value }))
                  }
                  placeholder="Enter courier partner & AWB / dispatch note…"
                  className="flex-1 rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={savingId === order.orderNumber}
                    onClick={() => void advanceDelivery(order, 'Ready for Dispatch')}
                    className="rounded-full border border-[#D88CA0]/50 px-3.5 py-1.5 text-[11px] font-medium text-[#512D3B] hover:border-[#C2185B]"
                  >
                    Ready
                  </button>
                  <button
                    type="button"
                    disabled={savingId === order.orderNumber}
                    onClick={() => void advanceDelivery(order, 'Shipped')}
                    className="rounded-full bg-[#512D3B] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#3d212c]"
                  >
                    Mark Shipped
                  </button>
                  <button
                    type="button"
                    disabled={savingId === order.orderNumber}
                    onClick={() => void advanceDelivery(order, 'Delivered')}
                    className="rounded-full bg-[#C2185B] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#a6144d]"
                  >
                    Mark Delivered
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
