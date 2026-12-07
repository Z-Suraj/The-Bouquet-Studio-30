import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, isFirebaseConfigured, OperationType } from '../../lib/firebase';
import { useStore } from '../../context/StoreContext';
import { useAuth } from '../../context/AuthContext';
import {
  AdminUserRecord,
  AdminUserRole,
  AuditLogRecord,
  CategoryRecord,
  CustomBouquetRequest,
  OrderRecord,
  OwnerProfileRecord,
  PaymentLedgerRecord,
  PaymentStatus,
  SettlementStatus,
} from '../../types/store';
import { formatINR } from '../../utils/commerce';
import {
  canTransitionPaymentStatus,
  ROLE_LABELS,
  sanitizeCmsPlainText,
} from '../../utils/adminAuth';
import { recordAdminAuditLog } from '../../utils/auditLog';

/* ============================================================================
 * 1. COLLECTION MANAGEMENT (/admin/categories & /admin/collections)
 * ========================================================================== */
export function AdminCategoriesPage() {
  const { categories, allProducts, saveCategoryAdmin, showToast } = useStore();
  const { getAdminHeaders } = useAuth();

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCover, setNewCover] = useState('');
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)),
    [categories]
  );

  const uploadCoverImage = async (
    file: File,
    onUrl: (url: string) => void
  ) => {
    setUploadingCover(true);
    try {
      const headers = await getAdminHeaders();
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: fd,
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) throw new Error(body.error || 'Upload failed.');
      onUrl(body.url);
      showToast('Collection cover image uploaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload cover image.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleToggle = async (cat: CategoryRecord) => {
    await saveCategoryAdmin({ ...cat, active: !cat.active });
    showToast(`Collection "${cat.name}" ${!cat.active ? 'published' : 'unpublished'}.`);
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedCategories.length) return;
    const current = sortedCategories[index];
    const swap = sortedCategories[targetIdx];
    await saveCategoryAdmin({ ...current, sortOrder: targetIdx + 1 });
    await saveCategoryAdmin({ ...swap, sortOrder: index + 1 });
    showToast('Collection display order updated.');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) return;
    const id = newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    await saveCategoryAdmin({
      id,
      name: newName.trim(),
      description: newDesc.trim() || 'Curated studio collection.',
      featuredImage: newCover || categories[0]?.featuredImage || '',
      active: true,
      sortOrder: sortedCategories.length + 1,
      productIds: [],
    });
    setNewName('');
    setNewDesc('');
    setNewCover('');
    showToast(`Created collection "${newName.trim()}".`);
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    await saveCategoryAdmin(editing);
    showToast(`Saved updates for collection "${editing.name}".`);
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">Taxonomy</p>
        <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
          Collections Management ({sortedCategories.length})
        </h1>
        <p className="mt-1 text-xs text-[#512D3B]/65">
          Create collections, edit descriptions and cover images, assign products, reorder display
          sequence, and publish live.
        </p>
      </div>

      {/* Collection Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {sortedCategories.map((cat, idx) => (
          <div
            key={cat.id}
            className="flex items-start justify-between gap-4 rounded-2xl border border-[#D88CA0]/25 bg-white p-5"
          >
            <div className="flex min-w-0 items-start gap-3.5">
              {cat.featuredImage && (
                <img
                  src={cat.featuredImage}
                  alt={cat.name}
                  className="h-16 w-14 shrink-0 rounded-xl border border-[#D88CA0]/25 object-cover"
                />
              )}
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-wider text-[#C2185B] uppercase">
                  Order #{idx + 1}
                </p>
                <h2 className="truncate font-display text-lg font-medium text-[#512D3B]">
                  {cat.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#512D3B]/70">{cat.description}</p>
                <p className="mt-1.5 text-[11px] text-[#512D3B]/60">
                  {cat.productIds && cat.productIds.length > 0
                    ? `${cat.productIds.length} assigned product(s)`
                    : `${allProducts.filter((p) => p.category === cat.name).length} category product(s)`}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2">
              <button
                type="button"
                onClick={() => void handleToggle(cat)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                  cat.active ? 'bg-[#FCE4EC] text-[#C2185B]' : 'bg-neutral-100 text-neutral-500'
                }`}
              >
                {cat.active ? 'Published' : 'Hidden'}
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void handleMove(idx, -1)}
                  aria-label={`Move ${cat.name} up`}
                  className="rounded-lg border border-[#D88CA0]/35 p-1 text-[#512D3B]/70 hover:border-[#C2185B] disabled:opacity-35"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === sortedCategories.length - 1}
                  onClick={() => void handleMove(idx, 1)}
                  aria-label={`Move ${cat.name} down`}
                  className="rounded-lg border border-[#D88CA0]/35 p-1 text-[#512D3B]/70 hover:border-[#C2185B] disabled:opacity-35"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditing({ ...cat, productIds: cat.productIds || [] })}
                  aria-label={`Edit ${cat.name}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D88CA0]/45 px-2.5 py-1 text-[11px] font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
                >
                  <Edit3 className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create Collection Form */}
      <form
        onSubmit={handleCreate}
        className="max-w-2xl space-y-4 rounded-2xl border border-[#D88CA0]/25 bg-white p-6"
      >
        <h2 className="font-display text-base font-medium text-[#512D3B]">Create New Collection</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Collection name (e.g., Festive Hampers)"
            className="rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-xs"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short editorial description"
            className="rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D88CA0]/50 bg-[#FFF9FB] px-4 py-2 text-xs font-medium text-[#512D3B] hover:border-[#C2185B]">
            <Upload className="h-3.5 w-3.5 text-[#C2185B]" />
            <span>{uploadingCover ? 'Uploading…' : 'Upload Cover Image'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadCoverImage(file, setNewCover);
              }}
              className="sr-only"
            />
          </label>
          {newCover && (
            <img
              src={newCover}
              alt="New cover preview"
              className="h-10 w-10 rounded-lg border border-[#D88CA0]/35 object-cover"
            />
          )}
          <button
            type="submit"
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d]"
          >
            <Plus className="h-4 w-4" />
            <span>Create Collection</span>
          </button>
        </div>
      </form>

      {/* Edit Collection & Assign Products Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Edit collection ${editing.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#512D3B]/45 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#D88CA0]/35 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#FCE4EC] pb-3">
              <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
                Edit Collection
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="p-1.5 text-[#512D3B]/65"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#512D3B]">Collection Name</label>
                <input
                  type="text"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#512D3B]">Description</label>
                <textarea
                  rows={2}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
                />
              </div>
              <div className="flex items-center gap-3">
                {editing.featuredImage && (
                  <img
                    src={editing.featuredImage}
                    alt={editing.name}
                    className="h-14 w-12 rounded-lg object-cover"
                  />
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D88CA0]/50 px-4 py-2 text-xs font-medium text-[#512D3B]">
                  <Upload className="h-3.5 w-3.5 text-[#C2185B]" />
                  <span>{uploadingCover ? 'Uploading…' : 'Replace Cover Image'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void uploadCoverImage(file, (url) =>
                          setEditing((prev) => (prev ? { ...prev, featuredImage: url } : prev))
                        );
                      }
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              <div>
                <p className="text-xs font-medium text-[#512D3B]">
                  Assign Products ({(editing.productIds || []).length} selected)
                </p>
                <div className="mt-2 grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] p-3 sm:grid-cols-2">
                  {allProducts
                    .filter((p) => !p.archived)
                    .map((p) => {
                      const checked = (editing.productIds || []).includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-white"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setEditing((prev) => {
                                if (!prev) return prev;
                                const list = prev.productIds || [];
                                return {
                                  ...prev,
                                  productIds: list.includes(p.id)
                                    ? list.filter((id) => id !== p.id)
                                    : [...list, p.id],
                                };
                              })
                            }
                            className="accent-[#C2185B]"
                          />
                          <span className="truncate">
                            {p.id} · {p.name}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#FCE4EC] pt-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-full border border-[#D88CA0]/45 px-4 py-2 text-xs font-medium text-[#512D3B]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save Collection</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. CUSTOMERS DIRECTORY (/admin/customers)
 * ========================================================================== */
export function AdminCustomersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [requests, setRequests] = useState<CustomBouquetRequest[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    const u1 = onSnapshot(collection(db, 'orders'), (s) =>
      setOrders(s.docs.map((d) => d.data() as OrderRecord))
    );
    const u2 = onSnapshot(collection(db, 'customRequests'), (s) =>
      setRequests(s.docs.map((d) => d.data() as CustomBouquetRequest))
    );
    return () => {
      u1();
      u2();
    };
  }, []);

  const customers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; phone: string; email: string; city: string; orderCount: number; totalSpent: number }
    >();
    orders.forEach((o) => {
      const key = o.customerEmail.toLowerCase();
      const prev = map.get(key) || {
        name: o.customerName,
        phone: o.customerPhone,
        email: o.customerEmail,
        city: o.city,
        orderCount: 0,
        totalSpent: 0,
      };
      prev.orderCount += 1;
      prev.totalSpent += o.totalAmount || 0;
      map.set(key, prev);
    });
    requests.forEach((r) => {
      const key = (r.customerEmail || r.customerPhone).toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: r.customerName,
          phone: r.customerPhone,
          email: r.customerEmail || '—',
          city: 'Custom Inquiry',
          orderCount: 0,
          totalSpent: 0,
        });
      }
    });
    const q = search.trim().toLowerCase();
    return Array.from(map.values()).filter(
      (c) => !q || `${c.name} ${c.email} ${c.phone} ${c.city}`.toLowerCase().includes(q)
    );
  }, [orders, requests, search]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">Client Directory</p>
        <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
          Customers ({customers.length})
        </h1>
        <p className="mt-1 text-xs text-[#512D3B]/65">
          Private customer records derived strictly from real orders and custom inquiries.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D88CA0]" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer by name, email, phone, or city…"
          className="w-full rounded-full border border-[#D88CA0]/40 bg-white py-2 pl-10 pr-4 text-xs"
        />
      </div>

      {customers.length === 0 ? (
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-10 text-center text-sm text-[#512D3B]/70">
          Customer records will appear automatically as real orders and custom inquiries are submitted.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#D88CA0]/25 bg-white">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#FCE4EC] bg-[#FFF9FB] text-[11px] font-semibold text-[#512D3B]/70 uppercase">
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Order Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FCE4EC]">
              {customers.map((c) => (
                <tr key={`${c.email}-${c.phone}`} className="hover:bg-[#FFF9FB]">
                  <td className="px-4 py-3 font-medium text-[#512D3B]">{c.name}</td>
                  <td className="px-4 py-3 tabular-nums">{c.phone}</td>
                  <td className="px-4 py-3">{c.email}</td>
                  <td className="px-4 py-3">{c.city}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.orderCount}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">
                    {formatINR(c.totalSpent)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. PAYMENTS & SETTLEMENTS (/admin/payments)
 * ========================================================================== */
export function AdminPaymentsPage() {
  const { showToast } = useStore();
  const { adminRole, getAdminHeaders } = useAuth();
  const [records, setRecords] = useState<PaymentLedgerRecord[]>([]);
  const [serverOrders, setServerOrders] = useState<OrderRecord[]>([]);
  const [demoOrders, setDemoOrders] = useState<OrderRecord[]>([]);
  const [orderTab, setOrderTab] = useState<'live' | 'demo'>('live');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    orderNumber: '',
    amount: 499,
    method: 'UPI Manual Transfer',
    referenceId: '',
    paymentStatus: 'Pending Verification' as PaymentStatus,
    settlementStatus: 'Unsettled' as SettlementStatus,
    notes: '',
  });

  const loadServerOrders = async () => {
    try {
      const res = await fetch('/api/admin/orders', { credentials: 'include' });
      if (res.ok) {
        const body = (await res.json()) as { orders?: OrderRecord[]; demoOrders?: OrderRecord[] };
        setServerOrders(body.orders || []);
        setDemoOrders(body.demoOrders || []);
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
      collection(db, 'paymentRecords'),
      (snap) => setRecords(snap.docs.map((d) => ({ id: d.id, ...(d.data() as PaymentLedgerRecord) }))),
      () => {}
    );
  }, []);

  const handleVerifyOrderPayment = async (
    orderNumber: string,
    decision: 'verify' | 'reject' | 'needs_info'
  ) => {
    setVerifyingId(orderNumber);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderNumber)}/verify-payment`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          credentials: 'include',
          body: JSON.stringify({ decision }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        throw new Error(body.error || 'Unable to update payment verification.');
      }
      showToast(
        decision === 'verify'
          ? `Payment verified for ${orderNumber}.`
          : decision === 'reject'
          ? `Payment rejected for ${orderNumber}.`
          : `Requested more info for ${orderNumber}.`
      );
      await loadServerOrders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to verify payment.');
    } finally {
      setVerifyingId(null);
    }
  };

  const summary = useMemo(() => {
    const verifiedTotal = records
      .filter((r) => r.paymentStatus === 'Verified')
      .reduce((s, r) => s + (r.amount || 0), 0);
    const pendingTotal = records
      .filter((r) => r.paymentStatus === 'Pending Verification' || r.paymentStatus === 'Awaiting Payment')
      .reduce((s, r) => s + (r.amount || 0), 0);
    return { verifiedTotal, pendingTotal };
  }, [records]);

  const handleLogPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || form.orderNumber.trim().length < 5) return;
    const id = `PAY-${Date.now()}`;
    try {
      await setDoc(doc(db, 'paymentRecords', id), {
        orderNumber: form.orderNumber.trim().toUpperCase(),
        amount: Math.max(1, Math.round(form.amount)),
        method: form.method,
        ...(form.referenceId.trim() ? { referenceId: form.referenceId.trim() } : {}),
        paymentStatus: form.paymentStatus,
        settlementStatus: form.settlementStatus,
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        updatedAt: serverTimestamp(),
      });
      setForm({ ...form, orderNumber: '', referenceId: '', notes: '' });
      showToast('Payment & settlement ledger entry recorded.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `paymentRecords/${id}`);
    }
  };

  const updateRecord = async (
    record: PaymentLedgerRecord,
    updates: Partial<Pick<PaymentLedgerRecord, 'paymentStatus' | 'settlementStatus'>>
  ) => {
    if (!db || !record.id) return;
    if (
      updates.paymentStatus &&
      !canTransitionPaymentStatus(record.paymentStatus, updates.paymentStatus, adminRole)
    ) {
      showToast('Verified payment records are locked and cannot be arbitrarily downgraded.');
      return;
    }
    try {
      await updateDoc(doc(db, 'paymentRecords', record.id), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      showToast('Payment record updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `paymentRecords/${record.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">Finance Ledger</p>
        <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
          Payments & Settlements
        </h1>
        <p className="mt-1 text-xs text-[#512D3B]/65">
          Automated payment gateway (Razorpay / Cashfree) integration is pending. Verified UTR and
          bank transfer entries recorded below are protected against unauthorized downgrades.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <p className="text-xs text-[#512D3B]/65">Verified Ledger Total</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-emerald-700 tabular-nums">
            {formatINR(summary.verifiedTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <p className="text-xs text-[#512D3B]/65">Pending Verification</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#C2185B] tabular-nums">
            {formatINR(summary.pendingTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#FFF9FB] p-5">
          <p className="text-xs font-semibold text-[#512D3B]">Payment Gateway Status</p>
          <p className="mt-1.5 text-xs text-[#512D3B]/75">
            Dynamic UPI QR + Manual UTR Verification active. No simulated gateway verification is enabled.
          </p>
        </div>
      </div>

      {/* Owner UPI Payment Verification Queue */}
      <section className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-medium text-[#512D3B]">
              Customer UPI Payment Verification Queue
            </h2>
            <p className="mt-1 text-xs text-[#512D3B]/65">
              Verify actual receipt of funds in your bank/UPI app before marking an order Verified.
              Demo test orders are isolated from live orders.
            </p>
          </div>
          <div className="inline-flex rounded-full border border-[#D88CA0]/40 bg-[#FFF9FB] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setOrderTab('live')}
              className={`rounded-full px-3.5 py-1.5 font-medium ${
                orderTab === 'live' ? 'bg-[#C2185B] text-white' : 'text-[#512D3B]/75'
              }`}
            >
              Live Orders ({serverOrders.length})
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

        {(orderTab === 'live' ? serverOrders : demoOrders).length === 0 ? (
          <p className="rounded-xl bg-[#FFF9FB] p-4 text-xs text-[#512D3B]/65">
            {orderTab === 'live'
              ? 'No live checkout orders awaiting payment verification yet.'
              : 'No demo test orders recorded yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#FCE4EC] text-[11px] font-semibold text-[#512D3B]/70 uppercase">
                  <th className="py-2.5 pr-3">Order ID</th>
                  <th className="py-2.5 pr-3">Expected</th>
                  <th className="py-2.5 pr-3">Submitted UTR</th>
                  <th className="py-2.5 pr-3">Destination</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Owner Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FCE4EC]">
                {(orderTab === 'live' ? serverOrders : demoOrders).map((ord) => {
                  const busy = verifyingId === ord.orderNumber;
                  return (
                    <tr key={ord.orderNumber}>
                      <td className="py-3 pr-3 font-semibold text-[#C2185B] tabular-nums">
                        {ord.orderNumber}
                        {ord.isDemoOrder && (
                          <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            DEMO
                          </span>
                        )}
                        <span className="block text-[10px] font-normal text-[#512D3B]/60">
                          {ord.customerName}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-semibold tabular-nums">
                        {formatINR(ord.totalAmount)}
                      </td>
                      <td className="py-3 pr-3 font-mono text-[11px]">
                        {ord.paymentReference || 'Not submitted'}
                      </td>
                      <td className="py-3 pr-3 text-[11px] text-[#512D3B]/75">
                        {ord.paymentDestinationSnapshot?.upiId || '—'}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="rounded-full bg-[#FCE4EC] px-2.5 py-0.5 text-[11px] font-medium text-[#512D3B]">
                          {ord.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {ord.paymentStatus !== 'Verified' ? (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleVerifyOrderPayment(ord.orderNumber, 'verify')}
                              className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleVerifyOrderPayment(ord.orderNumber, 'needs_info')
                              }
                              className="rounded-full border border-[#D88CA0]/50 px-3 py-1 text-[11px] font-medium text-[#512D3B]"
                            >
                              Request Info
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleVerifyOrderPayment(ord.orderNumber, 'reject')}
                              className="rounded-full border border-[#C2185B]/40 px-3 py-1 text-[11px] font-medium text-[#C2185B]"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            Verified & Locked
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <form
        onSubmit={handleLogPayment}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-[#D88CA0]/25 bg-white p-5 md:grid-cols-6"
      >
        <input
          type="text"
          required
          placeholder="Order Number (e.g. TBS-...)"
          value={form.orderNumber}
          onChange={(e) => setForm({ ...form, orderNumber: e.target.value })}
          className="rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs md:col-span-2"
        />
        <input
          type="number"
          min={1}
          required
          value={form.amount}
          onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
          className="rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs tabular-nums"
        />
        <input
          type="text"
          placeholder="UTR / Reference ID"
          value={form.referenceId}
          onChange={(e) => setForm({ ...form, referenceId: e.target.value })}
          className="rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs"
        />
        <select
          value={form.paymentStatus}
          onChange={(e) => setForm({ ...form, paymentStatus: e.target.value as PaymentStatus })}
          className="rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs"
        >
          <option value="Pending Verification">Pending Verification</option>
          <option value="Awaiting Payment">Awaiting Payment</option>
          <option value="Verified">Verified</option>
        </select>
        <button
          type="submit"
          className="rounded-full bg-[#C2185B] px-4 py-2 text-xs font-medium text-white hover:bg-[#a6144d]"
        >
          Record Entry
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-[#D88CA0]/25 bg-white">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#FCE4EC] bg-[#FFF9FB] text-[11px] font-semibold text-[#512D3B]/70 uppercase">
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Payment Status</th>
              <th className="px-4 py-3">Settlement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#FCE4EC]">
            {records.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#512D3B]/65">
                  No payment or settlement entries recorded yet.
                </td>
              </tr>
            ) : (
              records.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium tabular-nums">{r.orderNumber}</td>
                  <td className="px-4 py-3">{r.method}</td>
                  <td className="px-4 py-3 tabular-nums">{r.referenceId || '—'}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">
                    {formatINR(r.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {r.paymentStatus === 'Verified' && (
                        <Lock className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                      <select
                        value={r.paymentStatus}
                        onChange={(e) =>
                          void updateRecord(r, { paymentStatus: e.target.value as PaymentStatus })
                        }
                        className="rounded-lg border border-[#D88CA0]/35 bg-[#FFF9FB] px-2 py-1 text-xs"
                      >
                        {(['Pending Verification', 'Awaiting Payment', 'Verified', 'Refunded'] as PaymentStatus[]).map(
                          (ps) => (
                            <option
                              key={ps}
                              value={ps}
                              disabled={!canTransitionPaymentStatus(r.paymentStatus, ps, adminRole)}
                            >
                              {ps}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={r.settlementStatus}
                      onChange={(e) =>
                        void updateRecord(r, {
                          settlementStatus: e.target.value as SettlementStatus,
                        })
                      }
                      className="rounded-lg border border-[#D88CA0]/35 bg-[#FFF9FB] px-2.5 py-1 text-xs"
                    >
                      <option value="Unsettled">Unsettled</option>
                      <option value="Pending Payout">Pending Payout</option>
                      <option value="Settled">Settled</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. ANALYTICS (/admin/analytics)
 * ========================================================================== */
export function AdminAnalyticsPage() {
  const { allProducts } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;
    return onSnapshot(collection(db, 'orders'), (s) =>
      setOrders(s.docs.map((d) => d.data() as OrderRecord))
    );
  }, []);

  const categoryDistribution = useMemo(() => {
    const counts: Record<string, { category: string; designs: number; avgPrice: number; sum: number }> = {};
    allProducts.forEach((p) => {
      if (!counts[p.category]) {
        counts[p.category] = { category: p.category, designs: 0, avgPrice: 0, sum: 0 };
      }
      counts[p.category].designs += 1;
      counts[p.category].sum += p.price;
    });
    return Object.values(counts).map((c) => ({
      category: c.category,
      designs: c.designs,
      avgPrice: Math.round(c.sum / Math.max(1, c.designs)),
    }));
  }, [allProducts]);

  const bestSellers = useMemo(() => {
    const map = new Map<string, { id: string; name: string; units: number; revenue: number }>();
    orders
      .filter((o) => o.status !== 'Cancelled')
      .forEach((o) => {
        o.items.forEach((item) => {
          const prev = map.get(item.productId) || {
            id: item.productId,
            name: item.name,
            units: 0,
            revenue: 0,
          };
          prev.units += item.quantity;
          prev.revenue += item.price * item.quantity;
          map.set(item.productId, prev);
        });
      });
    return Array.from(map.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 8);
  }, [orders]);

  const verifiedRevenue = orders
    .filter((o) => o.paymentStatus === 'Verified' && o.status !== 'Cancelled')
    .reduce((s, o) => s + (o.totalAmount || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">Insights</p>
        <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
          Studio Analytics
        </h1>
        <p className="mt-1 text-xs text-[#512D3B]/65">
          Computed strictly from live Firestore catalog and actual customer orders (zero fabricated
          numbers).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <p className="text-xs text-[#512D3B]/65">Verified Revenue</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
            {formatINR(verifiedRevenue)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <p className="text-xs text-[#512D3B]/65">Total Recorded Orders</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
            {orders.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-5">
          <p className="text-xs text-[#512D3B]/65">Delivered Orders</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-emerald-700 tabular-nums">
            {orders.filter((o) => o.status === 'Delivered').length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6">
          <h2 className="font-display text-base font-medium text-[#512D3B]">
            Designs by Collection Category
          </h2>
          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#FCE4EC" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#512D3B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#512D3B' }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="designs" fill="#C2185B" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6">
          <h2 className="font-display text-base font-medium text-[#512D3B]">
            Average INR Price by Category
          </h2>
          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#FCE4EC" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#512D3B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#512D3B' }} />
                <Tooltip />
                <Bar dataKey="avgPrice" fill="#D88CA0" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Best-Selling Products from Real Orders */}
      <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-6">
        <h2 className="font-display text-base font-medium text-[#512D3B]">
          Best-Selling Studio Creations
        </h2>
        {bestSellers.length === 0 ? (
          <p className="mt-3 text-xs text-[#512D3B]/65">
            No completed product sales yet. Best-selling bouquets will rank here automatically as
            real customer orders arrive.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[#FCE4EC] text-xs">
            {bestSellers.map((item) => (
              <li key={item.id} className="flex items-center justify-between py-2.5">
                <span className="font-medium text-[#512D3B]">
                  {item.id} · {item.name}
                </span>
                <span className="tabular-nums text-[#512D3B]/80">
                  {item.units} unit(s) · <strong>{formatINR(item.revenue)}</strong>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. SETTINGS, OWNER PROFILE, RBAC TEAM ROLES & AUDIT LOGS (/admin/settings)
 * ========================================================================== */
export function AdminSettingsPage() {
  const { settings, saveStoreSettingsAdmin, showToast } = useStore();
  const {
    adminProfile,
    adminRole,
    can,
    changeOwnerPassword,
    revokeAllSessions,
    sessionExpiresAt,
    activeSessionCount,
    logout,
    getAdminHeaders,
  } = useAuth();

  const [storeForm, setStoreForm] = useState(settings);
  const [savedBaseline, setSavedBaseline] = useState(settings);
  const [editingPayment, setEditingPayment] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [qrPreview, setQrPreview] = useState<{ mode: string; uri: string; qrDataUrl: string } | null>(
    null
  );
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [savingStore, setSavingStore] = useState(false);

  // Secure Password Change state (never stores or displays existing password)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [revokingSessions, setRevokingSessions] = useState(false);

  // Private Owner Profile state
  const [ownerProfile, setOwnerProfile] = useState<OwnerProfileRecord>({
    uid: adminProfile?.uid || '',
    name: 'Anushka',
    nickname: 'Gulu',
    roleLabel: 'Owner & Creative Heart',
    businessName: 'The Bouquet Studio 30',
    email: adminProfile?.email || '',
    bio: 'Founder & Creative Heart behind The Bouquet Studio 30.',
    studioLocation: 'India',
    portraitUrl: '/assets/aistudio/founder-anushka.webp',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Owner-only Admin Team Registry (/admins)
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [newAdmin, setNewAdmin] = useState({
    uid: '',
    email: '',
    displayName: '',
    role: 'product_manager' as AdminUserRole,
  });
  const [savingRole, setSavingRole] = useState(false);

  // Immutable Security Audit Logs (/auditLogs)
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  useEffect(() => {
    if (!editingPayment) {
      setStoreForm((prev) => ({
        ...settings,
        merchantUpiId: prev.merchantUpiId || settings.merchantUpiId || '',
        paymentReceiverName:
          prev.paymentReceiverName || settings.paymentReceiverName || 'Anushka (The Bouquet Studio 30)',
        paymentMode: savedBaseline.paymentMode || settings.paymentMode || 'DEMO',
      }));
    }
  }, [settings, editingPayment, savedBaseline.paymentMode]);

  useEffect(() => {
    fetch('/api/admin/settings', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { settings?: typeof settings } | null) => {
        if (data?.settings) {
          setStoreForm(data.settings);
          setSavedBaseline(data.settings);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!db || !isFirebaseConfigured || !adminProfile?.uid) return;

    const unsubs: Array<() => void> = [];

    if (can('profile:manage')) {
      unsubs.push(
        onSnapshot(
          doc(db, 'ownerProfiles', adminProfile.uid),
          (snap) => {
            if (snap.exists()) {
              setOwnerProfile(snap.data() as OwnerProfileRecord);
            }
          },
          () => {}
        )
      );
    }

    if (can('roles:manage')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'admins'),
          (snap) => setAdmins(snap.docs.map((d) => d.data() as AdminUserRecord)),
          () => {}
        )
      );
    }

    if (can('audit:view')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'auditLogs'),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as AuditLogRecord) }))
              .sort((a, b) => (b.id || '').localeCompare(a.id || ''))
              .slice(0, 30);
            setAuditLogs(list);
          },
          () => {}
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [adminProfile?.uid, can]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (!currentPassword) {
      setPasswordFeedback({ ok: false, message: 'Please enter your current studio password.' });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordFeedback({
        ok: false,
        message: 'New password must be at least 8 characters long.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ ok: false, message: 'New passwords do not match.' });
      return;
    }
    setChangingPassword(true);
    const res = await changeOwnerPassword(currentPassword, newPassword);
    setChangingPassword(false);
    setPasswordFeedback(res);
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Studio password updated.');
    }
  };

  const handleRevokeAll = async () => {
    setRevokingSessions(true);
    await revokeAllSessions();
    setRevokingSessions(false);
  };

  const needsReauthForPaymentChange =
    (storeForm.merchantUpiId || '').trim() !== (savedBaseline.merchantUpiId || '').trim() ||
    (storeForm.paymentReceiverName || '').trim() !==
      (savedBaseline.paymentReceiverName || '').trim() ||
    ((storeForm.paymentMode || 'DEMO') === 'LIVE' &&
      (savedBaseline.paymentMode || 'DEMO') !== 'LIVE');

  const [activatingPayment, setActivatingPayment] = useState(false);
  const [activationPassword, setActivationPassword] = useState('');

  const handleTogglePaymentActivation = async (activate: boolean) => {
    if (!activationPassword.trim()) {
      showToast('Enter your studio owner password to authorize payment activation.');
      return;
    }
    setActivatingPayment(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/activate-payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        credentials: 'include',
        body: JSON.stringify({ active: activate, reauthPassword: activationPassword }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        settings?: typeof settings;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.settings) {
        throw new Error(body.error || 'Unable to update payment activation.');
      }
      setStoreForm(body.settings);
      setSavedBaseline(body.settings);
      setActivationPassword('');
      showToast(
        activate
          ? 'Live UPI payments approved and activated for checkout.'
          : 'Live UPI payments paused.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update payment activation.');
    } finally {
      setActivatingPayment(false);
    }
  };

  const handlePreviewQr = async () => {
    setPreviewError(null);
    setLoadingPreview(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/upi-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        credentials: 'include',
        body: JSON.stringify({
          paymentMode: storeForm.paymentMode || 'DEMO',
          merchantUpiId: storeForm.merchantUpiId || '',
          paymentReceiverName: storeForm.paymentReceiverName || 'Anushka (The Bouquet Studio 30)',
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        mode?: string;
        uri?: string;
        qrDataUrl?: string;
        error?: string;
      };
      if (!res.ok || !body.qrDataUrl) {
        throw new Error(body.error || 'Unable to generate QR preview.');
      }
      setQrPreview({ mode: body.mode || 'DEMO', uri: body.uri || '', qrDataUrl: body.qrDataUrl });
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Unable to preview QR.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsReauthForPaymentChange && !reauthPassword.trim()) {
      showToast(
        'Enter your owner password below to authorize payment destination or Live Mode changes.'
      );
      return;
    }
    setSavingStore(true);
    try {
      await saveStoreSettingsAdmin({
        ...storeForm,
        ...(needsReauthForPaymentChange ? { reauthPassword } : {}),
      });
      setSavedBaseline(storeForm);
      setEditingPayment(false);
      setReauthPassword('');
      showToast('Storefront delivery, WhatsApp & UPI payment settings saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingStore(false);
    }
  };

  const handleSaveOwnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !adminProfile?.uid) return;
    setSavingProfile(true);
    try {
      const payload: OwnerProfileRecord = {
        uid: adminProfile.uid,
        name: sanitizeCmsPlainText(ownerProfile.name, 120) || 'Anushka',
        nickname: sanitizeCmsPlainText(ownerProfile.nickname || 'Gulu', 60),
        roleLabel: sanitizeCmsPlainText(ownerProfile.roleLabel, 60) || 'Owner',
        businessName: sanitizeCmsPlainText(ownerProfile.businessName, 120) || 'The Bouquet Studio 30',
        email: sanitizeCmsPlainText(ownerProfile.email || adminProfile.email, 160),
        bio: sanitizeCmsPlainText(ownerProfile.bio || '', 1000),
        studioLocation: sanitizeCmsPlainText(ownerProfile.studioLocation || 'India', 120),
        portraitUrl: ownerProfile.portraitUrl || '/assets/aistudio/founder-anushka.webp',
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'ownerProfiles', adminProfile.uid), payload);
      void recordAdminAuditLog({
        actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
        action: 'PROFILE_UPDATED',
        targetType: 'ownerProfile',
        targetId: adminProfile.uid,
        summary: `Updated private owner profile for ${payload.name}.`,
      });
      showToast('Owner profile saved securely.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ownerProfiles/${adminProfile.uid}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAdminRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !adminProfile || !newAdmin.uid.trim() || !newAdmin.email.trim()) return;
    setSavingRole(true);
    try {
      const uid = newAdmin.uid.trim();
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email: newAdmin.email.trim().toLowerCase(),
        displayName: sanitizeCmsPlainText(newAdmin.displayName || 'Studio Staff', 120),
        role: newAdmin.role,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void recordAdminAuditLog({
        actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
        action: 'ADMIN_ROLE_CHANGED',
        targetType: 'admin',
        targetId: uid,
        summary: `Assigned role "${newAdmin.role}" to ${newAdmin.email.trim().toLowerCase()}.`,
      });
      setNewAdmin({ uid: '', email: '', displayName: '', role: 'product_manager' });
      showToast('Administrator role saved to Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${newAdmin.uid.trim()}`);
    } finally {
      setSavingRole(false);
    }
  };

  const handleToggleAdminActive = async (target: AdminUserRecord) => {
    if (!db || !adminProfile) return;
    try {
      const nextActive = !target.active;
      await updateDoc(doc(db, 'admins', target.uid), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      void recordAdminAuditLog({
        actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
        action: 'ADMIN_ROLE_CHANGED',
        targetType: 'admin',
        targetId: target.uid,
        summary: `${nextActive ? 'Activated' : 'Disabled'} administrator account ${target.email}.`,
      });
      showToast(`${target.email} is now ${nextActive ? 'active' : 'disabled'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `admins/${target.uid}`);
    }
  };

  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">
          Studio Configuration & Security
        </p>
        <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
          Settings, Owner Profile & Audit Trail
        </h1>
      </div>

      {/* 1. Private Owner Profile */}
      {can('profile:manage') && (
        <section className="rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center gap-4 border-b border-[#FCE4EC] pb-5">
            <img
              src={ownerProfile.portraitUrl || '/assets/aistudio/founder-anushka.webp'}
              alt="Anushka — Studio Owner"
              className="h-16 w-16 rounded-full object-cover object-top ring-2 ring-[#D4AF37]/50"
            />
            <div>
              <p className="text-xs font-semibold text-[#C2185B] uppercase">Private Owner Profile</p>
              <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
                {ownerProfile.name} ({ownerProfile.nickname || 'Gulu'})
              </h2>
              <p className="text-xs text-[#512D3B]/70">
                {ownerProfile.roleLabel} · {ownerProfile.businessName} · Access Role:{' '}
                {adminRole ? ROLE_LABELS[adminRole] : 'Owner'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveOwnerProfile} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">Owner Name</label>
              <input
                type="text"
                value={ownerProfile.name}
                onChange={(e) => setOwnerProfile({ ...ownerProfile, name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">Designation</label>
              <input
                type="text"
                value={ownerProfile.roleLabel}
                onChange={(e) => setOwnerProfile({ ...ownerProfile, roleLabel: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">Business Name</label>
              <input
                type="text"
                value={ownerProfile.businessName}
                onChange={(e) => setOwnerProfile({ ...ownerProfile, businessName: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">Studio Location</label>
              <input
                type="text"
                value={ownerProfile.studioLocation}
                onChange={(e) =>
                  setOwnerProfile({ ...ownerProfile, studioLocation: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d] disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{savingProfile ? 'Saving…' : 'Save Owner Profile'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 2. Secure Password Change & Session Management */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#C2185B]" />
            <h2 className="font-display text-lg font-medium text-[#512D3B]">
              Change Studio Password
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#512D3B]/70">
            Re-verify your current password to update your Firebase owner credentials. Existing
            passwords are never displayed.
          </p>

          <form onSubmit={handlePasswordChange} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">Current Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                New Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>

            {passwordFeedback && (
              <div
                role={passwordFeedback.ok ? 'status' : 'alert'}
                className={`rounded-xl px-3.5 py-2.5 text-xs ${
                  passwordFeedback.ok
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'bg-[#FCE4EC] text-[#C2185B]'
                }`}
              >
                {passwordFeedback.message}
              </div>
            )}

            <button
              type="submit"
              disabled={changingPassword}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d] disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{changingPassword ? 'Updating…' : 'Update Password'}</span>
            </button>
          </form>
        </div>

        <div className="flex flex-col justify-between rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#C2185B]" />
              <h2 className="font-display text-lg font-medium text-[#512D3B]">
                Session & Payment Status
              </h2>
            </div>
            <div className="space-y-2 rounded-2xl bg-[#FFF9FB] p-4 text-xs text-[#512D3B]">
              <div className="flex items-center justify-between">
                <span className="text-[#512D3B]/70">Active Studio Sessions</span>
                <span className="font-semibold tabular-nums">{activeSessionCount || 1}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#512D3B]/70">Session Expiration</span>
                <span className="font-medium">
                  {sessionExpiresAt
                    ? new Date(sessionExpiresAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '8h HttpOnly Session'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#512D3B]/70">Payment Gateway</span>
                <span className="rounded-full bg-[#FCE4EC] px-2.5 py-0.5 text-[11px] font-medium text-[#C2185B]">
                  Manual UTR / Pending Integration
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={revokingSessions}
              onClick={() => void handleRevokeAll()}
              className="rounded-full border border-[#C2185B]/40 px-4 py-2 text-xs font-medium text-[#C2185B] hover:bg-[#FCE4EC]/50 disabled:opacity-60"
            >
              {revokingSessions ? 'Revoking…' : 'Revoke All Sessions'}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-full bg-[#512D3B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3d212c]"
            >
              Logout Now
            </button>
          </div>
        </div>
      </section>

      {/* 3. Centralized Business, WhatsApp, UPI & Delivery Settings */}
      <section className="rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="font-display text-lg font-medium text-[#512D3B]">
          Business, WhatsApp, Merchant UPI & Delivery Settings
        </h2>
        <p className="mt-1 text-xs text-[#512D3B]/65">
          Configure your verified merchant UPI ID, WhatsApp contact, delivery charges, tax rate,
          and serviceable PIN codes. Changes are audited.
        </p>
        <form onSubmit={handleSaveStore} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">Business Name</label>
              <input
                type="text"
                value={storeForm.businessName || 'The Bouquet Studio 30'}
                onChange={(e) => setStoreForm({ ...storeForm, businessName: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Business WhatsApp Number (Digits)
              </label>
              <input
                type="text"
                value={storeForm.whatsappNumber || '919874041803'}
                onChange={(e) => setStoreForm({ ...storeForm, whatsappNumber: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Customer Support Number
              </label>
              <input
                type="text"
                value={storeForm.supportPhone || '+91 98740 41803'}
                onChange={(e) => setStoreForm({ ...storeForm, supportPhone: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-[#512D3B]">Payment Settings</p>
              <p className="text-[11px] text-[#512D3B]/65">
                Click Edit to modify Merchant UPI ID, Receiver Name, or Payment Activation Status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingPayment((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D88CA0]/55 bg-white px-4 py-1.5 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{editingPayment ? 'Lock Payment Fields' : 'Edit Payment Settings'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Payment Receiver Name
              </label>
              <input
                type="text"
                disabled={!editingPayment}
                value={storeForm.paymentReceiverName || 'Anushka (The Bouquet Studio 30)'}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, paymentReceiverName: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs disabled:opacity-65"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Verified Merchant UPI ID
              </label>
              <input
                type="text"
                disabled={!editingPayment}
                placeholder="e.g., anushka@okaxis"
                value={storeForm.merchantUpiId || ''}
                onChange={(e) => setStoreForm({ ...storeForm, merchantUpiId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs disabled:opacity-65"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Payment Activation Status
              </label>
              <select
                disabled={!editingPayment}
                value={storeForm.paymentMode || 'DEMO'}
                onChange={(e) =>
                  setStoreForm({
                    ...storeForm,
                    paymentMode: e.target.value as 'DEMO' | 'LIVE',
                  })
                }
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs font-medium text-[#512D3B] disabled:opacity-65"
              >
                <option value="DEMO">Pending Activation (Test QR)</option>
                <option value="LIVE">Active (Real Merchant UPI)</option>
              </select>
            </div>
          </div>

          {/* Payment Activation & 4-Point Readiness Status */}
          <div className="space-y-4 rounded-2xl border border-[#D88CA0]/40 bg-[#FFF9FB] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold tracking-wider text-[#C2185B] uppercase">
                  Payment Activation
                </h3>
                <p className="mt-0.5 text-[11px] text-[#512D3B]/70">
                  Authorized account-holder approval is required before real UPI QR collection is
                  enabled on checkout.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                  (savedBaseline.paymentMode || 'DEMO') === 'LIVE' &&
                  Boolean(savedBaseline.merchantUpiId?.trim())
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-[#FCE4EC] text-[#C2185B]'
                }`}
              >
                {(savedBaseline.paymentMode || 'DEMO') === 'LIVE' &&
                Boolean(savedBaseline.merchantUpiId?.trim())
                  ? 'Active'
                  : 'Pending Activation'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#FCE4EC] bg-white p-3">
                <p className="text-[10px] font-medium text-[#512D3B]/60 uppercase">
                  Merchant UPI Configuration
                </p>
                <p className="mt-1 truncate text-xs font-semibold text-[#512D3B]">
                  {savedBaseline.merchantUpiId?.trim()
                    ? `Configured (${savedBaseline.merchantUpiId.trim()})`
                    : 'Not Configured'}
                </p>
              </div>
              <div className="rounded-xl border border-[#FCE4EC] bg-white p-3">
                <p className="text-[10px] font-medium text-[#512D3B]/60 uppercase">
                  Account-Holder Authorization
                </p>
                <p className="mt-1 text-xs font-semibold text-[#512D3B]">
                  {adminProfile?.displayName || 'Anushka (Gulu)'} · Verified
                </p>
              </div>
              <div className="rounded-xl border border-[#FCE4EC] bg-white p-3">
                <p className="text-[10px] font-medium text-[#512D3B]/60 uppercase">
                  Payment Activation
                </p>
                <p className="mt-1 text-xs font-semibold text-[#C2185B]">
                  {(savedBaseline.paymentMode || 'DEMO') === 'LIVE'
                    ? 'Active (Live UPI)'
                    : 'Pending Activation'}
                </p>
              </div>
              <div className="rounded-xl border border-[#FCE4EC] bg-white p-3">
                <p className="text-[10px] font-medium text-[#512D3B]/60 uppercase">
                  QR Generation Readiness
                </p>
                <p className="mt-1 text-xs font-semibold text-[#512D3B]">
                  {(savedBaseline.paymentMode || 'DEMO') === 'LIVE' &&
                  Boolean(savedBaseline.merchantUpiId?.trim()) &&
                  savedBaseline.upiEnabled !== false
                    ? 'Ready for Checkout'
                    : 'Blocked Until Activated'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-[#FCE4EC] pt-3">
              <input
                type="password"
                autoComplete="current-password"
                placeholder="Confirm owner password to activate/pause"
                value={activationPassword}
                onChange={(e) => setActivationPassword(e.target.value)}
                className="w-full max-w-xs rounded-xl border border-[#D88CA0]/45 bg-white px-3.5 py-2 text-xs"
              />
              {(savedBaseline.paymentMode || 'DEMO') !== 'LIVE' ? (
                <button
                  type="button"
                  disabled={activatingPayment}
                  onClick={() => void handleTogglePaymentActivation(true)}
                  className="rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white shadow-sm hover:bg-[#a6144d] disabled:opacity-60"
                >
                  {activatingPayment ? 'Activating…' : 'Approve & Activate Live UPI'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={activatingPayment}
                  onClick={() => void handleTogglePaymentActivation(false)}
                  className="rounded-full border border-[#512D3B]/40 bg-white px-5 py-2 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B] disabled:opacity-60"
                >
                  {activatingPayment ? 'Updating…' : 'Pause Live UPI Collection'}
                </button>
              )}
            </div>
          </div>

          {/* Payment Configuration Status & Dynamic QR Preview */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#FCE4EC] bg-[#FFF9FB] p-4 sm:grid-cols-12">
            <div className="space-y-2 sm:col-span-8">
              <p className="text-xs font-semibold text-[#512D3B]">
                Dynamic QR Preview:{' '}
                <span className="text-[#C2185B]">
                  {storeForm.merchantUpiId?.trim()
                    ? storeForm.merchantUpiId.trim()
                    : 'Enter Merchant UPI ID above'}
                </span>
              </p>
              <p className="text-[11px] leading-relaxed text-[#512D3B]/70">
                Preview a sample ₹499 QR code before saving or activating.
              </p>
              <button
                type="button"
                disabled={loadingPreview}
                onClick={() => void handlePreviewQr()}
                className="rounded-full border border-[#D88CA0]/55 bg-white px-4 py-1.5 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B] disabled:opacity-50"
              >
                {loadingPreview ? 'Generating Preview…' : 'Preview Dynamic ₹499 QR'}
              </button>
              {previewError && <p className="text-xs text-[#C2185B]">{previewError}</p>}
            </div>

            {qrPreview && (
              <div className="flex flex-col items-center sm:col-span-4">
                <div className="flex h-[280px] w-[280px] items-center justify-center rounded-2xl border border-[#D88CA0]/40 bg-white p-3 shadow-sm">
                  <img
                    src={qrPreview.qrDataUrl}
                    alt="Dynamic UPI QR Preview"
                    className="h-full w-full object-contain"
                  />
                </div>
                <span className="mt-1.5 text-[10px] font-medium text-[#C2185B]">
                  Preview (₹499.00)
                </span>
              </div>
            )}
          </div>

          {needsReauthForPaymentChange && (
            <div className="rounded-2xl border border-[#C2185B]/35 bg-[#FCE4EC]/40 p-4">
              <label className="block text-xs font-semibold text-[#512D3B]">
                Owner Password Re-Authentication Required *
              </label>
              <p className="mt-0.5 text-[11px] text-[#512D3B]/75">
                Changing the Merchant UPI ID, Payment Receiver Name, or activating Live Mode
                requires confirming your studio password.
              </p>
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="Enter studio owner password"
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                className="mt-2 w-full max-w-sm rounded-xl border border-[#D88CA0]/50 bg-white px-3.5 py-2 text-xs"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Configured Tax Rate (%)
              </label>
              <input
                type="number"
                min={0}
                max={28}
                step="0.5"
                value={storeForm.taxRatePercent ?? 0}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, taxRatePercent: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Standard Delivery Fee (INR ₹)
              </label>
              <input
                type="number"
                min={0}
                value={storeForm.shippingFee}
                onChange={(e) => setStoreForm({ ...storeForm, shippingFee: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">
                Free Delivery Threshold (INR ₹)
              </label>
              <input
                type="number"
                min={0}
                value={storeForm.freeShippingThreshold}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, freeShippingThreshold: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#512D3B]">Instagram Handle</label>
              <input
                type="text"
                value={storeForm.instagramHandle}
                onChange={(e) => setStoreForm({ ...storeForm, instagramHandle: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#512D3B]">
              Serviceable PIN Codes (comma-separated, leave blank for pan-India)
            </label>
            <input
              type="text"
              placeholder="e.g., 700001, 700019, 400001"
              value={(storeForm.serviceablePincodes || []).join(', ')}
              onChange={(e) =>
                setStoreForm({
                  ...storeForm,
                  serviceablePincodes: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="mt-1 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-5 text-xs text-[#512D3B]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={storeForm.upiEnabled !== false}
                onChange={(e) => setStoreForm({ ...storeForm, upiEnabled: e.target.checked })}
                className="accent-[#C2185B]"
              />
              <span>UPI QR Payment Available</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={storeForm.acceptingCustomOrders}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, acceptingCustomOrders: e.target.checked })
                }
                className="accent-[#C2185B]"
              />
              <span>Accepting Custom Bouquet Studio requests</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={storeForm.orderNotificationsEnabled !== false}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, orderNotificationsEnabled: e.target.checked })
                }
                className="accent-[#C2185B]"
              />
              <span>WhatsApp Order Notifications Enabled</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingStore}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d] disabled:opacity-60"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{savingStore ? 'Saving…' : 'Save Store Settings'}</span>
          </button>
        </form>
      </section>

      {/* 3. Owner-Only RBAC Administrator Team Management */}
      {can('roles:manage') && (
        <section className="rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8 space-y-5">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#C2185B]" />
            <h2 className="font-display text-lg font-medium text-[#512D3B]">
              Administrator Roles & Permissions (Owner Only)
            </h2>
          </div>
          <p className="text-xs text-[#512D3B]/70">
            Register Firebase Auth user UIDs here to grant scoped studio roles. Disabled accounts
            are blocked at both Express API and Firestore Rules layers.
          </p>

          <form onSubmit={handleAddAdminRole} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <input
              type="text"
              required
              placeholder="Firebase Auth UID"
              value={newAdmin.uid}
              onChange={(e) => setNewAdmin({ ...newAdmin, uid: e.target.value })}
              className="rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2 text-xs"
            />
            <input
              type="email"
              required
              placeholder="Staff email"
              value={newAdmin.email}
              onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
              className="rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Display name"
              value={newAdmin.displayName}
              onChange={(e) => setNewAdmin({ ...newAdmin, displayName: e.target.value })}
              className="rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2 text-xs"
            />
            <select
              value={newAdmin.role}
              onChange={(e) => setNewAdmin({ ...newAdmin, role: e.target.value as AdminUserRole })}
              className="rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2 text-xs"
            >
              <option value="owner">Owner</option>
              <option value="store_manager">Store Manager</option>
              <option value="order_manager">Order Manager</option>
              <option value="product_manager">Product Manager</option>
            </select>
            <button
              type="submit"
              disabled={savingRole}
              className="rounded-full bg-[#512D3B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3d212c] disabled:opacity-60"
            >
              Assign Role
            </button>
          </form>

          {admins.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[#FCE4EC]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FFF9FB] text-[11px] font-semibold text-[#512D3B]/70 uppercase">
                    <th className="px-4 py-2.5">Administrator</th>
                    <th className="px-4 py-2.5">Role</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FCE4EC]">
                  {admins.map((adm) => (
                    <tr key={adm.uid}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-[#512D3B]">{adm.displayName || adm.email}</p>
                        <p className="text-[11px] text-[#512D3B]/60">{adm.email}</p>
                      </td>
                      <td className="px-4 py-2.5">{ROLE_LABELS[adm.role] || adm.role}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            adm.active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-neutral-100 text-neutral-500'
                          }`}
                        >
                          {adm.active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {adm.uid !== adminProfile?.uid && (
                          <button
                            type="button"
                            onClick={() => void handleToggleAdminActive(adm)}
                            className="text-xs font-medium text-[#C2185B] hover:underline"
                          >
                            {adm.active ? 'Disable' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 4. Security Audit Trail */}
      {can('audit:view') && (
        <section className="rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#C2185B]" />
            <h2 className="font-display text-lg font-medium text-[#512D3B]">
              Security Audit Trail ({auditLogs.length})
            </h2>
          </div>
          <p className="text-xs text-[#512D3B]/65">
            Append-only Firestore audit records for logins, price changes, publishing actions, order
            status changes, and role updates. Never stores passwords or tokens.
          </p>

          {auditLogs.length === 0 ? (
            <p className="rounded-xl bg-[#FFF9FB] p-4 text-xs text-[#512D3B]/65">
              Administrative activity events will appear here automatically.
            </p>
          ) : (
            <ul className="divide-y divide-[#FCE4EC] text-xs">
              {auditLogs.map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="mr-2 rounded-full bg-[#FCE4EC] px-2 py-0.5 text-[10px] font-semibold text-[#C2185B]">
                      {log.action}
                    </span>
                    <span className="text-[#512D3B]">{log.summary}</span>
                  </div>
                  <span className="text-[11px] text-[#512D3B]/60">
                    {log.actorEmail} ({log.actorRole})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
