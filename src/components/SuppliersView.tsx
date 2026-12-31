import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileSpreadsheet,
  Pencil,
  Plus,
  ScanBarcode,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  PaymentMethod,
  Product,
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
} from '../types';
import {
  computeMarginPercent,
  formatDateShort,
  formatDZD,
  formatPhone,
  nextId,
  paymentMethodLabel,
  purchaseOrderStatusLabel,
  purchaseOrderStatusTone,
} from '../utils/format';
import { parseSupplierInvoiceCsv } from '../utils/csvImport';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { Modal } from './Modal';
import { ViewModeToggle, type ViewMode } from './ViewModeToggle';

interface SuppliersViewProps {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  products: Product[];
  productCategories: string[];
  onSaveSupplier: (supplier: Supplier) => void;
  onDeleteSupplier: (supplierId: string) => void;
  onSavePurchaseOrder: (po: PurchaseOrder, receiveNow: boolean) => void;
  onReceivePurchaseOrder: (poId: string) => void;
  onDeletePurchaseOrder: (poId: string) => void;
  onOpenLabel: (product: Product) => void;
}

interface DraftBlLine {
  localId: string;
  productId?: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  qty: number;
  unitCost: number;
  salePrice: number;
}

const UNIT_OPTIONS = ['PCS', 'SET', 'CTN', 'LOT', 'BOX', 'pièce'];

function createEmptyLine(): DraftBlLine {
  return {
    localId: nextId('bl'),
    sku: '',
    barcode: '',
    name: '',
    category: '',
    unit: 'PCS',
    qty: 1,
    unitCost: 0,
    salePrice: 0,
  };
}

const AI_INVOICE_PROMPT =
  'Extrais tous les articles de cette facture en CSV (séparateur ,) avec les colonnes exactement : REF,CODE,DESIGNATION,QUANTITE,UNITE,PRIX_U,MONTANT_HT. Utilise la quantité corrigée si elle est écrite à la main.';

function poPaymentLabel(method?: PaymentMethod | 'credit'): string {
  if (!method) return '—';
  if (method === 'credit') return 'À crédit';
  return paymentMethodLabel(method);
}

