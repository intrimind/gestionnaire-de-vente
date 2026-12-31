import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import type { Product, StockMovement, Supplier, UserRole } from '../types';
import {
  computeMarginPercent,
  digitFromKeyEvent,
  exportToCsv,
  formatDateTime,
  formatDZD,
  generateBarcode,
  generateSku,
  nextId,
  normalizeScannerBarcode,
} from '../utils/format';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { Modal } from './Modal';
import { ViewModeToggle, type ViewMode } from './ViewModeToggle';

interface StockViewProps {
  products: Product[];
  productCategories: string[];
  suppliers: Supplier[];
  movements: StockMovement[];
  role: UserRole;
  barcodePrefix: string;
  onSaveProduct: (product: Product, isNew: boolean) => void;
  onDeleteProduct: (productId: string) => void;
  getProductUsage: (productId: string) => {
    sales: number;
    returns: number;
    orders: number;
    purchaseOrders: number;
  };
  onAddProductCategory: (name: string) => void;
  onAdjustStock: (
    productId: string,
    type: StockMovement['type'],
    delta: number,
    reason: string
  ) => void;
  onOpenLabel: (product: Product) => void;
}

const STOCK_VIEW_KEY = 'decor-home-stock-view';

export function StockView({
  products,
  productCategories,
  suppliers,
  movements,
  role,
  barcodePrefix,
  onSaveProduct,
  onDeleteProduct,
  getProductUsage,
  onAddProductCategory,
  onAdjustStock,
  onOpenLabel,
}: StockViewProps) {
  const [tab, setTab] = useState<'catalogue' | 'mouvements'>('catalogue');
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'tous' | 'ok' | 'bas' | 'rupture'>('tous');
  const [categoryFilter, setCategoryFilter] = useState<string>('Toutes');
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = window.localStorage.getItem(STOCK_VIEW_KEY);
      if (saved === 'grid' || saved === 'list' || saved === 'compact') return saved;
    } catch {
      // ignore
    }
    return 'list';
  });

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [skuManuallyEdited, setSkuManuallyEdited] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustType, setAdjustType] = useState<StockMovement['type']>('entree');
  const [adjustQty, setAdjustQty] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState<string>('');

  useEffect(() => {
    try {
      window.localStorage.setItem(STOCK_VIEW_KEY, viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  const allCategories = useMemo(() => {
    const set = new Set([...productCategories, ...products.map((p) => p.category)]);
    return Array.from(set);
  }, [productCategories, products]);

  const duplicateInfo = useMemo(() => {
    const skuCounts = new Map<string, number>();
    const barcodeCounts = new Map<string, number>();
    for (const p of products) {
      const sk = p.sku.trim().toLowerCase();
      const bk = normalizeScannerBarcode(p.barcode).toLowerCase();
      if (sk) skuCounts.set(sk, (skuCounts.get(sk) ?? 0) + 1);
      if (bk) barcodeCounts.set(bk, (barcodeCounts.get(bk) ?? 0) + 1);
    }
    const skuSet = new Set<string>();
    const barcodeSet = new Set<string>();
    const labels: string[] = [];
    for (const [k, c] of skuCounts.entries()) {
      if (c > 1) {
        skuSet.add(k);
        const sample = products.find((p) => p.sku.trim().toLowerCase() === k)?.sku ?? k;
        labels.push(sample);
      }
    }
    for (const [k, c] of barcodeCounts.entries()) {
      if (c > 1) {
        barcodeSet.add(k);
        const sample =
          products.find((p) => normalizeScannerBarcode(p.barcode).toLowerCase() === k)?.barcode ??
          k;
        labels.push(sample);
      }
    }
    const affectedCount = products.filter(
      (p) =>
        skuSet.has(p.sku.trim().toLowerCase()) ||
        barcodeSet.has(normalizeScannerBarcode(p.barcode).toLowerCase())
    ).length;
    return { skuSet, barcodeSet, labels, affectedCount };
  }, [products]);

  const filtered = useMemo(() => {
    const raw = search.trim();
    const q = raw.toLowerCase();
    const normalizedQ = normalizeScannerBarcode(raw).toLowerCase();
    const dupFilterActive = onlyDuplicates && duplicateInfo.affectedCount > 0;
    return products.filter((p) => {
      if (dupFilterActive) {
        const isDup =
          duplicateInfo.skuSet.has(p.sku.trim().toLowerCase()) ||
          duplicateInfo.barcodeSet.has(normalizeScannerBarcode(p.barcode).toLowerCase());
        if (!isDup) return false;
      }
      const catOk = categoryFilter === 'Toutes' || p.category === categoryFilter;
      const statusOk =
        statusFilter === 'tous' ||
        (statusFilter === 'rupture' && p.stock === 0) ||
        (statusFilter === 'bas' && p.stock > 0 && p.stock <= p.minStock) ||
        (statusFilter === 'ok' && p.stock > p.minStock);
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(normalizedQ) ||
        p.variant.toLowerCase().includes(q);
      return catOk && statusOk && qOk;
    });
  }, [products, search, categoryFilter, statusFilter, onlyDuplicates, duplicateInfo]);

  const inventoryValueSale = products.reduce((acc, p) => acc + p.stock * p.salePrice, 0);
  const inventoryValueCost = products.reduce((acc, p) => acc + p.stock * p.purchasePrice, 0);
  const lowCount = products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;
  const outCount = products.filter((p) => p.stock === 0).length;

  const existingSkus = products.map((p) => p.sku);
  const existingBarcodes = products.map((p) => p.barcode);

  const openNewProduct = () => {
    const defaultCategory = allCategories[0] ?? 'Divers';
    setIsCreating(true);
    setSkuManuallyEdited(false);
    setAddingCat(false);
    setNewCatName('');
    setEditingProduct({
      id: nextId('p'),
      sku: generateSku(defaultCategory, existingSkus),
      barcode: generateBarcode(barcodePrefix, existingBarcodes),
      name: '',
      variant: '',
      category: '',
      location: 'Boutique',
      purchasePrice: 0,
      salePrice: 0,
      stock: 0,
      minStock: 0,
      supplierId: '',
      monogram: 'DH',
      accentTone: '#7EC4AB',
      unit: 'pièce',
    });
  };

  const handleQuickAddCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed || !editingProduct) return;
    onAddProductCategory(trimmed);
    setEditingProduct({
      ...editingProduct,
      category: trimmed,
      sku:
        isCreating && !skuManuallyEdited
          ? generateSku(trimmed, existingSkus)
          : editingProduct.sku,
    });
    setNewCatName('');
    setAddingCat(false);
  };

  const editingSkuKey = editingProduct?.sku.trim().toLowerCase() ?? '';
  const editingBarcodeKey = editingProduct
    ? normalizeScannerBarcode(editingProduct.barcode).toLowerCase()
    : '';
  const skuConflict =
    editingProduct && editingSkuKey
      ? products.find(
          (p) => p.id !== editingProduct.id && p.sku.trim().toLowerCase() === editingSkuKey
        )
      : undefined;
  const barcodeConflict =
    editingProduct && editingBarcodeKey
      ? products.find(
          (p) =>
            p.id !== editingProduct.id &&
            normalizeScannerBarcode(p.barcode).toLowerCase() === editingBarcodeKey
        )
      : undefined;

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !editingProduct.name.trim() || !editingProduct.category) return;
    if (skuConflict || barcodeConflict) return;
    const words = editingProduct.name.trim().split(/\s+/);
    const monogram =
      words.length >= 2
        ? `${words[0][0]}${words[1][0]}`.toUpperCase()
        : editingProduct.name.slice(0, 2).toUpperCase();
    const finalSku =
      editingProduct.sku.trim() || generateSku(editingProduct.category, existingSkus);
    const finalBarcode =
      normalizeScannerBarcode(editingProduct.barcode) ||
      generateBarcode(barcodePrefix, existingBarcodes);
    onSaveProduct({ ...editingProduct, sku: finalSku, barcode: finalBarcode, monogram }, isCreating);
    setEditingProduct(null);
    setIsCreating(false);
  };

  const handleConfirmAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const qtyNum = Number(adjustQty);
    if (adjustQty === '' || Number.isNaN(qtyNum) || (adjustType !== 'inventaire' && qtyNum <= 0)) {
      return;
    }
    const signedDelta =
      adjustType === 'entree'
        ? Math.abs(qtyNum)
        : adjustType === 'inventaire'
          ? qtyNum - adjustTarget.stock
          : -Math.abs(qtyNum);
    onAdjustStock(
      adjustTarget.id,
      adjustType,
      signedDelta,
      adjustReason.trim() ||
        (adjustType === 'casse'
          ? 'Casse magasin'
          : adjustType === 'inventaire'
            ? 'Correction inventaire'
            : 'Ajustement manuel')
    );
    setAdjustTarget(null);
    setAdjustQty('');
    setAdjustReason('');
  };

  const handleExport = () => {
    exportToCsv(
      `decor-home-stock-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'SKU',
        'Code-barres',
        'Article',
        'Variante',
        'Catégorie',
        'Emplacement',
        'Stock',
        'Seuil',
        'Prix achat DA',
        'Prix vente DA',
      ],
      filtered.map((p) => [
        p.sku,
        p.barcode,
        p.name,
        p.variant,
        p.category,
        p.location,
        p.stock,
        p.minStock,
        p.purchasePrice,
        p.salePrice,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Stock & Catalogue
          </h1>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {products.length} références · {lowCount} stock bas · {outCount} en rupture
            {role === 'gerant' && (
              <>
                {' '}
                · Valeur vente {formatDZD(inventoryValueSale)} · Valeur achat{' '}
                {formatDZD(inventoryValueCost)}
              </>
            )}
          </p>
        </div>
        {role === 'gerant' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Exporter CSV
            </button>
            <button
              type="button"
              onClick={openNewProduct}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvel article
            </button>
          </div>
        )}
      </div>

      {/* Sub-tabs & Display controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setTab('catalogue')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'catalogue'
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Catalogue produits ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('mouvements')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'mouvements'
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Mouvements ({movements.length})
          </button>
        </div>

        {tab === 'catalogue' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nom, SKU ou code-barres…"
                className="w-full rounded-md border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrer par catégorie"
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink"
            >
              <option value="Toutes">Toutes catégories</option>
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              aria-label="Filtrer par niveau de stock"
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink"
            >
              <option value="tous">Tous niveaux</option>
              <option value="ok">En stock</option>
              <option value="bas">Stock bas</option>
              <option value="rupture">En rupture</option>
            </select>
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
          </div>
        )}
      </div>

      {tab === 'catalogue' && duplicateInfo.affectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/35 bg-danger-soft px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-danger">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <span className="font-semibold">
                {duplicateInfo.affectedCount} article{duplicateInfo.affectedCount > 1 ? 's' : ''} en
                doublon
              </span>{' '}
              ({duplicateInfo.labels.slice(0, 4).join(', ')}
              {duplicateInfo.labels.length > 4 ? '…' : ''}) — corrigez la référence ou le code-barres
              pour éviter les confusions en caisse.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOnlyDuplicates((prev) => !prev)}
            className="rounded-md border border-danger/40 bg-surface px-3 py-1 text-[11px] font-medium text-danger hover:bg-surface-muted whitespace-nowrap shrink-0"
          >
            {onlyDuplicates ? 'Afficher tout' : 'Voir les doublons'}
          </button>
        </div>
      )}

      {tab === 'catalogue' ? (
        filtered.length === 0 ? (
          <div className="rounded-lg border border-line bg-surface p-12 text-center text-xs text-ink-muted">
            Aucun article trouvé avec ces filtres.
          </div>
        ) : viewMode === 'list' ? (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-canvas text-ink-muted">
                    <th className="px-4 py-3 font-medium">Article</th>
                    <th className="px-3 py-3 font-medium">Réf. & Code-barres</th>
                    <th className="px-3 py-3 font-medium">Catégorie · Lieu</th>
                    {role === 'gerant' && <th className="px-3 py-3 text-right font-medium">Achat</th>}
                    <th className="px-3 py-3 text-right font-medium">Vente</th>
                    {role === 'gerant' && <th className="px-3 py-3 text-right font-medium">Marge</th>}
                    <th className="px-3 py-3 text-right font-medium">Stock</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((p) => {
                    const margin = computeMarginPercent(p.purchasePrice, p.salePrice);
                    const isOut = p.stock === 0;
                    const isLow = p.stock > 0 && p.stock <= p.minStock;
                    const isDupSku = duplicateInfo.skuSet.has(p.sku.trim().toLowerCase());
                    const isDupBarcode = duplicateInfo.barcodeSet.has(
                      normalizeScannerBarcode(p.barcode).toLowerCase()
                    );
                    return (
                      <tr key={p.id} className="hover:bg-surface-muted/60">
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink truncate max-w-[260px]">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-ink-subtle truncate max-w-[260px]">
                            {p.variant}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] tabular-nums">
                          <div
                            className={`flex items-center gap-1.5 ${
                              isDupSku ? 'font-semibold text-danger' : 'text-ink'
                            }`}
                          >
                            <span>{p.sku}</span>
                            {isDupSku && (
                              <span className="font-sans text-[10px] font-semibold text-danger">
                                · Doublon
                              </span>
                            )}
                          </div>
                          <div
                            className={`flex items-center gap-1 ${
                              isDupBarcode ? 'font-semibold text-danger' : 'text-ink-subtle'
                            }`}
                          >
                            <ScanBarcode className="h-3 w-3" />
                            <span>{p.barcode}</span>
                            {isDupBarcode && (
                              <span className="font-sans text-[10px] font-semibold text-danger">
                                · Doublon
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-ink-muted">
                          <div>{p.category}</div>
                          <div className="text-[11px] text-ink-subtle">{p.location}</div>
                        </td>
                        {role === 'gerant' && (
                          <td className="px-3 py-3 text-right font-mono text-ink-muted tabular-nums">
                            {formatDZD(p.purchasePrice)}
                          </td>
                        )}
                        <td className="px-3 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                          {formatDZD(p.salePrice)}
                        </td>
                        {role === 'gerant' && (
                          <td className="px-3 py-3 text-right font-mono text-ok tabular-nums">
                            {margin}%
                          </td>
                        )}
                        <td className="px-3 py-3 text-right tabular-nums">
                          <div
                            className={`font-mono font-semibold ${
                              isOut ? 'text-danger' : isLow ? 'text-warn' : 'text-ink'
                            }`}
                          >
                            {p.stock}
                          </div>
                          <div className="text-[10px] text-ink-subtle">
                            {isOut ? 'Rupture' : isLow ? `Bas (min ${p.minStock})` : `min ${p.minStock}`}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTarget(p);
                                setAdjustType('entree');
                                setAdjustQty('');
                              }}
                              title="Ajuster le stock"
                              className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                            >
                              <ArrowUpDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenLabel(p)}
                              title="Imprimer étiquette code-barres"
                              className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-accent-text"
                            >
                              <Tag className="h-3.5 w-3.5" />
                            </button>
                            {role === 'gerant' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsCreating(false);
                                    setSkuManuallyEdited(true);
                                    setAddingCat(false);
                                    setEditingProduct({ ...p });
                                  }}
                                  title="Modifier la fiche"
                                  className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(p)}
                                  title="Supprimer l’article"
                                  aria-label={`Supprimer ${p.name}`}
                                  className="rounded p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => {
              const margin = computeMarginPercent(p.purchasePrice, p.salePrice);
              const isOut = p.stock === 0;
              const isLow = p.stock > 0 && p.stock <= p.minStock;
              const isDupSku = duplicateInfo.skuSet.has(p.sku.trim().toLowerCase());
              const isDupBarcode = duplicateInfo.barcodeSet.has(
                normalizeScannerBarcode(p.barcode).toLowerCase()
              );
              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-lg border border-line bg-surface p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-ink-subtle">
                      <span className={isDupSku ? 'font-semibold text-danger' : ''}>
                        {p.sku}
                        {isDupSku ? ' · Doublon' : ''}
                      </span>
                      <span className="font-sans text-ink-muted">{p.location}</span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-ink">{p.name}</h3>
                    <p className="mt-0.5 text-xs text-ink-muted">{p.variant}</p>
                    <p
                      className={`mt-1.5 flex items-center gap-1.5 font-mono text-[11px] ${
                        isDupBarcode ? 'font-semibold text-danger' : 'text-ink-subtle'
                      }`}
                    >
                      <ScanBarcode className="h-3 w-3" />
                      {p.barcode}
                      {isDupBarcode ? ' · Doublon' : ''}
                    </p>
                  </div>

                  <div className="mt-4 space-y-3 border-t border-line pt-3">
                    <div className="flex items-baseline justify-between gap-2 tabular-nums">
                      <div>
                        <div className="font-mono text-base font-semibold text-ink">
                          {formatDZD(p.salePrice)}
                        </div>
                        {role === 'gerant' && (
                          <div className="text-[11px] text-ink-subtle">
                            Achat {formatDZD(p.purchasePrice)} ·{' '}
                            <span className="text-ok">Marge {margin}%</span>
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <div
                          className={`font-mono text-sm font-semibold ${
                            isOut ? 'text-danger' : isLow ? 'text-warn' : 'text-ok'
                          }`}
                        >
                          {p.stock} {p.unit}
                        </div>
                        <div className="text-[10px] text-ink-subtle">Seuil {p.minStock}</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 border-t border-line pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustTarget(p);
                          setAdjustType('entree');
                          setAdjustQty('');
                        }}
                        className="rounded border border-line px-2.5 py-1 text-[11px] text-ink hover:bg-surface-muted"
                      >
                        Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLabel(p)}
                        className="rounded border border-line px-2.5 py-1 text-[11px] text-accent-text hover:bg-surface-muted"
                      >
                        Étiquette
                      </button>
                      {role === 'gerant' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setIsCreating(false);
                              setSkuManuallyEdited(true);
                              setAddingCat(false);
                              setEditingProduct({ ...p });
                            }}
                            className="rounded border border-line px-2.5 py-1 text-[11px] text-ink hover:bg-surface-muted"
                          >
                            Modifier
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            title="Supprimer l’article"
                            aria-label={`Supprimer ${p.name}`}
                            className="rounded border border-danger/30 px-2 py-1 text-[11px] text-danger hover:bg-danger-soft"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {filtered.map((p) => {
              const isOut = p.stock === 0;
              const isLow = p.stock > 0 && p.stock <= p.minStock;
              const isDupSku = duplicateInfo.skuSet.has(p.sku.trim().toLowerCase());
              const isDupBarcode = duplicateInfo.barcodeSet.has(
                normalizeScannerBarcode(p.barcode).toLowerCase()
              );
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs hover:bg-surface-muted/60"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`w-24 font-mono text-[11px] shrink-0 ${
                        isDupSku || isDupBarcode ? 'font-semibold text-danger' : 'text-ink-subtle'
                      }`}
                    >
                      {p.sku}
                    </span>
                    <span className="truncate font-medium text-ink">{p.name}</span>
                    {(isDupSku || isDupBarcode) && (
                      <span className="text-[10px] font-semibold text-danger shrink-0">
                        Doublon
                      </span>
                    )}
                    <span className="hidden truncate text-ink-subtle md:inline">{p.category}</span>
                  </div>
                  <div className="flex items-center gap-4 tabular-nums shrink-0">
                    <span className="font-mono font-semibold text-ink">
                      {formatDZD(p.salePrice)}
                    </span>
                    <span
                      className={`w-16 text-right font-mono font-semibold ${
                        isOut ? 'text-danger' : isLow ? 'text-warn' : 'text-ok'
                      }`}
                    >
                      {isOut ? 'Rupture' : `${p.stock} u`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenLabel(p)}
                      title="Imprimer étiquette"
                      className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-accent-text"
                    >
                      <Tag className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas text-ink-muted">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Article</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 text-right font-medium">Quantité</th>
                  <th className="px-3 py-3 font-medium">Motif</th>
                  <th className="px-5 py-3 font-medium">Opérateur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {movements.map((m) => (
                  <tr key={m.id} className="h-11 hover:bg-surface-muted/60">
                    <td className="px-5 py-2 font-mono text-[11px] text-ink-muted tabular-nums">
                      {formatDateTime(m.date)}
                    </td>
                    <td className="px-3 py-2 font-medium text-ink">{m.productName}</td>
                    <td className="px-3 py-2 text-ink-muted capitalize">{m.type}</td>
                    <td
                      className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${
                        m.quantityDelta >= 0 ? 'text-ok' : 'text-danger'
                      }`}
                    >
                      {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-3 py-2 text-ink-muted">{m.reason}</td>
                    <td className="px-5 py-2 text-ink-muted">{m.user}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Product Modal */}
      <Modal
        open={Boolean(editingProduct)}
        onClose={() => {
          setEditingProduct(null);
          setIsCreating(false);
          setAddingCat(false);
        }}
        title={
          isCreating ? 'Ajouter un article au catalogue' : `Modifier — ${editingProduct?.name}`
        }
        subtitle="Une référence SKU et un code-barres EAN-13 uniques sont générés automatiquement si l’article n’en possède pas."
        maxWidthClass="max-w-2xl"
      >
        {editingProduct && (
          <form onSubmit={handleSaveForm} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Désignation *
                </label>
                <input
                  required
                  type="text"
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  placeholder="Ex. Vase en grès texturé beige"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Variante / dimensions
                </label>
                <input
                  type="text"
                  value={editingProduct.variant}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, variant: e.target.value })
                  }
                  placeholder="Ex. Sable · H 30 cm"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Catégorie *</label>
                {!addingCat ? (
                  <div className="flex gap-1.5">
                    <select
                      required
                      value={editingProduct.category}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setEditingProduct({
                          ...editingProduct,
                          category: nextCat,
                          sku:
                            isCreating && !skuManuallyEdited && nextCat
                              ? generateSku(nextCat, existingSkus)
                              : editingProduct.sku,
                        });
                      }}
                      className="flex-1 rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                    >
                      <option value="">Choisir une catégorie…</option>
                      {allCategories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setAddingCat(true)}
                      title="Créer une nouvelle catégorie"
                      className="rounded-md border border-line bg-canvas px-2.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Nouvelle catégorie…"
                      className="flex-1 rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleQuickAddCategory();
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleQuickAddCategory}
                      className="rounded-md bg-accent px-2.5 py-2 text-xs font-medium text-white hover:bg-accent-hover"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCat(false);
                        setNewCatName('');
                      }}
                      className="rounded-md border border-line px-2.5 py-2 text-xs text-ink-muted hover:bg-surface-muted"
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Référence SKU (auto)
                </label>
                <div className="flex gap-1.5">
                  <input
                    required
                    type="text"
                    value={editingProduct.sku}
                    onChange={(e) => {
                      setSkuManuallyEdited(true);
                      setEditingProduct({ ...editingProduct, sku: e.target.value });
                    }}
                    className={`flex-1 rounded-md border bg-canvas px-3 py-2 font-mono text-xs text-ink ${
                      skuConflict ? 'border-danger focus:border-danger' : 'border-line'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSkuManuallyEdited(false);
                      setEditingProduct({
                        ...editingProduct,
                        sku: generateSku(editingProduct.category || 'DH', existingSkus),
                      });
                    }}
                    title="Générer une référence SKU selon la catégorie"
                    className="rounded-md border border-line bg-canvas px-2.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
                {skuConflict && (
                  <p className="mt-1 text-[11px] font-medium text-danger">
                    Déjà utilisée par « {skuConflict.name} ». Modifiez-la ou cliquez sur ↻.
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Code-barres EAN-13 (auto)
                </label>
                <div className="flex gap-1.5">
                  <input
                    required
                    type="text"
                    value={editingProduct.barcode}
                    onKeyDown={(e) => {
                      if (e.ctrlKey || e.metaKey || e.altKey) return;
                      const digit = digitFromKeyEvent(e);
                      if (digit !== null && e.key !== digit) {
                        e.preventDefault();
                        const input = e.currentTarget;
                        const start = input.selectionStart ?? input.value.length;
                        const end = input.selectionEnd ?? input.value.length;
                        setEditingProduct((prev) => {
                          if (!prev) return prev;
                          const cur = prev.barcode;
                          return {
                            ...prev,
                            barcode: cur.slice(0, start) + digit + cur.slice(end),
                          };
                        });
                      }
                    }}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        barcode: normalizeScannerBarcode(e.target.value),
                      })
                    }
                    className={`flex-1 rounded-md border bg-canvas px-3 py-2 font-mono text-xs text-ink tabular-nums ${
                      barcodeConflict ? 'border-danger focus:border-danger' : 'border-line'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditingProduct({
                        ...editingProduct,
                        barcode: generateBarcode(barcodePrefix, existingBarcodes),
                      })
                    }
                    title="Générer un code-barres EAN-13 unique"
                    className="rounded-md border border-line bg-canvas px-2.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
                {barcodeConflict && (
                  <p className="mt-1 text-[11px] font-medium text-danger">
                    Déjà utilisé par « {barcodeConflict.name} ». Modifiez-le ou cliquez sur ↻.
                  </p>
                )}
              </div>
              {isCreating && (
                <p className="sm:col-span-2 rounded-md border border-line bg-canvas px-3 py-2 text-[11px] text-ink-muted">
                  Si l’article n’a pas de code fournisseur, laissez ces identifiants générés
                  automatiquement (préfixe {barcodePrefix}) puis imprimez son étiquette depuis le
                  catalogue. Sinon, scannez directement le code d’origine dans le champ.
                </p>
              )}
              {role === 'gerant' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">
                    Prix d’achat (DA)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.purchasePrice || ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        purchasePrice: Number(e.target.value) || 0,
                      })
                    }
                    placeholder="0"
                    className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
                  />
                </div>
              )}
              <div className={role === 'gerant' ? '' : 'sm:col-span-2'}>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Prix de vente (DA){' '}
                  {role === 'gerant' && (
                    <span className="font-mono text-ok">
                      · Marge{' '}
                      {computeMarginPercent(editingProduct.purchasePrice, editingProduct.salePrice)}
                      %
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.salePrice || ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      salePrice: Number(e.target.value) || 0,
                    })
                  }
                  placeholder="0"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Stock actuel</label>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.stock || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, stock: Number(e.target.value) || 0 })
                  }
                  placeholder="0"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Seuil d’alerte
                </label>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.minStock || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, minStock: Number(e.target.value) || 0 })
                  }
                  placeholder="0"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Emplacement</label>
                <select
                  value={editingProduct.location}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      location: e.target.value as Product['location'],
                    })
                  }
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                >
                  <option value="Boutique">Boutique</option>
                  <option value="Vitrine">Vitrine</option>
                  <option value="Réserve">Réserve</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Fournisseur</label>
                <select
                  value={editingProduct.supplierId}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, supplierId: e.target.value })
                  }
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                >
                  <option value="">Choisir un fournisseur…</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <div>
                {!isCreating && role === 'gerant' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editingProduct;
                      setEditingProduct(null);
                      setIsCreating(false);
                      setAddingCat(false);
                      setDeleteTarget(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-danger/35 px-3 py-2 text-xs font-medium text-danger hover:bg-danger-soft"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Supprimer
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setIsCreating(false);
                    setAddingCat(false);
                  }}
                  className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={Boolean(skuConflict || barcodeConflict)}
                  className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-45"
                >
                  Enregistrer l’article
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Ajuster le stock — ${adjustTarget?.name ?? ''}`}
        subtitle={`Stock actuel : ${adjustTarget?.stock ?? 0} ${adjustTarget?.unit ?? 'pièce'}`}
        maxWidthClass="max-w-md"
      >
        {adjustTarget && (
          <form onSubmit={handleConfirmAdjust} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink">
                Type de mouvement
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'entree', label: 'Entrée (+)' },
                  { id: 'sortie', label: 'Sortie (−)' },
                  { id: 'casse', label: 'Casse / Perte (−)' },
                  { id: 'inventaire', label: 'Stock réel (=)' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      const t = item.id as StockMovement['type'];
                      setAdjustType(t);
                      setAdjustQty('');
                    }}
                    className={`rounded-md border px-3 py-2 text-xs font-medium ${
                      adjustType === item.id
                        ? 'border-accent bg-accent-soft text-accent-text'
                        : 'border-line bg-canvas text-ink-muted hover:bg-surface-muted'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                {adjustType === 'inventaire' ? 'Nouvelle quantité comptée' : 'Quantité'}
              </label>
              <input
                required
                type="number"
                min={adjustType === 'inventaire' ? 0 : 1}
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                placeholder={adjustType === 'inventaire' ? String(adjustTarget.stock) : 'Ex. 1'}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Motif</label>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Ex. Réassort urgent, casse vitrine…"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
              >
                Valider l’ajustement
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Supprimer l’article"
        itemLabel={deleteTarget ? `${deleteTarget.name} (${deleteTarget.sku})` : ''}
        warning={(() => {
          if (!deleteTarget) return undefined;
          const usage = getProductUsage(deleteTarget.id);
          const parts: string[] = [];
          if (usage.sales > 0) parts.push(`${usage.sales} vente(s)`);
          if (usage.returns > 0) parts.push(`${usage.returns} retour(s)`);
          if (usage.orders > 0) parts.push(`${usage.orders} commande(s)/devis`);
          if (usage.purchaseOrders > 0) parts.push(`${usage.purchaseOrders} bon(s) d’achat`);
          if (parts.length === 0) return undefined;
          return `Cet article apparaît déjà dans ${parts.join(', ')}. Les anciens tickets et reçus resteront intacts, mais l’article sera retiré du catalogue actif.`;
        })()}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteProduct(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
