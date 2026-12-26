import { useMemo, useState } from 'react';
import { Download, Eye, Printer, RotateCcw, Search, ShoppingCart } from 'lucide-react';
import type { NavSection, PaymentMethod, Sale, UserRole } from '../types';
import {
  exportToCsv,
  formatDateTime,
  formatDZD,
  paymentMethodLabel,
} from '../utils/format';
import { Modal } from './Modal';
import { ViewModeToggle, type ViewMode } from './ViewModeToggle';

type PeriodFilter = 'today' | '7d' | 'month' | 'all';

interface SalesViewProps {
  sales: Sale[];
  role: UserRole;
  onPrintReceipt: (sale: Sale) => void;
  onCancelSale: (saleId: string) => void;
  onNavigate: (section: NavSection) => void;
}

export function SalesView({
  sales,
  role,
  onPrintReceipt,
  onCancelSale,
  onNavigate,
}: SalesViewProps) {
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [methodFilter, setMethodFilter] = useState<'tous' | PaymentMethod>('tous');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);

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

  const totalRevenue = filtered.reduce((acc, s) => acc + s.total, 0);
  const totalItems = filtered.reduce(
    (acc, s) => acc + s.items.reduce((sum, i) => sum + i.qty, 0),
    0
  );
  const totalDiscounts = filtered.reduce((acc, s) => acc + s.discountAmount, 0);
  const avgBasket = filtered.length > 0 ? Math.round(totalRevenue / filtered.length) : 0;

  const todayCount = sales.filter((s) => s.date.slice(0, 10) === todayStr).length;

  const handleExport = () => {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Historique des ventes
          </h1>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {sales.length} ticket{sales.length > 1 ? 's' : ''} enregistré
            {sales.length > 1 ? 's' : ''} · {todayCount} aujourd’hui
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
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

        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="N° ticket, client, article ou SKU…"
              className="w-full rounded-md border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle"
            />
          </div>
          <ViewModeToggle value={viewMode} onChange={setViewMode} modes={['list', 'grid']} />
        </div>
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
                  return (
                    <tr key={sale.id} className="hover:bg-surface-muted/60">
                      <td className="px-5 py-3">
                        <div className="font-mono font-medium text-ink tabular-nums">
                          {sale.receiptNumber}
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
            return (
              <div
                key={sale.id}
                className="flex flex-col justify-between rounded-lg border border-line bg-surface p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-sm font-semibold text-ink tabular-nums">
                        {sale.receiptNumber}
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

      {/* Sale Detail Modal */}
      <Modal
        open={Boolean(selectedSale)}
        onClose={closeDetail}
        title={selectedSale ? `Ticket ${selectedSale.receiptNumber}` : ''}
        subtitle={
          selectedSale
            ? `${formatDateTime(selectedSale.date)} · ${selectedSale.cashier}`
            : ''
        }
        maxWidthClass="max-w-xl"
        footer={
          selectedSale && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div>
                {role === 'gerant' && !confirmCancel && (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-danger/40 bg-transparent px-3 py-2 text-xs font-medium text-danger hover:bg-danger/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Annuler la vente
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
          )
        }
      >
        {selectedSale && (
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
                  {selectedSale.items.map((item) => (
                    <tr key={`${item.productId}-${item.sku}`}>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-ink">{item.name}</div>
                        <div className="font-mono text-[10px] text-ink-subtle">{item.sku}</div>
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
                  ))}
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
        )}
      </Modal>
    </div>
  );
}