export function SuppliersView({
  suppliers,
  purchaseOrders,
  products,
  productCategories,
  onSaveSupplier,
  onDeleteSupplier,
  onSavePurchaseOrder,
  onReceivePurchaseOrder,
  onDeletePurchaseOrder,
  onOpenLabel,
}: SuppliersViewProps) {
  const [tab, setTab] = useState<'bons' | 'fournisseurs'>('bons');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [supModal, setSupModal] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [deleteSupplierTarget, setDeleteSupplierTarget] = useState<Supplier | null>(null);
  const [deletePoTarget, setDeletePoTarget] = useState<PurchaseOrder | null>(null);
  const [poModal, setPoModal] = useState(false);

  const emptySupplierForm = (): Omit<Supplier, 'id'> => ({
    name: '',
    contactName: '',
    phone: '',
    email: '',
    city: '',
    country: '',
    specialty: '',
    leadTimeDays: 0,
    notes: '',
  });

  const [newSup, setNewSup] = useState<Omit<Supplier, 'id'>>(emptySupplierForm);

  // BL entry form state
  const [blSupplierId, setBlSupplierId] = useState('');
  const [addingSupInline, setAddingSupInline] = useState(false);
  const [inlineSupName, setInlineSupName] = useState('');
  const [inlineSupCity, setInlineSupCity] = useState('');
  const [blReference, setBlReference] = useState('');
  const [blDate, setBlDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [blPaymentMethod, setBlPaymentMethod] = useState<PaymentMethod | 'credit'>('especes');
  const [blRecordExpense, setBlRecordExpense] = useState(true);
  const [blReceiveNow, setBlReceiveNow] = useState(true);
  const [blNotes, setBlNotes] = useState('');
  const [blLines, setBlLines] = useState<DraftBlLine[]>([createEmptyLine()]);
  const [quickScan, setQuickScan] = useState('');
  const [quickPickId, setQuickPickId] = useState('');
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvFeedback, setCsvFeedback] = useState<{ text: string; tone: 'ok' | 'danger' } | null>(
    null
  );
  const [promptCopied, setPromptCopied] = useState(false);
  const [bulkMargin, setBulkMargin] = useState('');
  const csvFileRef = useRef<HTMLInputElement>(null);

  const allCategories = useMemo(
    () => Array.from(new Set([...productCategories, ...products.map((p) => p.category)])),
    [productCategories, products]
  );

  const openBlModal = (openImport = false) => {
    setBlSupplierId('');
    setAddingSupInline(false);
    setInlineSupName('');
    setInlineSupCity('');
    setBlReference('');
    setBlDate(new Date().toISOString().slice(0, 10));
    setBlPaymentMethod('especes');
    setBlRecordExpense(true);
    setBlReceiveNow(true);
    setBlNotes('');
    setBlLines([createEmptyLine()]);
    setQuickScan('');
    setQuickPickId('');
    setShowCsvPanel(openImport);
    setCsvText('');
    setCsvFeedback(null);
    setPromptCopied(false);
    setBulkMargin('');
    setPoModal(true);
  };

  const openNewSupplierModal = () => {
    setEditingSupplierId(null);
    setNewSup(emptySupplierForm());
    setSupModal(true);
  };

  const openEditSupplierModal = (sup: Supplier) => {
    setEditingSupplierId(sup.id);
    setNewSup({
      name: sup.name,
      contactName: sup.contactName || '',
      phone: sup.phone || '',
      email: sup.email || '',
      city: sup.city || '',
      country: sup.country || '',
      specialty: sup.specialty || '',
      leadTimeDays: sup.leadTimeDays || 0,
      notes: sup.notes || '',
    });
    setSupModal(true);
  };

  const handleSubmitSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newSup.name.trim();
    if (!trimmedName) return;
    onSaveSupplier({
      id: editingSupplierId || nextId('sup'),
      ...newSup,
      name: trimmedName,
      contactName: newSup.contactName.trim(),
      phone: newSup.phone.trim(),
      email: newSup.email.trim(),
      city: newSup.city.trim(),
      country: newSup.country.trim(),
      specialty: newSup.specialty.trim(),
      notes: newSup.notes.trim(),
    });
    setEditingSupplierId(null);
    setNewSup(emptySupplierForm());
    setSupModal(false);
  };

  const handleQuickCreateSupplier = () => {
    const trimmed = inlineSupName.trim();
    if (!trimmed) return;
    const created: Supplier = {
      id: nextId('sup'),
      name: trimmed,
      contactName: '',
      phone: '',
      email: '',
      city: inlineSupCity.trim(),
      country: '',
      specialty: '',
      leadTimeDays: 0,
      notes: '',
    };
    onSaveSupplier(created);
    setBlSupplierId(created.id);
    setInlineSupName('');
    setAddingSupInline(false);
  };

  const updateLine = (localId: string, patch: Partial<DraftBlLine>) => {
    setBlLines((prev) =>
      prev.map((line) => {
        if (line.localId !== localId) return line;
        const next = { ...line, ...patch };
        // Auto-link when typing/scanning an existing barcode or SKU
        if (patch.barcode !== undefined || patch.sku !== undefined) {
          const code = (patch.barcode ?? '').trim().toLowerCase();
          const sku = (patch.sku ?? '').trim().toLowerCase();
          const match = products.find(
            (p) =>
              (code && p.barcode.toLowerCase() === code) ||
              (sku && p.sku.toLowerCase() === sku)
          );
          if (match) {
            return {
              ...next,
              productId: match.id,
              sku: next.sku || match.sku,
              barcode: next.barcode || match.barcode,
              name: next.name || match.name,
              category: next.category || match.category,
              unit: next.unit || match.unit || 'PCS',
              unitCost: next.unitCost > 0 ? next.unitCost : match.purchasePrice,
              salePrice: next.salePrice > 0 ? next.salePrice : match.salePrice,
            };
          }
        }
        return next;
      })
    );
  };

  const addExistingProductLine = (prod: Product) => {
    setBlLines((prev) => {
      const existing = prev.find((l) => l.productId === prod.id);
      if (existing) {
        return prev.map((l) => (l.productId === prod.id ? { ...l, qty: l.qty + 1 } : l));
      }
      const newLine: DraftBlLine = {
        localId: nextId('bl'),
        productId: prod.id,
        sku: prod.sku,
        barcode: prod.barcode,
        name: prod.name,
        category: prod.category,
        unit: UNIT_OPTIONS.includes(prod.unit) ? prod.unit : 'PCS',
        qty: 1,
        unitCost: prod.purchasePrice,
        salePrice: prod.salePrice,
      };
      // Replace the single initial empty row if untouched
      if (prev.length === 1 && !prev[0].name && !prev[0].sku && !prev[0].barcode) {
        return [newLine];
      }
      return [...prev, newLine];
    });
  };

  const handleQuickScanSubmit = () => {
    const q = quickScan.trim().toLowerCase();
    if (!q) return;
    const match = products.find(
      (p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q
    );
    if (match) {
      addExistingProductLine(match);
    } else {
      const newLine: DraftBlLine = {
        ...createEmptyLine(),
        barcode: /^\d{6,}$/.test(quickScan.trim()) ? quickScan.trim() : '',
        sku: /^\d{6,}$/.test(quickScan.trim()) ? '' : quickScan.trim(),
      };
      setBlLines((prev) =>
        prev.length === 1 && !prev[0].name && !prev[0].sku && !prev[0].barcode
          ? [newLine]
          : [...prev, newLine]
      );
    }
    setQuickScan('');
  };

  const removeLine = (localId: string) => {
    setBlLines((prev) => {
      const next = prev.filter((l) => l.localId !== localId);
      return next.length === 0 ? [createEmptyLine()] : next;
    });
  };

  const applyCsvText = (raw: string) => {
    const result = parseSupplierInvoiceCsv(raw);
    if (result.error) {
      setCsvFeedback({ text: result.error, tone: 'danger' });
      return;
    }

    let matchedCount = 0;
    const importedLines: DraftBlLine[] = result.lines.map((row) => {
      const codeLower = row.barcode.toLowerCase();
      const skuLower = row.sku.toLowerCase();
      const match = products.find(
        (p) =>
          (codeLower && p.barcode.toLowerCase() === codeLower) ||
          (skuLower && p.sku.toLowerCase() === skuLower)
      );
      if (match) matchedCount += 1;
      const unitCandidate = UNIT_OPTIONS.includes(row.unit)
        ? row.unit
        : match && UNIT_OPTIONS.includes(match.unit)
          ? match.unit
          : 'PCS';
      return {
        localId: nextId('bl'),
        productId: match?.id,
        sku: row.sku || match?.sku || '',
        barcode: row.barcode || match?.barcode || '',
        name: row.name || match?.name || '',
        category: row.category || match?.category || '',
        unit: unitCandidate,
        qty: row.qty,
        unitCost: row.unitCost > 0 ? row.unitCost : match?.purchasePrice ?? 0,
        salePrice: row.salePrice > 0 ? row.salePrice : match?.salePrice ?? 0,
      };
    });

    setBlLines((prev) => {
      const isUntouched =
        prev.length === 1 && !prev[0].name && !prev[0].sku && !prev[0].barcode;
      return isUntouched ? importedLines : [...prev, ...importedLines];
    });
    const newCount = importedLines.length - matchedCount;
    const extraSkipped = result.skipped > 0 ? ` · ${result.skipped} ligne(s) ignorée(s)` : '';
    setCsvFeedback({
      text: `${importedLines.length} article${importedLines.length > 1 ? 's' : ''} importé${importedLines.length > 1 ? 's' : ''} (${matchedCount} existant${matchedCount > 1 ? 's' : ''}, ${newCount} nouveau${newCount > 1 ? 'x' : ''})${extraSkipped}. Vérifiez puis saisissez les prix de vente.`,
      tone: 'ok',
    });
    setCsvText('');
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      applyCsvText(String(reader.result ?? ''));
    };
    reader.onerror = () => {
      setCsvFeedback({ text: 'Impossible de lire ce fichier.', tone: 'danger' });
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleCopyPrompt = () => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(AI_INVOICE_PROMPT).then(() => {
        setPromptCopied(true);
        window.setTimeout(() => setPromptCopied(false), 2000);
      });
    }
  };

  const handleApplyBulkMargin = () => {
    const pct = Number(bulkMargin.replace(',', '.'));
    if (!Number.isFinite(pct) || pct <= 0) return;
    setBlLines((prev) =>
      prev.map((line) => {
        if (line.unitCost <= 0 || line.salePrice > 0) return line;
        const computed = Math.round((line.unitCost * (1 + pct / 100)) / 10) * 10;
        return { ...line, salePrice: computed };
      })
    );
    setBulkMargin('');
  };

  const validLines = blLines.filter((l) => l.name.trim().length > 0 && l.qty > 0);
  const blTotalCost = validLines.reduce((a, l) => a + l.qty * l.unitCost, 0);
  const blTotalSale = validLines.reduce((a, l) => a + l.qty * l.salePrice, 0);
  const blMarginValue = blTotalSale - blTotalCost;
  const blNewCount = validLines.filter((l) => !l.productId).length;

  const blConflicts = useMemo(() => {
    const skuCount = new Map<string, number>();
    const barcodeCount = new Map<string, number>();
    for (const l of blLines) {
      const sk = l.sku.trim().toLowerCase();
      const bk = l.barcode.trim().toLowerCase();
      if (sk) skuCount.set(sk, (skuCount.get(sk) ?? 0) + 1);
      if (bk) barcodeCount.set(bk, (barcodeCount.get(bk) ?? 0) + 1);
    }
    const lineErrors = new Map<string, { sku?: string; barcode?: string }>();
    const summaryLabels: string[] = [];
    for (const l of blLines) {
      const sk = l.sku.trim().toLowerCase();
      const bk = l.barcode.trim().toLowerCase();
      const err: { sku?: string; barcode?: string } = {};
      if (sk) {
        if ((skuCount.get(sk) ?? 0) > 1) {
          err.sku = 'Doublon dans ce BL';
          summaryLabels.push(`réf. ${l.sku.trim()}`);
        } else if (!l.productId) {
          const hit = products.find((p) => p.sku.trim().toLowerCase() === sk);
          if (hit) {
            err.sku = `Déjà utilisée par « ${hit.name} »`;
            summaryLabels.push(`réf. ${l.sku.trim()}`);
          }
        }
      }
      if (bk) {
        if ((barcodeCount.get(bk) ?? 0) > 1) {
          err.barcode = 'Doublon dans ce BL';
          summaryLabels.push(`code ${l.barcode.trim()}`);
        } else if (!l.productId) {
          const hit = products.find((p) => p.barcode.trim().toLowerCase() === bk);
          if (hit) {
            err.barcode = `Déjà utilisé par « ${hit.name} »`;
            summaryLabels.push(`code ${l.barcode.trim()}`);
          }
        }
      }
      if (err.sku || err.barcode) {
        lineErrors.set(l.localId, err);
      }
    }
    return {
      lineErrors,
      uniqueLabels: Array.from(new Set(summaryLabels)),
      hasConflicts: lineErrors.size > 0,
    };
  }, [blLines, products]);

  const handleSubmitBl = (e: React.FormEvent) => {
    e.preventDefault();
    const sup = suppliers.find((s) => s.id === blSupplierId);
    if (!sup || validLines.length === 0 || blConflicts.hasConflicts) return;

    const items: PurchaseOrderItem[] = validLines.map((l) => ({
      productId: l.productId,
      sku: l.sku.trim(),
      barcode: l.barcode.trim() || undefined,
      name: l.name.trim(),
      category: l.category || allCategories[0] || 'Divers',
      unit: l.unit || 'PCS',
      qty: Math.max(1, l.qty),
      unitCost: Math.max(0, l.unitCost),
      salePrice: Math.max(0, l.salePrice),
      isNewProduct: !l.productId,
    }));

    const po: PurchaseOrder = {
      id: nextId('po'),
      reference:
        blReference.trim() ||
        `BL-${new Date().getFullYear()}-${String(purchaseOrders.length + 22).padStart(3, '0')}`,
      date: new Date(`${blDate}T12:00:00`).toISOString(),
      expectedDate: blDate,
      supplierId: sup.id,
      supplierName: sup.name,
      items,
      totalCost: blTotalCost,
      paymentMethod: blPaymentMethod,
      recordedAsExpense: blReceiveNow ? blRecordExpense : false,
      status: blReceiveNow ? 'recu' : 'brouillon',
      notes: blNotes.trim(),
    };

    onSavePurchaseOrder(po, blReceiveNow);
    setPoModal(false);
    setTab('bons');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Fournisseurs & Bons d’achat
          </h1>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {suppliers.length} fournisseurs · {purchaseOrders.length} bons saisis ·{' '}
            {purchaseOrders.filter((p) => p.status !== 'recu').length} en attente de mise en stock
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openBlModal(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-accent-text" />
            Importer CSV
          </button>
          <button
            type="button"
            onClick={openNewSupplierModal}
            className="rounded-md border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
          >
            Nouveau fournisseur
          </button>
          <button
            type="button"
            onClick={() => openBlModal(false)}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Saisir un bon d’achat (BL)
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setTab('bons')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'bons'
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Bons d’achat / BL ({purchaseOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('fournisseurs')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'fournisseurs'
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Annuaire ({suppliers.length})
          </button>
        </div>
        {tab === 'fournisseurs' && (
          <ViewModeToggle value={viewMode} onChange={setViewMode} modes={['grid', 'list']} />
        )}
      </div>

      {tab === 'fournisseurs' ? (
        viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {suppliers.map((sup) => {
              const totalOrdered = purchaseOrders
                .filter((po) => po.supplierId === sup.id)
                .reduce((a, po) => a + po.totalCost, 0);
              const refsCount = products.filter((p) => p.supplierId === sup.id).length;
              return (
                <div key={sup.id} className="rounded-lg border border-line bg-surface p-5">
                  <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">{sup.name}</h2>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {[sup.city, sup.country].filter(Boolean).join(', ') || '—'}
                        {sup.leadTimeDays > 0 ? ` · Délai moyen ${sup.leadTimeDays} j` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="mr-1 font-mono text-xs text-ink-muted tabular-nums">
                        {refsCount} réf.
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditSupplierModal(sup)}
                        title="Modifier ce fournisseur"
                        aria-label={`Modifier ${sup.name}`}
                        className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteSupplierTarget(sup)}
                        title="Supprimer ce fournisseur"
                        aria-label={`Supprimer ${sup.name}`}
                        className="rounded p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1.5 text-xs">
                    {sup.specialty && <div className="text-ink">{sup.specialty}</div>}
                    <div className="text-ink-muted">
                      {sup.contactName ? `Contact : ${sup.contactName} · ` : ''}
                      <span className="font-mono tabular-nums">
                        {formatPhone(sup.phone) || '—'}
                      </span>
                    </div>
                    {sup.email && <div className="text-ink-subtle">{sup.email}</div>}
                    {sup.notes && <div className="pt-1 text-[11px] text-ink-subtle">{sup.notes}</div>}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                    <span className="text-ink-muted">Total achats enregistrés</span>
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {formatDZD(totalOrdered)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-canvas text-ink-muted">
                    <th className="px-5 py-3 font-medium">Fournisseur</th>
                    <th className="px-3 py-3 font-medium">Contact</th>
                    <th className="px-3 py-3 font-medium">Ville · Pays</th>
                    <th className="px-3 py-3 text-right font-medium">Délai</th>
                    <th className="px-3 py-3 text-right font-medium">Volume</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {suppliers.map((sup) => {
                    const totalOrdered = purchaseOrders
                      .filter((po) => po.supplierId === sup.id)
                      .reduce((a, po) => a + po.totalCost, 0);
                    return (
                      <tr key={sup.id} className="hover:bg-surface-muted/60">
                        <td className="px-5 py-3">
                          <div className="font-medium text-ink">{sup.name}</div>
                          <div className="text-[11px] text-ink-subtle">{sup.specialty}</div>
                        </td>
                        <td className="px-3 py-3 text-ink-muted">
                          <div>{sup.contactName || '—'}</div>
                          <div className="font-mono text-[11px] text-ink-subtle tabular-nums">
                            {formatPhone(sup.phone)}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-ink-muted">
                          {[sup.city, sup.country].filter(Boolean).join(', ') || '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-ink-muted tabular-nums">
                          {sup.leadTimeDays > 0 ? `${sup.leadTimeDays} j` : '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                          {formatDZD(totalOrdered)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditSupplierModal(sup)}
                              title="Modifier ce fournisseur"
                              aria-label={`Modifier ${sup.name}`}
                              className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteSupplierTarget(sup)}
                              title="Supprimer ce fournisseur"
                              aria-label={`Supprimer ${sup.name}`}
                              className="rounded p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {purchaseOrders.length === 0 ? (
            <div className="rounded-lg border border-line bg-surface p-10 text-center">
              <p className="text-sm font-medium text-ink">Aucun bon d’achat saisi</p>
              <button
                type="button"
                onClick={() => openBlModal(false)}
                className="mt-3 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
              >
                Saisir un premier bon (BL)
              </button>
            </div>
          ) : (
            purchaseOrders.map((po) => {
              const firstLinkedProduct = po.items
                .map((i) => products.find((p) => p.id === i.productId))
                .find((p): p is Product => Boolean(p));
              return (
                <div key={po.id} className="rounded-lg border border-line bg-surface overflow-hidden">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-ink">{po.reference}</span>
                        <span aria-hidden="true" className="text-line-strong">·</span>
                        <span className="font-semibold text-ink">{po.supplierName}</span>
                        <span aria-hidden="true" className="text-line-strong">·</span>
                        <span className={`font-medium ${purchaseOrderStatusTone(po.status)}`}>
                          {purchaseOrderStatusLabel(po.status)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-ink-muted">
                        Date {formatDateShort(po.date)} · Règlement : {poPaymentLabel(po.paymentMethod)}
                        {po.recordedAsExpense ? ' · Comptabilisé en dépense' : ''}
                        {po.notes ? ` · ${po.notes}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {firstLinkedProduct && (
                        <button
                          type="button"
                          onClick={() => onOpenLabel(firstLinkedProduct)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap"
                        >
                          <Tag className="h-3.5 w-3.5 text-accent-text" />
                          Étiquettes
                        </button>
                      )}
                      {po.status !== 'recu' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setDeletePoTarget(po)}
                            title="Supprimer ce brouillon de bon d’achat"
                            aria-label={`Supprimer le bon ${po.reference}`}
                            className="inline-flex items-center gap-1 rounded-md border border-danger/35 px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Supprimer
                          </button>
                          <button
                            type="button"
                            onClick={() => onReceivePurchaseOrder(po.id)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Entrer en stock
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-line bg-canvas text-ink-subtle text-[11px]">
                          <th className="px-5 py-2 font-medium">Réf.</th>
                          <th className="px-3 py-2 font-medium">Code-barres</th>
                          <th className="px-3 py-2 font-medium">Désignation</th>
                          <th className="px-3 py-2 text-right font-medium">Qté</th>
                          <th className="px-3 py-2 text-right font-medium">Prix achat U</th>
                          <th className="px-3 py-2 text-right font-medium">Prix vente U</th>
                          <th className="px-5 py-2 text-right font-medium">Montant</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {po.items.map((item, idx) => (
                          <tr key={`${po.id}-${item.sku || idx}`} className="hover:bg-surface-muted/40">
                            <td className="px-5 py-2 font-mono text-[11px] text-ink-muted">
                              {item.sku || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-ink-subtle tabular-nums">
                              {item.barcode || '—'}
                            </td>
                            <td className="px-3 py-2 text-ink font-medium">
                              {item.name}
                              {item.isNewProduct && (
                                <span className="ml-2 text-[10px] font-normal text-accent-text">
                                  (nouveau)
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-ink tabular-nums whitespace-nowrap">
                              {item.qty} {item.unit || 'PCS'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-ink-muted tabular-nums whitespace-nowrap">
                              {formatDZD(item.unitCost)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-ok tabular-nums whitespace-nowrap">
                              {item.salePrice ? formatDZD(item.salePrice) : '—'}
                            </td>
                            <td className="px-5 py-2 text-right font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
                              {formatDZD(item.qty * item.unitCost)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-6 border-t border-line bg-canvas px-5 py-2.5 text-xs tabular-nums">
                    <span className="text-ink-muted">
                      {po.items.reduce((a, i) => a + i.qty, 0)} unité(s)
                    </span>
                    <span className="font-semibold text-ink">
                      Total achat :{' '}
                      <span className="font-mono text-sm">{formatDZD(po.totalCost)}</span>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Create / Edit Supplier Modal */}
      <Modal
        open={supModal}
        onClose={() => {
          setSupModal(false);
          setEditingSupplierId(null);
        }}
        title={editingSupplierId ? 'Modifier le fournisseur' : 'Ajouter un fournisseur'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmitSupplier} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-ink">
                Raison sociale *
              </label>
              <input
                required
                type="text"
                value={newSup.name}
                onChange={(e) => setNewSup({ ...newSup, name: e.target.value })}
                placeholder="Ex. EURL Alpha Décoration"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Interlocuteur</label>
              <input
                type="text"
                value={newSup.contactName}
                onChange={(e) => setNewSup({ ...newSup, contactName: e.target.value })}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Téléphone</label>
              <input
                type="text"
                inputMode="tel"
                value={formatPhone(newSup.phone)}
                onChange={(e) => setNewSup({ ...newSup, phone: formatPhone(e.target.value) })}
                placeholder="Ex. 05 50 12 34 56"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Ville</label>
              <input
                type="text"
                value={newSup.city}
                onChange={(e) => setNewSup({ ...newSup, city: e.target.value })}
                placeholder="Ex. El Eulma"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Pays</label>
              <input
                type="text"
                value={newSup.country}
                onChange={(e) => setNewSup({ ...newSup, country: e.target.value })}
                placeholder="Ex. Algérie"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-ink">Spécialité</label>
              <input
                type="text"
                value={newSup.specialty}
                onChange={(e) => setNewSup({ ...newSup, specialty: e.target.value })}
                placeholder="Ex. Vases, coffrets, petit mobilier, luminaires…"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">E-mail</label>
              <input
                type="email"
                value={newSup.email}
                onChange={(e) => setNewSup({ ...newSup, email: e.target.value })}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Délai moyen (jours)
              </label>
              <input
                type="number"
                min={0}
                value={newSup.leadTimeDays || ''}
                onChange={(e) =>
                  setNewSup({ ...newSup, leadTimeDays: Number(e.target.value) || 0 })
                }
                placeholder="Ex. 3"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle"
              />
              <p className="mt-1 text-[10px] text-ink-subtle">
                Optionnel — utile uniquement si le fournisseur livre après commande.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-ink">Notes</label>
              <textarea
                rows={2}
                value={newSup.notes}
                onChange={(e) => setNewSup({ ...newSup, notes: e.target.value })}
                placeholder="Ex. Adresse, conditions de règlement, horaires…"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <div>
              {editingSupplierId && (
                <button
                  type="button"
                  onClick={() => {
                    const target = suppliers.find((s) => s.id === editingSupplierId) ?? null;
                    setSupModal(false);
                    setEditingSupplierId(null);
                    setDeleteSupplierTarget(target);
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
                  setSupModal(false);
                  setEditingSupplierId(null);
                }}
                className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
              >
                {editingSupplierId ? 'Enregistrer' : 'Ajouter'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* New Supplier Purchase Slip (BL) Modal */}
      <Modal
        open={poModal}
        onClose={() => setPoModal(false)}
        title="Saisir un bon d’achat (BL fournisseur)"
        subtitle="Recopiez directement les lignes de votre bon papier (ex. El Eulma) : les nouveaux articles seront créés automatiquement et les existants seront réapprovisionnés."
        maxWidthClass="max-w-6xl"
      >
        <form onSubmit={handleSubmitBl} className="space-y-4">
          {/* Header fields mirroring the paper BL */}
          <div className="grid grid-cols-1 gap-3.5 rounded-md border border-line bg-canvas p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-ink">Fournisseur *</label>
              {!addingSupInline ? (
                <div className="flex gap-1.5">
                  <select
                    required
                    value={blSupplierId}
                    onChange={(e) => setBlSupplierId(e.target.value)}
                    className="flex-1 rounded-md border border-line bg-surface px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Choisir un fournisseur…</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.city})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setAddingSupInline(true)}
                    title="Ajouter un nouveau fournisseur"
                    className="rounded-md border border-line bg-surface px-2.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  <input
                    type="text"
                    value={inlineSupName}
                    onChange={(e) => setInlineSupName(e.target.value)}
                    placeholder="Nom fournisseur (ex. Alpha Décor)"
                    className="min-w-[150px] flex-1 rounded-md border border-line bg-surface px-2.5 py-2 text-xs text-ink placeholder:text-ink-subtle"
                  />
                  <input
                    type="text"
                    value={inlineSupCity}
                    onChange={(e) => setInlineSupCity(e.target.value)}
                    placeholder="Ville"
                    className="w-24 rounded-md border border-line bg-surface px-2.5 py-2 text-xs text-ink placeholder:text-ink-subtle"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateSupplier}
                    className="rounded-md bg-accent px-2.5 py-2 text-xs font-medium text-white"
                  >
                    OK
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingSupInline(false)}
                    className="rounded-md border border-line px-2 py-2 text-xs text-ink-muted"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">N° du bon (BL)</label>
              <input
                type="text"
                value={blReference}
                onChange={(e) => setBlReference(e.target.value)}
                placeholder="Ex. BL24/25670"
                className="w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink placeholder:font-sans placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Date du bon</label>
              <input
                type="date"
                value={blDate}
                onChange={(e) => setBlDate(e.target.value)}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-ink">Mode de règlement</label>
              <select
                value={blPaymentMethod}
                onChange={(e) => {
                  const val = e.target.value as PaymentMethod | 'credit';
                  setBlPaymentMethod(val);
                  if (val === 'credit') setBlRecordExpense(false);
                  else setBlRecordExpense(true);
                }}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="especes">Espèces (payé comptant)</option>
                <option value="virement">Virement bancaire / CCP</option>
                <option value="carte">Carte CIB / Edahabia</option>
                <option value="cheque">Chèque</option>
                <option value="credit">À crédit (non encore payé)</option>
              </select>
            </div>
            <div className="flex items-end lg:col-span-2">
              <label className="flex items-center gap-2 pb-2 text-xs text-ink-muted">
                <input
                  type="checkbox"
                  checked={blRecordExpense}
                  disabled={!blReceiveNow}
                  onChange={(e) => setBlRecordExpense(e.target.checked)}
                  className="rounded border-line accent-accent"
                />
                Enregistrer aussi le total dans les dépenses comptables
              </label>
            </div>
          </div>

          {/* Quick add existing product / barcode scanner */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-accent-text" />
              <input
                type="text"
                value={quickScan}
                onChange={(e) => setQuickScan(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleQuickScanSubmit();
                  }
                }}
                placeholder="Scanner un code-barres…"
                className="w-full rounded-md border border-accent/50 bg-canvas py-1.5 pl-8 pr-3 font-mono text-xs text-ink placeholder:font-sans placeholder:text-ink-subtle"
              />
            </div>
            <select
              value={quickPickId}
              onChange={(e) => {
                const id = e.target.value;
                setQuickPickId('');
                const found = products.find((p) => p.id === id);
                if (found) addExistingProductLine(found);
              }}
              className="min-w-[220px] flex-1 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-ink"
            >
              <option value="">+ Ajouter un article déjà en stock…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku} · stock {p.stock})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setShowCsvPanel((v) => !v);
                setCsvFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                showCsvPanel
                  ? 'border-accent bg-accent-soft text-accent-text'
                  : 'border-line-strong bg-surface text-ink hover:bg-surface-muted'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Importer CSV / coller
            </button>
            <button
              type="button"
              onClick={() => setBlLines((prev) => [...prev, createEmptyLine()])}
              className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvelle ligne
            </button>
          </div>

          {showCsvPanel && (
            <div className="space-y-3 rounded-md border border-accent/40 bg-canvas p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-ink">
                    Importer une facture convertie en CSV (hors ligne)
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    Compatible séparateur virgule (,), point-virgule (;) ou copier-coller depuis
                    Excel (colonnes : REF, CODE, DESIGNATION, QUANTITE, UNITE, PRIX_U).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink hover:bg-surface-muted"
                  >
                    {promptCopied ? (
                      <>
                        <Check className="h-3 w-3 text-ok" />
                        Modèle copié
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copier le prompt
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => csvFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[11px] font-medium text-white hover:bg-accent-hover"
                  >
                    <Upload className="h-3 w-3" />
                    Choisir un fichier .csv
                  </button>
                  <input
                    ref={csvFileRef}
                    type="file"
                    accept=".csv,.txt,.tsv,text/csv,text/plain"
                    onChange={handleCsvFileChange}
                    className="hidden"
                  />
                </div>
              </div>

              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'REF,CODE,DESIGNATION,QUANTITE,UNITE,PRIX_U\nE1010006,692001001454,VASE D3,3,PCS,2500'}
                className="w-full rounded-md border border-line bg-surface p-2.5 font-mono text-[11px] text-ink placeholder:text-ink-subtle"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-ink-muted">
                    Marge auto sur les prix de vente vides (%) :
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={bulkMargin}
                    onChange={(e) => setBulkMargin(e.target.value)}
                    placeholder="Ex. 30"
                    className="w-20 rounded border border-line bg-surface px-2 py-1 text-right font-mono text-[11px] text-ink placeholder:font-sans placeholder:text-ink-subtle tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleApplyBulkMargin}
                    disabled={!bulkMargin}
                    className="rounded-md border border-line-strong bg-surface px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted disabled:opacity-45"
                  >
                    Appliquer
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => applyCsvText(csvText)}
                  disabled={!csvText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-45"
                >
                  Importer le texte collé
                </button>
              </div>

              {csvFeedback && (
                <p
                  className={`text-[11px] font-medium ${
                    csvFeedback.tone === 'ok' ? 'text-ok' : 'text-danger'
                  }`}
                >
                  {csvFeedback.text}
                </p>
              )}
            </div>
          )}

          {/* Paper BL table */}
          <div className="overflow-x-auto rounded-md border border-line bg-surface">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas text-[11px] font-medium text-ink-muted">
                  <th className="w-28 px-2.5 py-2.5">REF</th>
                  <th className="w-32 px-2 py-2.5">CODE (barres)</th>
                  <th className="min-w-[170px] px-2 py-2.5">DÉSIGNATION *</th>
                  <th className="w-36 px-2 py-2.5">Catégorie</th>
                  <th className="w-16 px-2 py-2.5 text-right">Qté *</th>
                  <th className="w-20 px-2 py-2.5">Unité</th>
                  <th className="w-28 px-2 py-2.5 text-right">Prix achat U</th>
                  <th className="w-28 px-2 py-2.5 text-right">Prix vente U</th>
                  <th className="w-24 px-2 py-2.5 text-right">Montant</th>
                  <th className="w-9 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {blLines.map((line) => {
                  const matchedProd = line.productId
                    ? products.find((p) => p.id === line.productId)
                    : undefined;
                  const marginPct = computeMarginPercent(line.unitCost, line.salePrice);
                  const lineErr = blConflicts.lineErrors.get(line.localId);
                  return (
                    <tr key={line.localId} className="align-top">
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={line.sku}
                          onChange={(e) => updateLine(line.localId, { sku: e.target.value })}
                          placeholder="Auto"
                          aria-label="Référence article"
                          className={`w-full rounded border bg-canvas px-2 py-1.5 font-mono text-[11px] text-ink placeholder:font-sans placeholder:text-ink-subtle ${
                            lineErr?.sku ? 'border-danger' : 'border-line'
                          }`}
                        />
                        {lineErr?.sku && (
                          <div className="mt-0.5 text-[10px] font-medium text-danger leading-tight">
                            {lineErr.sku}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={line.barcode}
                          onChange={(e) => updateLine(line.localId, { barcode: e.target.value })}
                          placeholder="Scan ou auto"
                          aria-label="Code-barres article"
                          className={`w-full rounded border bg-canvas px-2 py-1.5 font-mono text-[11px] text-ink placeholder:font-sans placeholder:text-ink-subtle ${
                            lineErr?.barcode ? 'border-danger' : 'border-line'
                          }`}
                        />
                        {lineErr?.barcode && (
                          <div className="mt-0.5 text-[10px] font-medium text-danger leading-tight">
                            {lineErr.barcode}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={line.name}
                          onChange={(e) => updateLine(line.localId, { name: e.target.value })}
                          placeholder="Ex. Vase, Coffret…"
                          aria-label="Désignation article"
                          className="w-full rounded border border-line bg-canvas px-2 py-1.5 text-xs text-ink placeholder:text-ink-subtle"
                        />
                        <div className="mt-1 flex items-center gap-2 text-[10px]">
                          {matchedProd ? (
                            <>
                              <span className="text-ok">
                                Existant · stock {matchedProd.stock} → {matchedProd.stock + line.qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateLine(line.localId, { productId: undefined })}
                                className="text-ink-subtle hover:text-ink hover:underline"
                              >
                                Détacher
                              </button>
                            </>
                          ) : (
                            <span className="text-accent-text">
                              Nouvel article (créé au stock)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={line.category}
                          onChange={(e) => updateLine(line.localId, { category: e.target.value })}
                          aria-label="Catégorie article"
                          className="w-full rounded border border-line bg-canvas px-1.5 py-1.5 text-[11px] text-ink"
                        >
                          <option value="">Choisir…</option>
                          {allCategories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={1}
                          value={line.qty}
                          onChange={(e) =>
                            updateLine(line.localId, { qty: Math.max(1, Number(e.target.value) || 1) })
                          }
                          aria-label="Quantité"
                          className="w-full rounded border border-line bg-canvas px-2 py-1.5 text-right font-mono text-xs text-ink tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={line.unit}
                          onChange={(e) => updateLine(line.localId, { unit: e.target.value })}
                          aria-label="Unité"
                          className="w-full rounded border border-line bg-canvas px-1.5 py-1.5 text-[11px] text-ink"
                        >
                          {UNIT_OPTIONS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={0}
                          value={line.unitCost || ''}
                          onChange={(e) =>
                            updateLine(line.localId, { unitCost: Math.max(0, Number(e.target.value) || 0) })
                          }
                          placeholder="0"
                          aria-label="Prix d’achat unitaire"
                          className="w-full rounded border border-line bg-canvas px-2 py-1.5 text-right font-mono text-xs text-ink tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={0}
                          value={line.salePrice || ''}
                          onChange={(e) =>
                            updateLine(line.localId, { salePrice: Math.max(0, Number(e.target.value) || 0) })
                          }
                          placeholder="Optionnel"
                          aria-label="Prix de vente unitaire"
                          className="w-full rounded border border-line bg-canvas px-2 py-1.5 text-right font-mono text-xs text-ink placeholder:font-sans placeholder:text-ink-subtle tabular-nums"
                        />
                        {line.salePrice > 0 && line.unitCost > 0 && (
                          <div
                            className={`mt-1 text-right font-mono text-[10px] tabular-nums ${
                              marginPct >= 0 ? 'text-ok' : 'text-danger'
                            }`}
                          >
                            Marge {marginPct}%
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-3 text-right font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
                        {formatDZD(line.qty * line.unitCost)}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeLine(line.localId)}
                          aria-label="Supprimer cette ligne"
                          className="rounded p-1.5 text-ink-subtle hover:bg-surface-muted hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Notes / remarques</label>
              <input
                type="text"
                value={blNotes}
                onChange={(e) => setBlNotes(e.target.value)}
                placeholder="Ex. Transport, remise grossiste, état des cartons…"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 pb-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={blReceiveNow}
                  onChange={(e) => setBlReceiveNow(e.target.checked)}
                  className="rounded border-line accent-accent"
                />
                Entrer immédiatement en stock
                {blNewCount > 0 ? ` (${blNewCount} nouveau${blNewCount > 1 ? 'x' : ''} article${blNewCount > 1 ? 's' : ''})` : ''}
              </label>
            </div>
          </div>

          {blConflicts.hasConflicts && (
            <div className="flex items-center gap-2 rounded-md border border-danger/35 bg-danger-soft px-3 py-2 text-xs text-danger">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Doublon détecté ({blConflicts.uniqueLabels.slice(0, 4).join(', ')}
                {blConflicts.uniqueLabels.length > 4 ? '…' : ''}) — corrigez les champs en rouge
                avant de valider le bon d’achat.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
            <div className="flex flex-wrap items-center gap-5 text-xs tabular-nums">
              <div>
                <span className="text-ink-muted">Total achat (BL) : </span>
                <span className="font-mono text-base font-semibold text-ink">
                  {formatDZD(blTotalCost)}
                </span>
              </div>
              {blTotalSale > 0 && (
                <>
                  <div>
                    <span className="text-ink-muted">Valeur vente : </span>
                    <span className="font-mono font-semibold text-ok">
                      {formatDZD(blTotalSale)}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted">Marge estimée : </span>
                    <span
                      className={`font-mono font-semibold ${
                        blMarginValue >= 0 ? 'text-accent-text' : 'text-danger'
                      }`}
                    >
                      {formatDZD(blMarginValue)}
                    </span>
                  </div>
                </>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPoModal(false)}
                className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!blSupplierId || validLines.length === 0 || blConflicts.hasConflicts}
                className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-45"
              >
                {blReceiveNow ? 'Enregistrer & entrer en stock' : 'Enregistrer en brouillon'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteSupplierTarget)}
        title="Supprimer le fournisseur"
        itemLabel={deleteSupplierTarget?.name ?? ''}
        warning={(() => {
          if (!deleteSupplierTarget) return undefined;
          const pCount = products.filter((p) => p.supplierId === deleteSupplierTarget.id).length;
          const poCount = purchaseOrders.filter(
            (po) => po.supplierId === deleteSupplierTarget.id
          ).length;
          const parts: string[] = [];
          if (pCount > 0) parts.push(`${pCount} article(s)`);
          if (poCount > 0) parts.push(`${poCount} bon(s) d’achat`);
          if (parts.length === 0) return undefined;
          return `Ce fournisseur est associé à ${parts.join(' et ')}. L’historique des bons d’achat restera intact et le champ fournisseur sera vidé sur les fiches articles.`;
        })()}
        onCancel={() => setDeleteSupplierTarget(null)}
        onConfirm={() => {
          if (deleteSupplierTarget) {
            onDeleteSupplier(deleteSupplierTarget.id);
            setDeleteSupplierTarget(null);
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(deletePoTarget)}
        title="Supprimer le bon d’achat (brouillon)"
        itemLabel={deletePoTarget ? `${deletePoTarget.reference} — ${deletePoTarget.supplierName}` : ''}
        warning="Ce bon n’a pas encore été entré en stock : aucune quantité ni dépense ne sera modifiée."
        onCancel={() => setDeletePoTarget(null)}
        onConfirm={() => {
          if (deletePoTarget) {
            onDeletePurchaseOrder(deletePoTarget.id);
            setDeletePoTarget(null);
          }
        }}
      />
    </div>
  );
}
