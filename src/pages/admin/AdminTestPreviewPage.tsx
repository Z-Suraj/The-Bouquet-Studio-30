import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  Lock,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types/store';
import { formatINR } from '../../utils/commerce';

export function AdminTestPreviewPage() {
  const navigate = useNavigate();
  const { getAdminHeaders } = useAuth();
  const { addToCart, clearCart, showToast } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTestProduct = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/test-product', {
        credentials: 'include',
        cache: 'no-store',
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: Product;
        error?: string;
      };
      if (!res.ok || !body.product) {
        throw new Error(body.error || 'Unable to load private test product.');
      }
      setProduct(body.product);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load private test product.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTestProduct();
  }, [loadTestProduct]);

  const handleStartTestCheckout = () => {
    if (!product || product.archived) return;
    clearCart();
    addToCart(product, 1);
    navigate('/checkout');
  };

  const handleToggleArchive = async () => {
    if (!product) return;
    setArchiving(true);
    setError(null);
    try {
      const headers = await getAdminHeaders();
      const nextArchived = !product.archived;
      const res = await fetch('/api/admin/test-product/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        credentials: 'include',
        body: JSON.stringify({ archived: nextArchived }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: Product;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.product) {
        throw new Error(body.error || 'Unable to update archive status.');
      }
      setProduct(body.product);
      showToast(
        nextArchived
          ? `${body.product.id} archived safely after verification.`
          : `${body.product.id} restored for private checkout testing.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update archive status.');
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/admin/products"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C2185B] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Studio Products</span>
          </Link>
          <h1 className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B]">
            Protected Test Product Preview
          </h1>
          <p className="mt-1 text-xs text-[#512D3B]/70">
            Private administrator-only sandbox for verifying server checkout totals, non-payable QR
            rendering, and order lifecycle without affecting live storefront pricing or delivery fees.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-xs text-rose-900">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border border-[#D88CA0]/35 bg-white p-8 text-center text-xs text-[#512D3B]/70">
          Loading private test product...
        </div>
      ) : product ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-[#D88CA0]/35 bg-white p-6 shadow-sm lg:col-span-5">
            <div className="relative overflow-hidden rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB]">
              <img
                src={product.image}
                alt={product.name}
                className="aspect-[4/5] w-full object-cover"
              />
              <div className="absolute top-3 left-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#512D3B] px-3 py-1 text-[11px] font-medium text-white shadow-sm">
                  <Lock className="h-3 w-3" />
                  <span>Private Testing Only</span>
                </span>
                {product.archived ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-medium text-amber-900">
                    Archived
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-medium text-emerald-900">
                    Active for Testing
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-5 rounded-3xl border border-[#D88CA0]/35 bg-white p-6 shadow-sm lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#FCE4EC] pb-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#C2185B] uppercase">
                  Product ID: {product.id}
                </p>
                <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#512D3B]">
                  {product.name}
                </h2>
                <p className="mt-1 text-xs text-[#512D3B]/70">{product.shortDescription}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] p-3.5">
                <p className="text-[10px] font-medium text-[#512D3B]/65 uppercase">Product Price</p>
                <p className="mt-1 font-editorial text-xl font-semibold text-[#512D3B] tabular-nums">
                  {formatINR(product.price)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] p-3.5">
                <p className="text-[10px] font-medium text-[#512D3B]/65 uppercase">
                  Delivery Charge
                </p>
                <p className="mt-1 font-editorial text-xl font-semibold text-emerald-700 tabular-nums">
                  {formatINR(0)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] p-3.5">
                <p className="text-[10px] font-medium text-[#512D3B]/65 uppercase">
                  Additional Charges
                </p>
                <p className="mt-1 font-editorial text-xl font-semibold text-[#512D3B] tabular-nums">
                  {formatINR(0)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D88CA0]/40 bg-[#FCE4EC]/50 p-3.5">
                <p className="text-[10px] font-medium text-[#C2185B] uppercase">Final Checkout</p>
                <p className="mt-1 font-editorial text-xl font-semibold text-[#C2185B] tabular-nums">
                  {formatINR(product.price)}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-[#D88CA0]/30 bg-[#FFF9FB] p-4 text-xs text-[#512D3B]/85">
              <p className="flex items-center gap-2 font-semibold text-[#512D3B]">
                <ShieldCheck className="h-4 w-4 text-[#C2185B]" />
                <span>Private Test Safeguards Active</span>
              </p>
              <ul className="space-y-1.5 pl-6 text-[11px] leading-relaxed">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Hidden from public storefront, collections, and unauthenticated checkout</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Actual UPI collection disabled — generates non-payable test QR only</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Real WhatsApp notifications disabled for test orders</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Delivery charges for all other storefront products remain unchanged</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={Boolean(product.archived)}
                onClick={handleStartTestCheckout}
                className="inline-flex items-center gap-2 rounded-full bg-[#C2185B] px-5 py-2.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#a6144d] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>
                  {product.archived
                    ? 'Restore Product to Test Checkout'
                    : 'Run Private Test Checkout (₹1)'}
                </span>
              </button>

              <button
                type="button"
                disabled={archiving}
                onClick={() => void handleToggleArchive()}
                className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/60 bg-white px-5 py-2.5 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B] disabled:opacity-50"
              >
                {product.archived ? (
                  <>
                    <ArchiveRestore className="h-4 w-4" />
                    <span>{archiving ? 'Restoring...' : 'Restore Test Product'}</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" />
                    <span>{archiving ? 'Archiving...' : 'Archive Test Product'}</span>
                  </>
                )}
              </button>

              <span className="inline-flex items-center gap-1 text-[11px] text-[#512D3B]/60">
                <FlaskConical className="h-3.5 w-3.5" />
                <span>Saved in studio-db.json</span>
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
