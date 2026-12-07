import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FolderPlus,
  ImagePlus,
  IndianRupee,
  Package,
  PackageCheck,
  PlusCircle,
  ShoppingBag,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { db, isFirebaseConfigured } from '../../lib/firebase';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import { CustomBouquetRequest, OrderRecord } from '../../types/store';
import { formatINR } from '../../utils/commerce';
import { computeDashboardMetrics } from '../../utils/adminAuth';

export function AdminDashboardPage() {
  const { allProducts, seedInitialCatalogToFirestore, showToast } = useStore();
  const { adminProfile, can } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [requests, setRequests] = useState<CustomBouquetRequest[]>([]);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    const unsubOrders = onSnapshot(
      collection(db, 'orders'),
      (snap) => setOrders(snap.docs.map((d) => d.data() as OrderRecord)),
      () => {}
    );
    const unsubReq = onSnapshot(
      collection(db, 'customRequests'),
      (snap) => setRequests(snap.docs.map((d) => d.data() as CustomBouquetRequest)),
      () => {}
    );
    return () => {
      unsubOrders();
      unsubReq();
    };
  }, []);

  const metrics = useMemo(
    () => computeDashboardMetrics(allProducts, orders, requests),
    [allProducts, orders, requests]
  );

  const lowStockProducts = useMemo(
    () =>
      allProducts.filter(
        (p) =>
          !p.archived &&
          p.inStock &&
          typeof p.stockQuantity === 'number' &&
          p.stockQuantity <= 3
      ),
    [allProducts]
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const count = await seedInitialCatalogToFirestore();
      showToast(`Synced ${count} permanent studio products & settings to Cloud Firestore.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to sync catalog.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Studio Greeting & Quick Actions Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">
            Studio Overview
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B] sm:text-4xl">
            Welcome back, {adminProfile?.displayName || 'Anushka'}.
          </h1>
          <p className="mt-1 text-xs text-[#512D3B]/70">
            All metrics below are computed live from Cloud Firestore records with zero fabricated
            numbers.
          </p>
        </div>

        {can('products:write') && (
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/50 bg-white px-4 py-2 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B] disabled:opacity-60"
          >
            <UploadCloud className="h-4 w-4" />
            <span>{seeding ? 'Syncing…' : 'Sync 22 Base Products to Firestore'}</span>
          </button>
        )}
      </div>

      {/* 5 Working Quick Action Buttons */}
      <section aria-label="Quick Studio Actions" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Link
          to="/admin/products/new"
          className="flex items-center gap-2.5 rounded-2xl bg-[#C2185B] px-4 py-3.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#a6144d]"
        >
          <PlusCircle className="h-4 w-4 shrink-0" />
          <span>Add New Product</span>
        </Link>
        <Link
          to="/admin/orders"
          className="flex items-center gap-2.5 rounded-2xl border border-[#D88CA0]/35 bg-white px-4 py-3.5 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
        >
          <ShoppingBag className="h-4 w-4 shrink-0 text-[#C2185B]" />
          <span>Manage Orders</span>
        </Link>
        <Link
          to="/admin/media"
          className="flex items-center gap-2.5 rounded-2xl border border-[#D88CA0]/35 bg-white px-4 py-3.5 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
        >
          <ImagePlus className="h-4 w-4 shrink-0 text-[#C2185B]" />
          <span>Upload Product Photos</span>
        </Link>
        <Link
          to="/admin/categories"
          className="flex items-center gap-2.5 rounded-2xl border border-[#D88CA0]/35 bg-white px-4 py-3.5 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
        >
          <FolderPlus className="h-4 w-4 shrink-0 text-[#D4AF37]" />
          <span>Create Collection</span>
        </Link>
        <Link
          to="/"
          className="col-span-2 flex items-center gap-2.5 rounded-2xl border border-[#D88CA0]/35 bg-[#FFF4F8] px-4 py-3.5 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B] sm:col-span-1"
        >
          <ExternalLink className="h-4 w-4 shrink-0 text-[#512D3B]" />
          <span>View Store</span>
        </Link>
      </section>

      {/* 8 Real Database-Connected Summary Cards */}
      <section aria-label="Studio KPI Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Total Products</span>
            <Package className="h-4 w-4 text-[#C2185B]" />
          </div>
          <p className="mt-3 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
            {metrics.totalProducts}
          </p>
          <p className="mt-1 text-xs text-[#512D3B]/65">
            {metrics.archivedProducts} archived
          </p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Published Products</span>
            <PackageCheck className="h-4 w-4 text-[#C2185B]" />
          </div>
          <p className="mt-3 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
            {metrics.publishedProducts}
          </p>
          <p className="mt-1 text-xs text-[#512D3B]/65">Visible live on storefront</p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Total Orders</span>
            <ShoppingBag className="h-4 w-4 text-[#C2185B]" />
          </div>
          <p className="mt-3 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
            {metrics.totalOrders}
          </p>
          <p className="mt-1 text-xs text-[#512D3B]/65">Recorded in Firestore</p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Pending Orders</span>
            <Clock className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <p className="mt-3 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
            {metrics.pendingOrders}
          </p>
          <p className="mt-1 text-xs text-[#512D3B]/65">Awaiting crafting or dispatch</p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Completed Orders</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-3 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
            {metrics.completedOrders}
          </p>
          <p className="mt-1 text-xs text-[#512D3B]/65">Delivered to recipients</p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Custom Requests</span>
            <Sparkles className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <p className="mt-3 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
            {metrics.customRequestsCount}
          </p>
          <p className="mt-1 text-xs text-[#512D3B]/65">Bespoke bouquet inquiries</p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Verified Revenue</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-3 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
            {formatINR(metrics.verifiedRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#512D3B]/65">Verified non-cancelled orders only</p>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#512D3B]/65">
            <span>Pending Payments</span>
            <CreditCard className="h-4 w-4 text-[#C2185B]" />
          </div>
          <p className="mt-3 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
            {metrics.pendingPaymentsCount}
          </p>
          <p className="mt-1 text-xs text-[#512D3B]/65 tabular-nums">
            Value: {formatINR(metrics.pendingPaymentsAmount)}
          </p>
        </div>
      </section>

      {/* Recent Orders Table & Product Availability Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-medium text-[#512D3B]">Recent Orders</h2>
            <Link to="/admin/orders" className="text-xs font-medium text-[#C2185B] hover:underline">
              View all orders
            </Link>
          </div>

          {orders.length === 0 ? (
            <div className="mt-6 rounded-xl bg-[#FFF9FB] p-6 text-center text-xs text-[#512D3B]/70">
              No customer orders have been placed yet. Orders submitted through checkout appear here
              in real time.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#FCE4EC] text-[#512D3B]/65">
                    <th className="py-2.5 pr-3 font-medium">Order ID</th>
                    <th className="py-2.5 pr-3 font-medium">Customer</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="py-2.5 pr-3 font-medium">Payment</th>
                    <th className="py-2.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FCE4EC]">
                  {orders.slice(0, 6).map((order) => (
                    <tr key={order.orderNumber} className="hover:bg-[#FFF9FB]">
                      <td className="py-3 pr-3 font-medium tabular-nums">
                        <Link
                          to={`/admin/orders/${encodeURIComponent(order.orderNumber)}`}
                          className="text-[#C2185B] hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="py-3 pr-3 text-[#512D3B]">
                        {order.customerName}
                        <span className="block text-[11px] text-[#512D3B]/60">{order.city}</span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="rounded-full bg-[#FCE4EC] px-2.5 py-0.5 text-[11px] font-medium text-[#512D3B]">
                          {order.status}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-[#512D3B]/75">{order.paymentStatus}</td>
                      <td className="py-3 text-right font-semibold text-[#512D3B] tabular-nums">
                        {formatINR(order.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-medium text-[#512D3B]">
              Product Availability Summary
            </h2>
            <Link to="/admin/products" className="text-xs font-medium text-[#C2185B] hover:underline">
              Manage catalog
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#FFF9FB] p-3.5 text-center">
              <p className="font-editorial text-2xl font-semibold text-[#512D3B] tabular-nums">
                {metrics.inStockProducts}
              </p>
              <p className="mt-0.5 text-[11px] text-[#512D3B]/65">In Stock</p>
            </div>
            <div className="rounded-xl bg-[#FFF9FB] p-3.5 text-center">
              <p className="font-editorial text-2xl font-semibold text-[#C2185B] tabular-nums">
                {metrics.outOfStockProducts}
              </p>
              <p className="mt-0.5 text-[11px] text-[#512D3B]/65">Out of Stock</p>
            </div>
            <div className="rounded-xl bg-[#FFF9FB] p-3.5 text-center">
              <p className="font-editorial text-2xl font-semibold text-[#512D3B] tabular-nums">
                {metrics.archivedProducts}
              </p>
              <p className="mt-0.5 text-[11px] text-[#512D3B]/65">Archived</p>
            </div>
          </div>

          <div className="mt-5 border-t border-[#FCE4EC] pt-4">
            <p className="text-xs font-semibold text-[#512D3B]">
              Low Stock Watch (≤ 3 units remaining)
            </p>
            {lowStockProducts.length === 0 ? (
              <p className="mt-2 text-xs text-[#512D3B]/65">
                All active studio creations currently have healthy stock availability.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {lowStockProducts.slice(0, 5).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between rounded-xl bg-[#FFF9FB] px-3 py-2 text-xs"
                  >
                    <Link
                      to={`/admin/products/${encodeURIComponent(item.id)}/edit`}
                      className="truncate font-medium text-[#512D3B] hover:text-[#C2185B]"
                    >
                      {item.id} · {item.name}
                    </Link>
                    <span className="ml-2 shrink-0 font-semibold text-[#C2185B] tabular-nums">
                      {item.stockQuantity} left
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
