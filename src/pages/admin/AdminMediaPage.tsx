import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  HardDrive,
  ImagePlus,
  Link2,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { MediaAssetItem } from '../../types/store';
import { recordAdminAuditLog } from '../../utils/auditLog';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminMediaPage() {
  const { getAdminHeaders, adminProfile } = useAuth();
  const { allProducts, saveProductAdmin, showToast } = useStore();

  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'uploads' | 'catalog'>('all');
  const [assignAsset, setAssignAsset] = useState<MediaAssetItem | null>(null);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/media', {
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Unable to load media library.');
      }
      const data = (await res.json()) as { assets?: MediaAssetItem[] };
      setAssets(data.assets || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load media assets.');
    } finally {
      setLoading(false);
    }
  }, [getAdminHeaders]);

  useEffect(() => {
    void fetchMedia();
  }, [fetchMedia]);

  // Map each asset URL to the products referencing it so we prevent deleting in-use images
  const usageMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of allProducts) {
      const urls = new Set([p.image, ...(p.gallery || [])]);
      for (const u of urls) {
        if (!u) continue;
        const list = map.get(u) || [];
        list.push(`${p.id} (${p.name})`);
        map.set(u, list);
      }
    }
    return map;
  }, [allProducts]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (sourceFilter !== 'all' && a.source !== sourceFilter) return false;
      if (q && !a.filename.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [assets, search, sourceFilter]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const headers = await getAdminHeaders();

      let count = 0;
      for (const file of files.slice(0, 8)) {
        if (!ALLOWED_TYPES.includes(file.type)) {
          throw new Error('Only JPG, JPEG, PNG, and WebP photographs are allowed.');
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 5 MB limit.`);
        }
        const fd = new FormData();
        fd.append('image', file);
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: fd,
        });
        const body = (await res.json()) as { url?: string; filename?: string; error?: string };
        if (!res.ok || !body.url) throw new Error(body.error || 'Upload rejected.');
        count += 1;

        if (adminProfile) {
          void recordAdminAuditLog({
            actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
            action: 'MEDIA_UPLOADED',
            targetType: 'media',
            targetId: body.filename || body.url,
            summary: `Uploaded ${body.filename || body.url} to Studio Media Manager.`,
          });
        }
      }
      showToast(`Uploaded ${count} photograph(s) to Media Manager.`);
      await fetchMedia();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload photograph.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAssignToProduct = async () => {
    if (!assignAsset || !selectedProductId) return;
    const product = allProducts.find((p) => p.id === selectedProductId);
    if (!product) return;
    try {
      await saveProductAdmin({
        ...product,
        image: assignAsset.url,
        gallery: Array.from(new Set([assignAsset.url, ...(product.gallery || []), product.image])),
      });
      showToast(`Assigned ${assignAsset.filename} as primary photo for ${product.id}.`);
      setAssignAsset(null);
      setSelectedProductId('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to assign image.');
    }
  };

  const handleDeleteAsset = async () => {
    if (!deleteTarget) return;
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/media/${encodeURIComponent(deleteTarget.filename)}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      const body = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok || !body.deleted) {
        throw new Error(body.error || 'Unable to delete media file.');
      }
      if (adminProfile) {
        void recordAdminAuditLog({
          actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
          action: 'MEDIA_DELETED',
          targetType: 'media',
          targetId: deleteTarget.filename,
          summary: `Deleted unused uploaded image ${deleteTarget.filename}.`,
        });
      }
      showToast(`Deleted unused upload "${deleteTarget.filename}".`);
      setDeleteTarget(null);
      await fetchMedia();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">
            Studio Assets
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
            Media Manager ({filteredAssets.length})
          </h1>
          <p className="mt-1 text-xs text-[#512D3B]/65">
            Upload product photography (JPG, PNG, WebP), assign photos to products, and remove
            unused uploads. Customer personalization photos remain strictly isolated from this
            library.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#C2185B] px-5 py-2.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#a6144d]">
          <Upload className="h-4 w-4" />
          <span>{uploading ? 'Uploading…' : 'Upload Product Photos'}</span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleUpload(e)}
            className="sr-only"
          />
        </label>
      </div>

      {/* Honest Storage Configuration Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#D4AF37]/40 bg-[#FFF9FB] p-4 text-xs text-[#512D3B]">
        <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
        <div>
          <p className="font-semibold text-[#512D3B]">
            Active Media Storage: Local Application Server (/uploads)
          </p>
          <p className="mt-0.5 text-[#512D3B]/75">
            All uploads are validated by binary magic bytes (JPG/PNG/WebP, max 5 MB) behind
            verified administrator auth. Firebase Cloud Storage is not enabled because it requires
            a paid Blaze billing plan.
          </p>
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
            placeholder="Search media by filename…"
            aria-label="Search media assets"
            className="w-full rounded-full border border-[#D88CA0]/40 bg-white py-2 pl-10 pr-4 text-xs text-[#512D3B]"
          />
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-[#D88CA0]/35 bg-white p-1 text-xs">
          {(['all', 'uploads', 'catalog'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSourceFilter(tab)}
              className={`rounded-full px-3.5 py-1 font-medium capitalize transition-colors ${
                sourceFilter === tab
                  ? 'bg-[#C2185B] text-white'
                  : 'text-[#512D3B]/75 hover:text-[#C2185B]'
              }`}
            >
              {tab === 'all' ? 'All Media' : tab === 'uploads' ? 'Uploaded' : 'Studio Catalog'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-[#FCE4EC] px-4 py-3 text-xs font-medium text-[#C2185B]">
          {error}
        </p>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-10 text-center text-xs text-[#512D3B]/65">
          Loading studio photography library…
        </div>
      ) : filteredAssets.length === 0 ? (
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-10 text-center">
          <ImagePlus className="mx-auto h-8 w-8 text-[#D88CA0]" />
          <p className="mt-2 text-sm font-medium text-[#512D3B]">No matching media assets</p>
          <p className="mt-1 text-xs text-[#512D3B]/65">
            Upload JPG, PNG, or WebP product images using the button above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filteredAssets.map((asset) => {
            const usedBy = usageMap.get(asset.url) || [];
            const canDelete = asset.deletable && usedBy.length === 0;
            return (
              <article
                key={asset.url}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#D88CA0]/25 bg-white shadow-xs"
              >
                <div className="relative aspect-[4/4.5] w-full bg-[#FCE4EC]/35">
                  <img
                    src={asset.url}
                    alt={asset.filename}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#512D3B] shadow-xs">
                    {asset.source === 'uploads' ? 'Uploaded' : 'Catalog'}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-3">
                  <div>
                    <p className="truncate text-xs font-medium text-[#512D3B]" title={asset.filename}>
                      {asset.filename}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#512D3B]/60 tabular-nums">
                      {formatFileSize(asset.size)}
                      {usedBy.length > 0 ? ` · Used by ${usedBy.length} product(s)` : ' · Unused'}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAssignAsset(asset);
                        setSelectedProductId(allProducts[0]?.id || '');
                      }}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#D88CA0]/45 px-2 py-1.5 text-[11px] font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
                    >
                      <Link2 className="h-3 w-3" />
                      <span>Assign</span>
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(asset)}
                        aria-label={`Delete unused image ${asset.filename}`}
                        className="rounded-lg border border-[#D88CA0]/40 p-1.5 text-[#512D3B]/70 hover:border-[#C2185B] hover:text-[#C2185B]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Assign to Product Modal */}
      {assignAsset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Assign image to product"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#512D3B]/45 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#D88CA0]/35 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#FCE4EC] pb-3">
              <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
                Assign to Product
              </h2>
              <button
                type="button"
                onClick={() => setAssignAsset(null)}
                aria-label="Close"
                className="p-1.5 text-[#512D3B]/65"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <img
                src={assignAsset.url}
                alt={assignAsset.filename}
                className="h-16 w-14 rounded-xl object-cover"
              />
              <p className="text-xs text-[#512D3B]/80 break-all">{assignAsset.filename}</p>
            </div>
            <div className="mt-4">
              <label htmlFor="assign-prod" className="block text-xs font-medium text-[#512D3B]">
                Select Product
              </label>
              <select
                id="assign-prod"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3 py-2.5 text-xs"
              >
                {allProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignAsset(null)}
                className="rounded-full border border-[#D88CA0]/45 px-4 py-2 text-xs font-medium text-[#512D3B]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleAssignToProduct()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Set as Product Photo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Unused Upload Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete uploaded image"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#512D3B]/45 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#D88CA0]/35 bg-white p-6 shadow-2xl">
            <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
              Delete Unused Image?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#512D3B]/75">
              This will permanently remove <strong>{deleteTarget.filename}</strong> from server
              uploads. It is not currently referenced by any product.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-[#D88CA0]/45 px-4 py-2 text-xs font-medium text-[#512D3B]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteAsset()}
                className="rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d]"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
