import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, Search } from 'lucide-react';
import { ProductItem } from '../types/samo';
import {
  DEFAULT_HOME_THE_EDIT_ITEMS,
  getEffectiveProductPrice,
  resolveHomeTheEditProducts,
} from '../utils/catalogLogic';
import { AdminConfirmModal } from './AdminConfirmModal';
import { ProductImage } from './ProductImage';

export interface AdminTheEditSectionProps {
  products: ProductItem[];
  selectedProductIds?: string[];
  onSave: (nextProductIds: string[]) => Promise<void>;
}

export const AdminTheEditSection: React.FC<AdminTheEditSectionProps> = ({
  products,
  selectedProductIds,
  onSave,
}) => {
  const womenProducts = useMemo(() => {
    return products
      .filter((p) => p && p.department === 'women')
      .slice()
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [products]);

  const resolvedInitialIds = useMemo(() => {
    const resolved = resolveHomeTheEditProducts(products, selectedProductIds);
    const ids = resolved.map((p) => p.id);
    if (ids.length < 4 && womenProducts.length > 0) {
      for (const p of womenProducts) {
        if (ids.length >= 4) break;
        if (!ids.includes(p.id)) {
          ids.push(p.id);
        }
      }
    }
    return ids.slice(0, 4);
  }, [products, selectedProductIds, womenProducts]);

  const [slotIds, setSlotIds] = useState<string[]>(resolvedInitialIds);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [filterQuery, setFilterQuery] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!isDirty) {
      setSlotIds(resolvedInitialIds);
    }
  }, [resolvedInitialIds, isDirty]);

  const productById = useMemo(() => {
    const map = new Map<string, ProductItem>();
    for (const p of womenProducts) {
      map.set(p.id, p);
    }
    return map;
  }, [womenProducts]);

  const filteredWomenProducts = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return womenProducts;
    return womenProducts.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.garmentCode || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q)
    );
  }, [womenProducts, filterQuery]);

  const handleSelectSlotProduct = (slotIndex: number, nextProductId: string) => {
    setSlotIds((prev) => {
      const next = [...prev];
      const existingIndex = next.findIndex(
        (id, idx) => idx !== slotIndex && id === nextProductId
      );
      if (existingIndex !== -1) {
        const currentAtSlot = next[slotIndex];
        next[existingIndex] = currentAtSlot;
      }
      next[slotIndex] = nextProductId;
      return next;
    });
    setIsDirty(true);
    setSavedNotice(false);
  };

  const handleSwapSlots = (indexA: number, indexB: number) => {
    if (
      indexA < 0 ||
      indexB < 0 ||
      indexA >= slotIds.length ||
      indexB >= slotIds.length
    ) {
      return;
    }
    setSlotIds((prev) => {
      const next = [...prev];
      const temp = next[indexA];
      next[indexA] = next[indexB];
      next[indexB] = temp;
      return next;
    });
    setIsDirty(true);
    setSavedNotice(false);
  };

  const handleSave = async () => {
    if (isSaving) return;
    const validIds = slotIds.filter((id) => Boolean(id && id.trim()));
    if (validIds.length === 0) return;
    setIsSaving(true);
    try {
      await onSave(validIds.slice(0, 4));
      setIsDirty(false);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2600);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    if (isSaving) return;
    const defaultResolved = resolveHomeTheEditProducts(
      products,
      DEFAULT_HOME_THE_EDIT_ITEMS.map((item) => item.id)
    ).map((p) => p.id);
    const nextIds =
      defaultResolved.length > 0
        ? defaultResolved
        : DEFAULT_HOME_THE_EDIT_ITEMS.map((item) => item.id);
    setConfirmResetOpen(false);
    setIsSaving(true);
    try {
      setSlotIds(nextIds);
      await onSave(nextIds);
      setIsDirty(false);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2600);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-3">
        <div>
          <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-zinc-400 block">
            HOMEPAGE EDITORIAL SHOWCASE · UNDERNEATH WOMEN CATEGORIES
          </span>
          <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
            Homepage — &ldquo;THE EDIT&rdquo; 4-Piece Women&apos;s Lookbook
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Choose and reorder the 4 Women&apos;s full-body studio pieces
            displayed on the seamless <code className="text-zinc-300">#E6E6E7</code>{' '}
            cyclorama canvas directly below Women Categories.
          </p>
        </div>

        <div className="relative w-full sm:w-72 shrink-0">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter Women's products by name or code..."
            aria-label="Filter Women's products for The Edit"
            className="w-full pl-8 pr-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((slotIdx) => {
          const currentId = slotIds[slotIdx] || '';
          const slotProduct = productById.get(currentId);
          const pricing = slotProduct
            ? getEffectiveProductPrice(slotProduct)
            : null;

          const selectOptions = [...filteredWomenProducts];
          if (
            slotProduct &&
            !selectOptions.some((item) => item.id === slotProduct.id)
          ) {
            selectOptions.unshift(slotProduct);
          }

          return (
            <div
              key={slotIdx}
              className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                  SLOT {slotIdx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={slotIdx === 0}
                    onClick={() => handleSwapSlots(slotIdx, slotIdx - 1)}
                    aria-label={`Move Slot ${slotIdx + 1} left`}
                    title="Move left"
                    className="p-1.5 rounded-md border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 disabled:opacity-35 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={slotIdx === 3 || slotIdx >= slotIds.length - 1}
                    onClick={() => handleSwapSlots(slotIdx, slotIdx + 1)}
                    aria-label={`Move Slot ${slotIdx + 1} right`}
                    title="Move right"
                    className="p-1.5 rounded-md border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 disabled:opacity-35 cursor-pointer transition-colors"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="w-full aspect-[4/5] rounded-lg bg-[#E6E6E7] overflow-hidden relative">
                {slotProduct ? (
                  <div className="h-full w-full samo-edit-figure-mask">
                    <ProductImage
                      src={slotProduct.imageUrl}
                      alt={slotProduct.name}
                      category={slotProduct.category}
                      styleType={slotProduct.style}
                      className="h-full w-full bg-transparent!"
                    />
                  </div>
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-[11px] font-mono-tabular uppercase text-zinc-600 px-3 text-center">
                    Select Product
                  </div>
                )}
              </div>

              {slotProduct && pricing && (
                <div className="flex items-baseline justify-between gap-2 text-[11px] font-mono-tabular">
                  <span className="text-zinc-200 font-semibold truncate">
                    {slotProduct.name}
                  </span>
                  <span className="text-zinc-300 shrink-0">
                    ${pricing.effectivePrice.toLocaleString()}
                  </span>
                </div>
              )}

              <select
                value={currentId}
                onChange={(e) =>
                  handleSelectSlotProduct(slotIdx, e.target.value)
                }
                aria-label={`Select Women's product for The Edit Slot ${slotIdx + 1}`}
                className="w-full px-2.5 py-2 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none cursor-pointer"
              >
                {selectOptions.map((p) => {
                  const pPrice = getEffectiveProductPrice(p).effectivePrice;
                  const statusSuffix = `${p.hiddenFromStore ? ' (Hidden)' : ''}${
                    !p.inStock ? ' (Sold Out)' : ''
                  }`;
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.category} · ${pPrice.toLocaleString()}
                      {statusSuffix}
                    </option>
                  );
                })}
              </select>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
        <button
          type="button"
          disabled={isSaving}
          onClick={() => setConfirmResetOpen(true)}
          className="min-h-[44px] px-4 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset to Default 4</span>
        </button>

        <div className="flex items-center gap-3">
          {savedNotice && (
            <span className="text-xs font-bold text-emerald-400 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              <span>Saved ✓</span>
            </span>
          )}
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save The Edit'}
          </button>
        </div>
      </div>

      <AdminConfirmModal
        isOpen={confirmResetOpen}
        title="Reset THE EDIT to Default 4?"
        description="Are you sure you want to reset THE EDIT back to the default 4 Women's products (CAMEL CASHMERE TRENCH, NAVY LINED TROUSERS, CHIC ZEBRA, PLISSE DRESS)?"
        confirmLabel="Yes, Reset to Default 4"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={handleConfirmReset}
      />
    </div>
  );
};
