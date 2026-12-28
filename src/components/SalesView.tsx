import { useMemo, useState } from 'react';
import {
  CornerDownLeft,
  Download,
  Eye,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
} from 'lucide-react';
import type {
  NavSection,
  PaymentMethod,
  ReturnItem,
  ReturnResolution,
  Sale,
  SaleReturn,
  UserRole,
} from '../types';
import {
  exportToCsv,
  formatDateTime,
  formatDZD,
  nextId,
  paymentMethodLabel,
} from '../utils/format';
import { Modal } from './Modal';
import { ViewModeToggle, type ViewMode } from './ViewModeToggle';

type PeriodFilter = 'today' | '7d' | 'month' | 'all';

interface SalesViewProps {
  sales: Sale[];
  returns: SaleReturn[];
  role: UserRole;
  onPrintReceipt: (sale: Sale) => void;
  onPrintReturnReceipt: (saleReturn: SaleReturn) => void;
  onCreateReturn: (saleReturn: SaleReturn) => void;
  onCancelSale: (saleId: string) => void;
  onNavigate: (section: NavSection) => void;
}

function resolutionLabel(resolution: ReturnResolution): string {
  switch (resolution) {
    case 'remboursement':
      return 'Remboursement';
    case 'avoir':
      return 'Avoir client';
    case 'echange':
      return 'Échange';
  }
}

