import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Minus, Plus, Printer, ScanBarcode, Search, Trash2, User } from 'lucide-react';
import type {
  Client,
  LineItem,
  PaymentMethod,
  Product,
  Sale,
  StoreSettings,
  UserRole,
} from '../types';
import {
  digitFromKeyEvent,
  formatDZD,
  nextId,
  normalizeScannerBarcode,
  paymentMethodLabel,
} from '../utils/format';
import { Modal } from './Modal';
import { ViewModeToggle, type ViewMode } from './ViewModeToggle';

interface PosViewProps {
  products: Product[];
  clients: Client[];
  salesCount: number;
  settings: StoreSettings;
  role: UserRole;
  onCompleteSale: (sale: Sale) => void;
  onRequestPrint: (sale: Sale) => void;
  onNotify: (message: string, tone?: 'ok' | 'warn' | 'danger') => void;
}

const POS_VIEW_KEY = 'decor-home-pos-view';

export function PosView({
  products,
  clients,
  salesCount,
  settings,
  role,
  onCompleteSale,
  onRequestPrint,
  onNotify,
}: PosViewProps) {
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Toutes');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = window.localStorage.getItem(POS_VIEW_KEY);
      if (saved === 'grid' || saved === 'list' || saved === 'compact') return saved;
    } catch {
      // ignore
    }
    return 'grid';
  });
  const [cart, setCart] = useState<LineItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [discountMode, setDiscountMode] = useState<'pct' | 'dzd'>('pct');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('especes');
  const [cashReceived, setCashReceived] = useState<string>('');
  const [saleNote, setSaleNote] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [postSalePrompt, setPostSalePrompt] = useState<Sale | null>(null);
  const barcodeRef = useRef<HTMLInputElement>(null);
  const scanBufferRef = useRef('');
  const globalScanRef = useRef<{ buffer: string; lastTs: number }>({ buffer: '', lastTs: 0 });
  const productsRef = useRef(products);
  productsRef.current = products;
  const submitScannedCodeRef = useRef<(raw: string) => void>(() => {});

  useEffect(() => {
    try {
      window.localStorage.setItem(POS_VIEW_KEY, viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  const categories = useMemo(
    () => ['Toutes', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeRef.current?.focus();
        return;
      }

      if (confirmOpen || postSalePrompt) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      const now = Date.now();
      const gap = now - globalScanRef.current.lastTs;

      if (e.key === 'Enter') {
        const captured = globalScanRef.current.buffer;
        globalScanRef.current = { buffer: '', lastTs: 0 };
        if (captured.length >= 6 && gap < 250) {
          e.preventDefault();
          submitScannedCodeRef.current(captured);
        }
        return;
      }

      const digit = digitFromKeyEvent(e);
      if (digit !== null) {
        globalScanRef.current = {
          buffer: gap < 120 ? globalScanRef.current.buffer + digit : digit,
          lastTs: now,
        };
      } else if (gap >= 120) {
        globalScanRef.current = { buffer: '', lastTs: 0 };
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmOpen, postSalePrompt]);

  const filteredProducts = useMemo(() => {
    const raw = search.trim();
    const q = raw.toLowerCase();
    const normalizedQ = normalizeScannerBarcode(raw).toLowerCase();
    return products.filter((p) => {
      const catOk = selectedCategory === 'Toutes' || p.category === selectedCategory;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(normalizedQ) ||
        p.variant.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [products, search, selectedCategory]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      onNotify(`Rupture de stock pour « ${product.name} »`, 'danger');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        if (existing.qty >= product.stock) {
          onNotify(`Stock maximum atteint (${product.stock}) pour ${product.name}`, 'warn');
          return prev;
        }
        return prev.map((item) =>
          item.productId === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          sku: product.sku,
          qty: 1,
          unitPrice: product.salePrice,
        },
      ];
    });
  };

  const submitScannedCode = (rawValue: string) => {
    const normalized = normalizeScannerBarcode(rawValue);
    const code = normalized.toLowerCase();
    if (!code) return;
    const found = productsRef.current.find(
      (p) => p.barcode.toLowerCase() === code || p.sku.toLowerCase() === code
    );
    if (found) {
      addToCart(found);
      onNotify(`Ajouté : ${found.name}`, 'ok');
    } else {
      onNotify(`Aucun article trouvé pour le code « ${normalized} »`, 'danger');
    }
    scanBufferRef.current = '';
    setBarcodeInput('');
  };
  submitScannedCodeRef.current = submitScannedCode;

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = scanBufferRef.current || barcodeInput;
    submitScannedCode(raw);
  };

  const updateQty = (productId: string, delta: number) => {
    const product = products.find((p) => p.id === productId);
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const next = item.qty + delta;
          if (product && next > product.stock) {
            onNotify(`Stock disponible : ${product.stock}`, 'warn');
            return item;
          }
          return { ...item, qty: next };
        })
        .filter((item) => item.qty > 0)
    );
  };

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const client = clients.find((c) => c.id === clientId);
    if (client && client.discountPercent > 0) {
      setDiscountMode('pct');
      setDiscountValue(client.discountPercent);
      onNotify(`Remise client (${client.discountPercent}%) appliquée`, 'ok');
    } else if (!clientId) {
      setDiscountValue(0);
    }
  };

  const resetCartAndForm = () => {
    setCart([]);
    setSelectedClientId('');
    setDiscountValue(0);
    setCashReceived('');
    setSaleNote('');
    setPaymentMethod('especes');
  };

  const subtotal = cart.reduce((acc, item) => acc + item.qty * item.unitPrice, 0);
  const rawDiscount =
    discountMode === 'pct'
      ? Math.round((subtotal * Math.max(0, Math.min(100, discountValue))) / 100)
      : Math.max(0, discountValue);
  const discountAmount = Math.min(subtotal, rawDiscount);
  const total = Math.max(0, subtotal - discountAmount);
  const totalItemsCount = cart.reduce((a, i) => a + i.qty, 0);

  const parsedReceived = Number(cashReceived.replace(/\s/g, '')) || 0;
  const effectiveReceived =
    paymentMethod === 'especes' && cashReceived !== '' ? parsedReceived : total;
  const changeDue = paymentMethod === 'especes' ? Math.max(0, effectiveReceived - total) : 0;
  const isInsufficientCash =
    paymentMethod === 'especes' && cashReceived !== '' && parsedReceived < total;

  const selectedClient = clients.find((c) => c.id === selectedClientId);

  const handleOpenConfirm = () => {
    if (cart.length === 0) return;
    if (isInsufficientCash) {
      onNotify('Le montant reçu est inférieur au total à payer.', 'danger');
      return;
    }
    setConfirmOpen(true);
  };

  const handleCancelOperation = () => {
    setConfirmOpen(false);
    resetCartAndForm();
    onNotify('Opération annulée et panier vidé.', 'warn');
  };

  const handleCommitSale = () => {
    if (cart.length === 0) return;
    const year = new Date().getFullYear();
    const seq = String(419 + salesCount).padStart(4, '0');
    const sale: Sale = {
      id: nextId('sale'),
      receiptNumber: `TK-${year}-${seq}`,
      date: new Date().toISOString(),
      clientId: selectedClient?.id,
      clientName: selectedClient ? selectedClient.name : 'Client de passage',
      items: cart.map((i) => ({ ...i })),
      subtotal,
      discountAmount,
      total,
      paymentMethod,
      amountReceived: effectiveReceived,
      changeDue,
      cashier: role === 'gerant' ? 'Gérant' : 'Vendeur',
      note: saleNote.trim() || undefined,
    };
    onCompleteSale(sale);
    setConfirmOpen(false);
    resetCartAndForm();
    setPostSalePrompt(sale);
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Catalog without images + Barcode Scanner */}
      <div className="space-y-4 xl:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              Caisse & Vente rapide
            </h1>
            <p className="text-xs text-ink-muted">
              Douchette prête (raccourci F2) · Ticket thermique {settings.receiptWidth}
            </p>
          </div>
          <form onSubmit={handleBarcodeSubmit} className="flex w-full items-center gap-2 sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-text" />
              <input
                ref={barcodeRef}
                type="text"
                value={barcodeInput}
                onKeyDown={(e) => {
                  if (e.ctrlKey || e.metaKey || e.altKey) return;
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitScannedCode(scanBufferRef.current || barcodeInput);
                    return;
                  }
                  const digit = digitFromKeyEvent(e);
                  const currentBuf = scanBufferRef.current;
                  if (digit !== null && !/^[A-Za-z]/.test(currentBuf)) {
                    if (e.key !== digit) {
                      e.preventDefault();
                      const next = currentBuf + digit;
                      scanBufferRef.current = next;
                      setBarcodeInput(next);
                    }
                  }
                }}
                onChange={(e) => {
                  const next = e.target.value;
                  scanBufferRef.current = next;
                  setBarcodeInput(next);
                }}
                placeholder="Scanner code-barres ou SKU…"
                className="w-full rounded-md border border-accent/60 bg-surface py-2 pl-9 pr-3 font-mono text-xs text-ink placeholder:font-sans placeholder:text-ink-subtle"
              />
            </div>
            <button
              type="submit"
              className="rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0"
            >
              Ajouter
            </button>
          </form>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un article, matière, référence…"
                className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
          </div>
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-seg-active text-seg-active-ink'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-lg border border-line bg-surface p-12 text-center">
            <p className="text-sm font-medium text-ink">Aucun article ne correspond</p>
            <p className="mt-1 text-xs text-ink-muted">
              Essayez un autre mot-clé ou réinitialisez la catégorie sélectionnée.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedCategory('Toutes');
              }}
              className="mt-4 rounded-md border border-line-strong px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Afficher tout le catalogue
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => {
              const out = product.stock <= 0;
              const inCartQty = cart.find((c) => c.productId === product.id)?.qty ?? 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addToCart(product)}
                  disabled={out}
                  className={`flex flex-col justify-between rounded-lg border bg-surface p-4 text-left transition-colors ${
                    out
                      ? 'cursor-not-allowed border-line opacity-55'
                      : inCartQty > 0
                        ? 'border-accent bg-accent-soft/60'
                        : 'border-line hover:border-line-strong hover:bg-surface-muted/60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-ink-subtle">
                      <span>{product.sku}</span>
                      <span className="font-sans text-ink-muted truncate">{product.category}</span>
                    </div>
                    <div className="mt-2 text-sm font-semibold leading-snug text-ink">
                      {product.name}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted truncate">{product.variant}</div>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-line pt-3">
                    <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {formatDZD(product.salePrice)}
                    </span>
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        out
                          ? 'text-danger'
                          : product.stock <= product.minStock
                            ? 'text-warn'
                            : 'text-ink-muted'
                      }`}
                    >
                      {out
                        ? 'Rupture'
                        : inCartQty > 0
                          ? `Panier ${inCartQty}/${product.stock}`
                          : `Stock ${product.stock}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : viewMode === 'list' ? (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-canvas text-ink-muted">
                    <th className="px-4 py-2.5 font-medium">Article</th>
                    <th className="px-3 py-2.5 font-medium">Référence</th>
                    <th className="px-3 py-2.5 font-medium">Catégorie</th>
                    <th className="px-3 py-2.5 text-right font-medium">Stock</th>
                    <th className="px-3 py-2.5 text-right font-medium">Prix</th>
                    <th className="px-4 py-2.5 text-right font-medium">Ajout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredProducts.map((product) => {
                    const out = product.stock <= 0;
                    const inCartQty = cart.find((c) => c.productId === product.id)?.qty ?? 0;
                    return (
                      <tr
                        key={product.id}
                        className={`transition-colors ${
                          inCartQty > 0 ? 'bg-accent-soft/50' : 'hover:bg-surface-muted/60'
                        } ${out ? 'opacity-55' : ''}`}
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-ink">{product.name}</div>
                          <div className="text-[11px] text-ink-subtle">{product.variant}</div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-ink-muted tabular-nums">
                          {product.sku}
                        </td>
                        <td className="px-3 py-2.5 text-ink-muted">{product.category}</td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                            out
                              ? 'text-danger'
                              : product.stock <= product.minStock
                                ? 'text-warn'
                                : 'text-ink-muted'
                          }`}
                        >
                          {out ? '0' : product.stock}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
                          {formatDZD(product.salePrice)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={out}
                            onClick={() => addToCart(product)}
                            className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-accent-hover disabled:opacity-40 whitespace-nowrap"
                          >
                            {inCartQty > 0 ? `+1 (${inCartQty})` : 'Ajouter'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {filteredProducts.map((product) => {
              const out = product.stock <= 0;
              const inCartQty = cart.find((c) => c.productId === product.id)?.qty ?? 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={out}
                  onClick={() => addToCart(product)}
                  className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-left transition-colors ${
                    out
                      ? 'cursor-not-allowed border-line bg-surface opacity-50'
                      : inCartQty > 0
                        ? 'border-accent bg-accent-soft/60'
                        : 'border-line bg-surface hover:bg-surface-muted'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-ink">{product.name}</div>
                    <div className="font-mono text-[10px] text-ink-subtle tabular-nums">
                      {product.sku} · {out ? 'Rupture' : `St. ${product.stock}`}
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs font-semibold text-ink tabular-nums shrink-0">
                    {formatDZD(product.salePrice)}
                    {inCartQty > 0 && (
                      <div className="text-[10px] text-accent-text">×{inCartQty}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Ticket Panel */}
      <div className="flex flex-col rounded-lg border border-line bg-surface xl:col-span-4 xl:self-start">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Ticket en cours</h2>
            <p className="text-[11px] text-ink-muted tabular-nums">
              {totalItemsCount} article{totalItemsCount > 1 ? 's' : ''}
            </p>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={resetCartAndForm}
              className="text-xs font-medium text-danger hover:underline whitespace-nowrap"
            >
              Vider
            </button>
          )}
        </div>

        <div className="border-b border-line px-4 py-2.5">
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <select
              value={selectedClientId}
              onChange={(e) => handleSelectClient(e.target.value)}
              aria-label="Sélectionner un client"
              className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink"
            >
              <option value="">Client de passage</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.discountPercent > 0 ? `(−${c.discountPercent}%)` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="min-h-[200px] max-h-[46vh] overflow-y-auto px-4 py-2">
          {cart.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center text-center">
              <p className="text-xs font-medium text-ink-muted">Le panier est vide</p>
              <p className="mt-1 text-[11px] text-ink-subtle">
                Cliquez sur un article ou scannez un code-barres.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {cart.map((item) => (
                <div key={item.productId} className="space-y-1.5 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium leading-snug text-ink">{item.name}</div>
                      <div className="font-mono text-[11px] text-ink-subtle tabular-nums">
                        {formatDZD(item.unitPrice)} / u
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-ink tabular-nums">
                      {formatDZD(item.qty * item.unitPrice)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(item.productId, -1)}
                        aria-label="Diminuer quantité"
                        className="flex h-6 w-6 items-center justify-center rounded border border-line-strong text-ink hover:bg-surface-muted"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.productId, 1)}
                        aria-label="Augmenter quantité"
                        className="flex h-6 w-6 items-center justify-center rounded border border-line-strong text-ink hover:bg-surface-muted"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) => prev.filter((c) => c.productId !== item.productId))
                      }
                      aria-label="Supprimer ligne"
                      className="text-ink-subtle hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2.5 border-t border-line bg-canvas px-4 py-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-ink-muted">Remise</span>
            <div className="flex items-center gap-1.5">
              <div className="flex rounded border border-line bg-surface p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDiscountMode('pct')}
                  className={`rounded px-2 py-0.5 font-medium ${
                    discountMode === 'pct'
                      ? 'bg-seg-active text-seg-active-ink'
                      : 'text-ink-muted'
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountMode('dzd')}
                  className={`rounded px-2 py-0.5 font-medium ${
                    discountMode === 'dzd'
                      ? 'bg-seg-active text-seg-active-ink'
                      : 'text-ink-muted'
                  }`}
                >
                  DA
                </button>
              </div>
              <input
                type="number"
                min={0}
                value={discountValue || ''}
                onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-20 rounded border border-line bg-surface px-2 py-1 text-right font-mono text-xs text-ink tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1 border-t border-line pt-2 text-xs tabular-nums">
            <div className="flex justify-between text-ink-muted">
              <span>Sous-total</span>
              <span className="font-mono">{formatDZD(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-warn">
                <span>Remise</span>
                <span className="font-mono">− {formatDZD(discountAmount)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-sm font-semibold text-ink">Total à payer</span>
              <span className="font-mono text-xl font-semibold text-ink">
                {formatDZD(total)}
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1 text-[11px] font-medium text-ink-muted">Mode de règlement</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['especes', 'carte', 'virement', 'cheque'] as PaymentMethod[]).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                    paymentMethod === method
                      ? 'border-accent bg-accent text-white'
                      : 'border-line bg-surface text-ink hover:bg-surface-muted'
                  }`}
                >
                  {paymentMethodLabel(method)}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === 'especes' && total > 0 && (
            <div className="space-y-1.5 rounded-md border border-line bg-surface p-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-ink-muted">Espèces reçues</span>
                <input
                  type="number"
                  min={0}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  placeholder={String(total)}
                  className="w-28 rounded border border-line bg-canvas px-2 py-1 text-right font-mono text-xs text-ink tabular-nums"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setCashReceived(String(total))}
                  className="rounded border border-line-strong px-2 py-0.5 text-[10px] font-medium text-ink hover:bg-surface-muted"
                >
                  Exact
                </button>
                {[2000, 5000, 10000, 20000].map((note) => (
                  <button
                    key={note}
                    type="button"
                    onClick={() => setCashReceived(String(Math.ceil(total / note) * note))}
                    className="rounded border border-line px-2 py-0.5 font-mono text-[10px] text-ink-muted hover:bg-surface-muted tabular-nums"
                  >
                    {note.toLocaleString('fr-FR')}
                  </button>
                ))}
              </div>
              <div className="flex justify-between border-t border-line pt-1 text-xs tabular-nums">
                <span className={isInsufficientCash ? 'font-medium text-danger' : 'text-ink-muted'}>
                  {isInsufficientCash ? 'Montant insuffisant' : 'Monnaie à rendre'}
                </span>
                <span className="font-mono font-semibold text-ok">{formatDZD(changeDue)}</span>
              </div>
            </div>
          )}

          <input
            type="text"
            value={saleNote}
            onChange={(e) => setSaleNote(e.target.value)}
            placeholder="Note interne ou mention ticket (optionnel)"
            className="w-full rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-subtle"
          />

          <button
            type="button"
            disabled={cart.length === 0 || isInsufficientCash}
            onClick={handleOpenConfirm}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            Valider la vente
          </button>
        </div>
      </div>

      {/* Step 1: Confirmation d'encaissement */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirmer l’encaissement"
        subtitle="Fermer avec la croix (×) permet de revenir au panier pour ajouter ou modifier un article."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-md border border-line bg-canvas p-4 space-y-2.5">
            <div className="flex justify-between">
              <span className="text-ink-muted">Client</span>
              <span className="font-medium text-ink">
                {selectedClient ? selectedClient.name : 'Client de passage'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Articles</span>
              <span className="font-mono text-ink tabular-nums">
                {totalItemsCount} pièce{totalItemsCount > 1 ? 's' : ''} ({cart.length} ligne
                {cart.length > 1 ? 's' : ''})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Mode de règlement</span>
              <span className="font-medium text-ink">{paymentMethodLabel(paymentMethod)}</span>
            </div>
            <div className="border-t border-line pt-2 space-y-1 tabular-nums">
              <div className="flex justify-between text-ink-muted">
                <span>Sous-total</span>
                <span className="font-mono">{formatDZD(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-warn">
                  <span>Remise</span>
                  <span className="font-mono">− {formatDZD(discountAmount)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between pt-1">
                <span className="text-sm font-semibold text-ink">Total à encaisser</span>
                <span className="font-mono text-lg font-semibold text-ink">
                  {formatDZD(total)}
                </span>
              </div>
            </div>
            {paymentMethod === 'especes' && (
              <div className="border-t border-line pt-2 space-y-1 tabular-nums">
                <div className="flex justify-between text-ink-muted">
                  <span>Montant reçu</span>
                  <span className="font-mono">{formatDZD(effectiveReceived)}</span>
                </div>
                <div className="flex justify-between font-medium text-ok">
                  <span>Monnaie à rendre</span>
                  <span className="font-mono">{formatDZD(changeDue)}</span>
                </div>
              </div>
            )}
          </div>

          <div className="max-h-36 overflow-y-auto rounded-md border border-line bg-surface divide-y divide-line">
            {cart.map((item) => (
              <div key={item.productId} className="flex items-center justify-between px-3 py-2">
                <span className="truncate text-ink">
                  <span className="font-mono text-ink-muted tabular-nums">{item.qty}× </span>
                  {item.name}
                </span>
                <span className="font-mono font-semibold text-ink tabular-nums shrink-0 ml-2">
                  {formatDZD(item.qty * item.unitPrice)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={handleCancelOperation}
              className="rounded-md border border-danger/40 px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger/10 whitespace-nowrap"
            >
              Annuler l’opération
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCommitSale}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Enregistrer la vente
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Step 2: Impression du ticket ? */}
      <Modal
        open={Boolean(postSalePrompt)}
        onClose={() => setPostSalePrompt(null)}
        title="Vente enregistrée"
        subtitle={
          postSalePrompt
            ? `Ticket ${postSalePrompt.receiptNumber} · ${formatDZD(postSalePrompt.total)}`
            : ''
        }
        maxWidthClass="max-w-md"
      >
        {postSalePrompt && (
          <div className="space-y-5 text-xs">
            <div className="flex items-start gap-3 rounded-md border border-accent/40 bg-accent-soft p-3.5 text-accent-text">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  Encaissement validé ({paymentMethodLabel(postSalePrompt.paymentMethod)})
                </p>
                <p className="mt-0.5 opacity-90">
                  Le stock et le journal des ventes ont été mis à jour. Souhaitez-vous imprimer le
                  ticket thermique ({settings.receiptWidth}) ?
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setPostSalePrompt(null)}
                className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap"
              >
                Non, terminer
              </button>
              <button
                type="button"
                onClick={() => {
                  const saleToPrint = postSalePrompt;
                  setPostSalePrompt(null);
                  onRequestPrint(saleToPrint);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimer le ticket
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