export function SalesView({
  sales,
  returns,
  role,
  onPrintReceipt,
  onPrintReturnReceipt,
  onCreateReturn,
  onCancelSale,
  onNavigate,
}: SalesViewProps) {
  const [sectionTab, setSectionTab] = useState<'tickets' | 'retours'>('tickets');
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [methodFilter, setMethodFilter] = useState<'tous' | PaymentMethod>('tous');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Return modal state
  const [returnSourceSale, setReturnSourceSale] = useState<Sale | null>(null);
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [returnRestock, setReturnRestock] = useState<Record<string, boolean>>({});
  const [returnResolution, setReturnResolution] = useState<ReturnResolution>('echange');
  const [returnMethod, setReturnMethod] = useState<PaymentMethod>('especes');
  const [returnReason, setReturnReason] = useState('');
  const [returnPrompt, setReturnPrompt] = useState<SaleReturn | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);

  const returnsBySale = useMemo(() => {
    const map = new Map<string, SaleReturn[]>();
    returns.forEach((ret) => {
      const list = map.get(ret.saleId) ?? [];
      list.push(ret);
      map.set(ret.saleId, list);
    });
    return map;
  }, [returns]);

  const getReturnedQtyForItem = (saleId: string, productId: string): number => {
    const list = returnsBySale.get(saleId) ?? [];
    return list.reduce(
      (sum, ret) =>
        sum +
        ret.items
          .filter((i) => i.productId === productId)
          .reduce((a, i) => a + i.qty, 0),
      0
    );
  };

  const getSaleReturnState = (sale: Sale): 'none' | 'partial' | 'full' => {
    const list = returnsBySale.get(sale.id);
    if (!list || list.length === 0) return 'none';
    const soldQty = sale.items.reduce((acc, i) => acc + i.qty, 0);
    const returnedQty = list.reduce(
      (acc, ret) => acc + ret.items.reduce((a, i) => a + i.qty, 0),
      0
    );
    if (returnedQty >= soldQty) return 'full';
    return 'partial';
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    return sales.filter((s) => {
      const dateStr = s.date.slice(0, 10);
      let periodOk = true;
      if (period === 'today') {
        periodOk = dateStr === todayStr;
      } else if (period === '7d') {
        const ts = new Date(s.date).getTime();
        periodOk = !Number.isNaN(ts) && now - ts <= sevenDaysMs;
      } else if (period === 'month') {
        periodOk = dateStr.startsWith(monthStr);
      }

      const methodOk = methodFilter === 'tous' || s.paymentMethod === methodFilter;
      const qOk =
        !q ||
        s.receiptNumber.toLowerCase().includes(q) ||
        s.clientName.toLowerCase().includes(q) ||
        s.cashier.toLowerCase().includes(q) ||
        (s.note ?? '').toLowerCase().includes(q) ||
        s.items.some(
          (i) => i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)
        );

      return periodOk && methodOk && qOk;
    });
  }, [sales, period, methodFilter, search, todayStr, monthStr]);

  const filteredReturns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return returns.filter((ret) => {
      if (!q) return true;
      return (
        ret.returnNumber.toLowerCase().includes(q) ||
        ret.receiptNumber.toLowerCase().includes(q) ||
        ret.clientName.toLowerCase().includes(q) ||
        ret.reason.toLowerCase().includes(q) ||
        ret.items.some(
          (i) => i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)
        )
      );
    });
  }, [returns, search]);

  const totalRevenue = filtered.reduce((acc, s) => acc + s.total, 0);
  const totalItems = filtered.reduce(
    (acc, s) => acc + s.items.reduce((sum, i) => sum + i.qty, 0),
    0
  );
  const totalDiscounts = filtered.reduce((acc, s) => acc + s.discountAmount, 0);
  const avgBasket = filtered.length > 0 ? Math.round(totalRevenue / filtered.length) : 0;

  const todayCount = sales.filter((s) => s.date.slice(0, 10) === todayStr).length;

  const handleExport = () => {
    if (sectionTab === 'retours') {
      exportToCsv(
        `decor-home-retours-${todayStr}.csv`,
        ['Date', 'N° Retour', 'Ticket origine', 'Client', 'Solution', 'Montant DA', 'Motif'],
        filteredReturns.map((r) => [
          formatDateTime(r.date),
          r.returnNumber,
          r.receiptNumber,
          r.clientName,
          resolutionLabel(r.resolution),
          r.totalRefund,
          r.reason,
        ])
      );
      return;
    }
    exportToCsv(
      `decor-home-ventes-${todayStr}.csv`,
      [
        'Date',
        'N° Ticket',
        'Client',
        'Caissier',
        'Nb articles',
        'Mode paiement',
        'Sous-total DA',
        'Remise DA',
        'Total Net DA',
        'Note',
      ],
      filtered.map((s) => [
        formatDateTime(s.date),
        s.receiptNumber,
        s.clientName,
        s.cashier,
        s.items.reduce((sum, i) => sum + i.qty, 0),
        paymentMethodLabel(s.paymentMethod),
        s.subtotal,
        s.discountAmount,
        s.total,
        s.note ?? '',
      ])
    );
  };

  const closeDetail = () => {
    setSelectedSale(null);
    setConfirmCancel(false);
  };

  const handleConfirmCancel = () => {
    if (!selectedSale) return;
    onCancelSale(selectedSale.id);
    closeDetail();
  };

  const openReturnModal = (sale: Sale) => {
    const initialQtys: Record<string, number> = {};
    const initialRestock: Record<string, boolean> = {};
    sale.items.forEach((item) => {
      initialQtys[item.productId] = 0;
      initialRestock[item.productId] = true;
    });
    setReturnSourceSale(sale);
    setReturnQtys(initialQtys);
    setReturnRestock(initialRestock);
    setReturnResolution('echange');
    setReturnMethod(sale.paymentMethod);
    setReturnReason('');
    setSelectedSale(null);
    setConfirmCancel(false);
  };

  const draftReturnItems: ReturnItem[] = useMemo(() => {
    if (!returnSourceSale) return [];
    return returnSourceSale.items
      .map((item) => {
        const already = getReturnedQtyForItem(returnSourceSale.id, item.productId);
        const maxQty = Math.max(0, item.qty - already);
        const chosen = Math.min(maxQty, Math.max(0, returnQtys[item.productId] ?? 0));
        if (chosen <= 0) return null;
        return {
          productId: item.productId,
          name: item.name,
          sku: item.sku,
          qty: chosen,
          unitPrice: item.unitPrice,
          restock: returnRestock[item.productId] ?? true,
        };
      })
      .filter((x): x is ReturnItem => x !== null);
  }, [returnSourceSale, returnQtys, returnRestock, returnsBySale]);

  const draftReturnTotal = useMemo(() => {
    if (!returnSourceSale) return 0;
    const rawSum = draftReturnItems.reduce((acc, i) => acc + i.qty * i.unitPrice, 0);
    // Apply proportional discount share if original ticket had a discount
    if (returnSourceSale.subtotal > 0 && returnSourceSale.discountAmount > 0) {
      const ratio = returnSourceSale.total / returnSourceSale.subtotal;
      return Math.round(rawSum * ratio);
    }
    return rawSum;
  }, [returnSourceSale, draftReturnItems]);

  const handleSubmitReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnSourceSale || draftReturnItems.length === 0) return;
    const year = new Date().getFullYear();
    const seq = String(returns.length + 1).padStart(3, '0');
    const saleReturn: SaleReturn = {
      id: nextId('ret'),
      returnNumber: `RET-${year}-${seq}`,
      saleId: returnSourceSale.id,
      receiptNumber: returnSourceSale.receiptNumber,
      date: new Date().toISOString(),
      clientId: returnSourceSale.clientId,
      clientName: returnSourceSale.clientName,
      items: draftReturnItems,
      totalRefund: draftReturnTotal,
      resolution: returnResolution,
      method: returnMethod,
      reason: returnReason.trim(),
      cashier: role === 'gerant' ? 'Gérant' : 'Vendeur',
    };
    onCreateReturn(saleReturn);
    setReturnSourceSale(null);
    setReturnPrompt(saleReturn);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Historique des ventes
          </h1>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {sales.length} ticket{sales.length > 1 ? 's' : ''} enregistré
            {sales.length > 1 ? 's' : ''} · {todayCount} aujourd’hui · {returns.length} retour
            {returns.length > 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={sectionTab === 'tickets' ? filtered.length === 0 : filteredReturns.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Nouvelle vente
          </button>
        </div>
      </div>

      {/* Main section tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setSectionTab('tickets')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              sectionTab === 'tickets'
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Tickets de vente ({sales.length})
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('retours')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              sectionTab === 'retours'
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Retours & échanges ({returns.length})
          </button>
        </div>

        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              sectionTab === 'tickets'
                ? 'N° ticket, client, article ou SKU…'
                : 'N° retour, ticket, client ou motif…'
            }
            className="w-full rounded-md border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle"
          />
        </div>
      </div>

      {sectionTab === 'tickets' ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 divide-y divide-line rounded-lg border border-line bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <div className="p-5">
              <div className="text-xs font-medium text-ink-muted">Chiffre d’affaires affiché</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-ok tabular-nums">
                {formatDZD(totalRevenue)}
              </div>
              <div className="mt-1 text-xs text-ink-subtle tabular-nums">
                {filtered.length} ticket{filtered.length > 1 ? 's' : ''}
              </div>
            </div>
            <div className="p-5 sm:border-l sm:border-line lg:border-l-0">
              <div className="text-xs font-medium text-ink-muted">Panier moyen</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
                {formatDZD(avgBasket)}
              </div>
              <div className="mt-1 text-xs text-ink-subtle">Sur la sélection</div>
            </div>
            <div className="p-5">
              <div className="text-xs font-medium text-ink-muted">Articles vendus</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
                {totalItems}
              </div>
              <div className="mt-1 text-xs text-ink-subtle">Unités cumulées</div>
            </div>
            <div className="p-5 sm:border-l sm:border-line lg:border-l-0">
              <div className="text-xs font-medium text-ink-muted">Remises accordées</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-warn tabular-nums">
                {formatDZD(totalDiscounts)}
              </div>
              <div className="mt-1 text-xs text-ink-subtle">Total des réductions</div>
            </div>
          </div>

          {/* Filters toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-line bg-surface p-1">
                {[
                  { id: 'today', label: 'Aujourd’hui' },
                  { id: '7d', label: '7 jours' },
                  { id: 'month', label: 'Ce mois' },
                  { id: 'all', label: 'Tout' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriod(p.id as PeriodFilter)}
                    className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      period === p.id
                        ? 'bg-seg-active text-seg-active-ink'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
                aria-label="Filtrer par mode de règlement"
                className="rounded-md border border-line bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="tous">Tous règlements</option>
                <option value="especes">Espèces</option>
                <option value="carte">Carte CIB / Edahabia</option>
                <option value="virement">Virement</option>
                <option value="cheque">Chèque</option>
              </select>
            </div>

            <ViewModeToggle value={viewMode} onChange={setViewMode} modes={['list', 'grid']} />
          </div>

          {/* Empty state */}
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-line bg-surface px-6 py-12 text-center">
              <p className="text-sm font-medium text-ink">Aucune vente trouvée</p>
              <p className="mt-1 text-xs text-ink-muted">
                Modifiez les filtres ou la recherche pour afficher d’autres tickets.
              </p>
            </div>
          ) : viewMode === 'list' ? (
            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-canvas text-ink-muted">
                      <th className="px-5 py-3 font-medium">N° Ticket</th>
                      <th className="px-3 py-3 font-medium">Date & heure</th>
                      <th className="px-3 py-3 font-medium">Client</th>
                      <th className="px-3 py-3 text-center font-medium">Articles</th>
                      <th className="px-3 py-3 font-medium">Règlement</th>
                      <th className="px-3 py-3 font-medium">Caissier</th>
                      <th className="px-3 py-3 text-right font-medium">Total net</th>
                      <th className="px-5 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filtered.map((sale) => {
                      const qtySum = sale.items.reduce((acc, i) => acc + i.qty, 0);
                      const retState = getSaleReturnState(sale);
                      return (
                        <tr key={sale.id} className="hover:bg-surface-muted/60">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-medium text-ink tabular-nums">
                                {sale.receiptNumber}
                              </span>
                              {retState !== 'none' && (
                                <span
                                  className={`text-[10px] font-medium ${
                                    retState === 'full' ? 'text-danger' : 'text-warn'
                                  }`}
                                >
                                  {retState === 'full' ? 'Retourné' : 'Retour partiel'}
                                </span>
                              )}
                            </div>
                            {sale.note && (
                              <div className="max-w-[200px] truncate text-[10px] text-ink-subtle">
                                {sale.note}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-ink-muted tabular-nums whitespace-nowrap">
                            {formatDateTime(sale.date)}
                          </td>
                          <td className="px-3 py-3 text-ink">{sale.clientName}</td>
                          <td className="px-3 py-3 text-center font-mono text-ink-muted tabular-nums">
                            {qtySum}
                          </td>
                          <td className="px-3 py-3 text-ink-muted whitespace-nowrap">
                            {paymentMethodLabel(sale.paymentMethod)}
                          </td>
                          <td className="px-3 py-3 text-ink-muted">{sale.cashier}</td>
                          <td className="px-3 py-3 text-right font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
                            <div>{formatDZD(sale.total)}</div>
                            {sale.discountAmount > 0 && (
                              <div className="text-[10px] font-normal text-warn">
                                −{formatDZD(sale.discountAmount)}
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmCancel(false);
                                  setSelectedSale(sale);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Détail
                              </button>
                              <button
                                type="button"
                                onClick={() => onPrintReceipt(sale)}
                                title="Réimprimer le ticket"
                                className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2.5 py-1.5 text-xs font-medium text-accent-text hover:opacity-90"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                Ticket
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
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((sale) => {
                const qtySum = sale.items.reduce((acc, i) => acc + i.qty, 0);
                const retState = getSaleReturnState(sale);
                return (
                  <div
                    key={sale.id}
                    className="flex flex-col justify-between rounded-lg border border-line bg-surface p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                              {sale.receiptNumber}
                            </span>
                            {retState !== 'none' && (
                              <span
                                className={`text-[10px] font-medium ${
                                  retState === 'full' ? 'text-danger' : 'text-warn'
                                }`}
                              >
                                {retState === 'full' ? 'Retourné' : 'Retour partiel'}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                            {formatDateTime(sale.date)}
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold text-ok tabular-nums shrink-0">
                          {formatDZD(sale.total)}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs">
                        <div className="flex justify-between gap-2">
                          <span className="text-ink-subtle">Client</span>
                          <span className="truncate font-medium text-ink">{sale.clientName}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-ink-subtle">Règlement</span>
                          <span className="text-ink-muted">
                            {paymentMethodLabel(sale.paymentMethod)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-ink-subtle">Articles</span>
                          <span className="font-mono text-ink-muted tabular-nums">
                            {qtySum} unité{qtySum > 1 ? 's' : ''}
                          </span>
                        </div>
                        {sale.note && (
                          <p className="truncate pt-1 text-[11px] text-ink-subtle">{sale.note}</p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-end gap-2 border-t border-line pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmCancel(false);
                          setSelectedSale(sale);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Détail
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintReceipt(sale)}
                        className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Ticket
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : filteredReturns.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface px-6 py-12 text-center">
          <p className="text-sm font-medium text-ink">Aucun retour enregistré</p>
          <p className="mt-1 text-xs text-ink-muted">
            Ouvrez un ticket de vente puis cliquez sur « Retour / Échange » pour traiter un article
            rapporté.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas text-ink-muted">
                  <th className="px-5 py-3 font-medium">N° Retour</th>
                  <th className="px-3 py-3 font-medium">Ticket origine</th>
                  <th className="px-3 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Client</th>
                  <th className="px-3 py-3 font-medium">Articles</th>
                  <th className="px-3 py-3 font-medium">Solution</th>
                  <th className="px-3 py-3 text-right font-medium">Montant</th>
                  <th className="px-5 py-3 text-right font-medium">Ticket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredReturns.map((ret) => (
                  <tr key={ret.id} className="hover:bg-surface-muted/60">
                    <td className="px-5 py-3 font-mono font-medium text-ink tabular-nums">
                      {ret.returnNumber}
                    </td>
                    <td className="px-3 py-3 font-mono text-ink-muted tabular-nums">
                      {ret.receiptNumber}
                    </td>
                    <td className="px-3 py-3 text-ink-muted tabular-nums whitespace-nowrap">
                      {formatDateTime(ret.date)}
                    </td>
                    <td className="px-3 py-3 text-ink">{ret.clientName}</td>
                    <td className="px-3 py-3 text-ink-muted">
                      {ret.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                    </td>
                    <td className="px-3 py-3 text-ink">
                      <div>{resolutionLabel(ret.resolution)}</div>
                      {ret.resolution === 'remboursement' && (
                        <div className="text-[10px] text-ink-subtle">
                          {paymentMethodLabel(ret.method)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-warn tabular-nums whitespace-nowrap">
                      {formatDZD(ret.totalRefund)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onPrintReturnReceipt(ret)}
                        className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2.5 py-1.5 text-xs font-medium text-accent-text hover:opacity-90"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Ticket
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sale Detail Modal */}
      <Modal
        open={Boolean(selectedSale)}
        onClose={closeDetail}
        title={selectedSale ? `Ticket ${selectedSale.receiptNumber}` : ''}
        subtitle={
          selectedSale ? `${formatDateTime(selectedSale.date)} · ${selectedSale.cashier}` : ''
        }
        maxWidthClass="max-w-xl"
        footer={
          selectedSale && (() => {
            const isOrderPayment = Boolean(selectedSale.note?.startsWith('Versement '));
            const saleReturnsList = returnsBySale.get(selectedSale.id) ?? [];
            const hasReturnable = selectedSale.items.some(
              (item) => item.qty > getReturnedQtyForItem(selectedSale.id, item.productId)
            );
            return (
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {role === 'gerant' && !isOrderPayment && hasReturnable && (
                    <button
                      type="button"
                      onClick={() => openReturnModal(selectedSale)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-warn/50 bg-warn/10 px-3 py-2 text-xs font-medium text-warn hover:opacity-90"
                    >
                      <CornerDownLeft className="h-3.5 w-3.5" />
                      Retour / Échange
                    </button>
                  )}
                  {role === 'gerant' && !confirmCancel && saleReturnsList.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-danger/40 bg-transparent px-3 py-2 text-xs font-medium text-danger hover:bg-danger/10"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Annuler
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeDetail}
                    className="rounded-md border border-line-strong bg-transparent px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
                  >
                    Fermer
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrintReceipt(selectedSale)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Réimprimer le ticket
                  </button>
                </div>
              </div>
            );
          })()
        }
      >
        {selectedSale && (() => {
          const saleReturnsList = returnsBySale.get(selectedSale.id) ?? [];
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-md border border-line bg-canvas p-4">
                <div>
                  <div className="text-ink-subtle">Client</div>
                  <div className="mt-0.5 font-medium text-ink">{selectedSale.clientName}</div>
                </div>
                <div>
                  <div className="text-ink-subtle">Mode de règlement</div>
                  <div className="mt-0.5 font-medium text-ink">
                    {paymentMethodLabel(selectedSale.paymentMethod)}
                  </div>
                </div>
                {selectedSale.note && (
                  <div className="col-span-2 border-t border-line pt-2.5">
                    <div className="text-ink-subtle">Note</div>
                    <div className="mt-0.5 text-ink">{selectedSale.note}</div>
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-md border border-line">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-canvas text-ink-muted">
                      <th className="px-3.5 py-2.5 font-medium">Article</th>
                      <th className="px-2 py-2.5 text-center font-medium">Qté</th>
                      <th className="px-2 py-2.5 text-right font-medium">Prix U.</th>
                      <th className="px-3.5 py-2.5 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {selectedSale.items.map((item) => {
                      const alreadyReturned = getReturnedQtyForItem(
                        selectedSale.id,
                        item.productId
                      );
                      return (
                        <tr key={`${item.productId}-${item.sku}`}>
                          <td className="px-3.5 py-2.5">
                            <div className="font-medium text-ink">{item.name}</div>
                            <div className="font-mono text-[10px] text-ink-subtle">
                              {item.sku}
                              {alreadyReturned > 0 && (
                                <span className="ml-2 font-sans text-warn">
                                  ({alreadyReturned} retourné{alreadyReturned > 1 ? 's' : ''})
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono text-ink tabular-nums">
                            {item.qty}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono text-ink-muted tabular-nums">
                            {formatDZD(item.unitPrice)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-ink tabular-nums">
                            {formatDZD(item.qty * item.unitPrice)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1.5 rounded-md border border-line bg-canvas p-4 tabular-nums">
                <div className="flex justify-between text-ink-muted">
                  <span>Sous-total</span>
                  <span className="font-mono">{formatDZD(selectedSale.subtotal)}</span>
                </div>
                {selectedSale.discountAmount > 0 && (
                  <div className="flex justify-between text-warn">
                    <span>Remise</span>
                    <span className="font-mono">− {formatDZD(selectedSale.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold text-ink">
                  <span>Total net</span>
                  <span className="font-mono">{formatDZD(selectedSale.total)}</span>
                </div>
                {selectedSale.paymentMethod === 'especes' && (
                  <div className="space-y-1 border-t border-line pt-2 text-[11px] text-ink-muted">
                    <div className="flex justify-between">
                      <span>Montant reçu</span>
                      <span className="font-mono">{formatDZD(selectedSale.amountReceived)}</span>
                    </div>
                    <div className="flex justify-between font-medium text-ink">
                      <span>Rendu monnaie</span>
                      <span className="font-mono">{formatDZD(selectedSale.changeDue)}</span>
                    </div>
                  </div>
                )}
              </div>

              {saleReturnsList.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-ink">
                    Retours effectués sur ce ticket ({saleReturnsList.length})
                  </div>
                  <div className="divide-y divide-line rounded-md border border-line bg-surface">
                    {saleReturnsList.map((ret) => (
                      <div
                        key={ret.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-ink">
                            <span className="font-mono">{ret.returnNumber}</span> ·{' '}
                            {resolutionLabel(ret.resolution)}
                          </div>
                          <div className="truncate text-[11px] text-ink-subtle">
                            {ret.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-semibold text-warn tabular-nums">
                            {formatDZD(ret.totalRefund)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onPrintReturnReceipt(ret)}
                            title="Réimprimer le ticket de retour"
                            className="flex h-7 w-7 items-center justify-center rounded border border-line bg-canvas text-ink-muted hover:border-accent hover:text-accent-text"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {role === 'gerant' && saleReturnsList.length > 0 && (
                <p className="text-[11px] text-ink-subtle">
                  Ce ticket comporte déjà un retour : l’annulation directe est désactivée pour
                  préserver l’exactitude du stock et des remboursements.
                </p>
              )}

              {role === 'vendeur' && !selectedSale.note?.startsWith('Versement ') && (
                <p className="text-[11px] text-ink-subtle">
                  Pour effectuer un retour, remboursement ou annulation, passez en mode Gérant.
                </p>
              )}

              {confirmCancel && role === 'gerant' && (
                <div className="rounded-md border border-danger/40 bg-danger/10 p-3.5">
                  <p className="font-medium text-danger">
                    Confirmer l’annulation du ticket {selectedSale.receiptNumber} ?
                  </p>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Cette action retire la vente de l’historique et remet les articles en stock.
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmCancel}
                      className="rounded-md bg-danger px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                    >
                      Oui, annuler et remettre en stock
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      className="rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink"
                    >
                      Retour
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* Partial Return / Exchange Modal */}
      <Modal
        open={Boolean(returnSourceSale)}
        onClose={() => setReturnSourceSale(null)}
        title={returnSourceSale ? `Retour / Échange — ${returnSourceSale.receiptNumber}` : ''}
        subtitle={
          returnSourceSale
            ? `${returnSourceSale.clientName} · Indiquez la quantité rapportée pour chaque article`
            : ''
        }
        maxWidthClass="max-w-xl"
      >
        {returnSourceSale && (
          <form onSubmit={handleSubmitReturn} className="space-y-4 text-xs">
            <div className="divide-y divide-line rounded-md border border-line bg-canvas">
              {returnSourceSale.items.map((item) => {
                const already = getReturnedQtyForItem(returnSourceSale.id, item.productId);
                const maxQty = Math.max(0, item.qty - already);
                const currentQty = returnQtys[item.productId] ?? 0;
                const restockVal = returnRestock[item.productId] ?? true;

                return (
                  <div key={`${item.productId}-${item.sku}`} className="space-y-2 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-ink">{item.name}</div>
                        <div className="font-mono text-[10px] text-ink-subtle tabular-nums">
                          {formatDZD(item.unitPrice)} · Vendu : {item.qty}
                          {already > 0 ? ` · Déjà retourné : ${already}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="text-[11px] text-ink-muted">Qté à retourner</label>
                        <input
                          type="number"
                          min={0}
                          max={maxQty}
                          disabled={maxQty === 0}
                          value={currentQty || ''}
                          onChange={(e) => {
                            const val = Math.min(maxQty, Math.max(0, Number(e.target.value) || 0));
                            setReturnQtys((prev) => ({ ...prev, [item.productId]: val }));
                          }}
                          placeholder="0"
                          className="w-16 rounded border border-line bg-surface px-2 py-1 text-right font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums disabled:opacity-40"
                        />
                      </div>
                    </div>

                    {currentQty > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setReturnRestock((prev) => ({ ...prev, [item.productId]: true }))
                          }
                          className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                            restockVal
                              ? 'border-ok bg-ok/10 text-ok'
                              : 'border-line bg-surface text-ink-muted'
                          }`}
                        >
                          Bon état (remettre en stock)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReturnRestock((prev) => ({ ...prev, [item.productId]: false }))
                          }
                          className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                            !restockVal
                              ? 'border-danger bg-danger/10 text-danger'
                              : 'border-line bg-surface text-ink-muted'
                          }`}
                        >
                          Défectueux / casse (ne pas remettre)
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Solution choisie</label>
                <select
                  value={returnResolution}
                  onChange={(e) => setReturnResolution(e.target.value as ReturnResolution)}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                >
                  <option value="echange">Échange article</option>
                  <option value="avoir">Bon d’avoir client</option>
                  <option value="remboursement">Remboursement</option>
                </select>
              </div>
              {returnResolution === 'remboursement' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">
                    Mode de remboursement
                  </label>
                  <select
                    value={returnMethod}
                    onChange={(e) => setReturnMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  >
                    <option value="especes">Espèces</option>
                    <option value="carte">Carte CIB / Edahabia</option>
                    <option value="virement">Virement</option>
                    <option value="cheque">Chèque</option>
                  </select>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Motif (optionnel)
                </label>
                <input
                  type="text"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="Ex. Taille inadaptée, article fêlé, changement d’avis…"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="tabular-nums">
                <span className="text-ink-muted">Valeur du retour : </span>
                <span className="font-mono text-base font-semibold text-warn">
                  {formatDZD(draftReturnTotal)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReturnSourceSale(null)}
                  className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={draftReturnItems.length === 0}
                  className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-45"
                >
                  Valider le retour
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Post-return print prompt */}
      <Modal
        open={Boolean(returnPrompt)}
        onClose={() => setReturnPrompt(null)}
        title="Retour enregistré"
        subtitle={
          returnPrompt ? `${returnPrompt.returnNumber} · ${returnPrompt.clientName}` : ''
        }
        maxWidthClass="max-w-sm"
      >
        {returnPrompt && (
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5 rounded-md border border-line bg-canvas p-3.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-ink-muted">Solution</span>
                <span className="font-medium text-ink">
                  {resolutionLabel(returnPrompt.resolution)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Valeur</span>
                <span className="font-mono font-semibold text-warn">
                  {formatDZD(returnPrompt.totalRefund)}
                </span>
              </div>
            </div>
            <p className="text-ink-muted">Voulez-vous imprimer le ticket de retour ?</p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnPrompt(null)}
                className="rounded-md border border-line-strong px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Non, fermer
              </button>
              <button
                type="button"
                onClick={() => {
                  const payload = returnPrompt;
                  setReturnPrompt(null);
                  onPrintReturnReceipt(payload);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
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
