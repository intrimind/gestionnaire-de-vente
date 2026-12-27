import { AlertTriangle, ArrowRight, Plus, Printer, Tag } from 'lucide-react';
import type { AppState, NavSection, Product, Sale, UserRole } from '../types';
import {
  formatDateTime,
  formatDZD,
  formatNumber,
  getOrderDueAlert,
  orderStatusLabel,
  orderStatusTone,
  paymentMethodLabel,
} from '../utils/format';

interface DashboardViewProps {
  state: AppState;
  role: UserRole;
  onNavigate: (section: NavSection) => void;
  onPrintReceipt: (sale: Sale) => void;
  onPrintLabel: (product: Product) => void;
}

export function DashboardView({
  state,
  role,
  onNavigate,
  onPrintReceipt,
  onPrintLabel,
}: DashboardViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const todaySales = state.sales.filter((s) => s.date.slice(0, 10) === todayStr);
  const todayRevenue = todaySales.reduce((acc, s) => acc + s.total, 0);
  const totalRevenue = state.sales.reduce((acc, s) => acc + s.total, 0);
  const activeOrders = state.orders
    .filter((o) => o.kind === 'commande' && o.status !== 'livre' && o.status !== 'annule')
    .sort((a, b) => {
      const aa = getOrderDueAlert(a);
      const ab = getOrderDueAlert(b);
      const rank = (x: ReturnType<typeof getOrderDueAlert>) =>
        !x ? 3 : x.level === 'overdue' ? 0 : x.level === 'today' ? 1 : 2;
      const diff = rank(aa) - rank(ab);
      if (diff !== 0) return diff;
      if (aa && ab) return aa.daysDelta - ab.daysDelta;
      return 0;
    });
  const overdueOrdersCount = activeOrders.filter(
    (o) => getOrderDueAlert(o)?.level === 'overdue'
  ).length;
  const dueTodayOrdersCount = activeOrders.filter(
    (o) => getOrderDueAlert(o)?.level === 'today'
  ).length;
  const lowStockProducts = state.products.filter((p) => p.stock <= p.minStock);

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
      .format(d)
      .replace('.', '');
    const value = state.sales
      .filter((s) => s.date.slice(0, 10) === key)
      .reduce((acc, s) => acc + s.total, 0);
    return { key, label, value, isToday: i === 6 };
  });
  const maxDayValue = Math.max(...days.map((d) => d.value), 1);

  const categoryTotals = new Map<string, number>();
  state.sales.forEach((sale) => {
    sale.items.forEach((item) => {
      const prod = state.products.find((p) => p.id === item.productId);
      const cat = prod?.category ?? 'Autres';
      categoryTotals.set(cat, (categoryTotals.get(cat) ?? 0) + item.qty * item.unitPrice);
    });
  });
  const topCategories = Array.from(categoryTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const totalCatValue = topCategories.reduce((acc, [, v]) => acc + v, 0) || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="text-xs text-ink-muted">
            {new Intl.DateTimeFormat('fr-FR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }).format(new Date())}{' '}
            · {state.settings.wilaya}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink text-balance">
            Activité du magasin
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="rounded-md border border-line bg-surface px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted whitespace-nowrap shrink-0"
          >
            Commandes clients
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Ouvrir la caisse
          </button>
        </div>
      </div>

      {/* 4-column flat hairline KPI row */}
      <div className="grid grid-cols-1 divide-y divide-line rounded-lg border border-line bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <button
          type="button"
          onClick={() => onNavigate('pos')}
          className="flex flex-col justify-between p-5 text-left transition-colors hover:bg-surface-muted/60"
        >
          <span className="text-xs font-medium text-ink-muted">Ventes du jour</span>
          <span className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {formatDZD(todayRevenue)}
          </span>
          <span className="mt-1.5 text-xs text-ink-subtle tabular-nums">
            {todaySales.length} ticket{todaySales.length > 1 ? 's' : ''} encaissé
            {todaySales.length > 1 ? 's' : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(role === 'gerant' ? 'accounting' : 'pos')}
          className="flex flex-col justify-between p-5 text-left transition-colors hover:bg-surface-muted/60 sm:border-l sm:border-line lg:border-l-0"
        >
          <span className="text-xs font-medium text-ink-muted">Chiffre d’affaires (7 jours)</span>
          <span className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {role === 'gerant' ? formatDZD(totalRevenue) : 'Accès gérant'}
          </span>
          <span className="mt-1.5 text-xs text-ink-subtle tabular-nums">
            {role === 'gerant' ? `${state.sales.length} ventes enregistrées` : 'Masqué en mode vendeur'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="flex flex-col justify-between p-5 text-left transition-colors hover:bg-surface-muted/60"
        >
          <span className="text-xs font-medium text-ink-muted">Commandes en cours</span>
          <span className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {formatNumber(activeOrders.length)}
          </span>
          {overdueOrdersCount > 0 || dueTodayOrdersCount > 0 ? (
            <span
              className={`mt-1.5 inline-flex items-center gap-1 text-xs font-medium tabular-nums ${
                overdueOrdersCount > 0 ? 'text-danger' : 'text-warn'
              }`}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              {overdueOrdersCount > 0
                ? `${overdueOrdersCount} en retard${dueTodayOrdersCount > 0 ? ` · ${dueTodayOrdersCount} auj.` : ''}`
                : `${dueTodayOrdersCount} à échéance aujourd’hui`}
            </span>
          ) : (
            <span className="mt-1.5 text-xs text-ink-subtle tabular-nums">
              {formatDZD(activeOrders.reduce((a, o) => a + Math.max(0, o.total - o.depositPaid), 0))}{' '}
              de solde restant
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('stock')}
          className="flex flex-col justify-between p-5 text-left transition-colors hover:bg-surface-muted/60 sm:border-l sm:border-line lg:border-l-0"
        >
          <span className="text-xs font-medium text-ink-muted">Alertes stock bas</span>
          <span
            className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              lowStockProducts.length > 0 ? 'text-warn' : 'text-ok'
            }`}
          >
            {formatNumber(lowStockProducts.length)}
          </span>
          <span className="mt-1.5 text-xs text-ink-subtle tabular-nums">
            Sur {state.products.length} références actives
          </span>
        </button>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-line bg-surface p-5 lg:col-span-8">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <div>
              <h2 className="text-sm font-semibold text-ink">Ventes des 7 derniers jours</h2>
              <p className="text-xs text-ink-muted">Encaissements cumulés par journée (en DA)</p>
            </div>
            {role === 'gerant' && (
              <button
                type="button"
                onClick={() => onNavigate('accounting')}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline whitespace-nowrap shrink-0"
              >
                Voir la comptabilité
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-6 flex h-52 items-end gap-3 px-1">
            {days.map((day) => {
              const pct = Math.max(6, Math.round((day.value / maxDayValue) * 100));
              return (
                <div key={day.key} className="flex flex-1 flex-col items-center gap-2">
                  <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                    {day.value > 0 ? `${Math.round(day.value / 1000)}k` : '0'}
                  </span>
                  <div className="flex h-36 w-full items-end">
                    <div
                      title={`${day.label} : ${formatDZD(day.value)}`}
                      className={`w-full rounded-t-sm transition-colors ${
                        day.isToday ? 'bg-accent' : 'bg-chart-bar hover:bg-accent/80'
                      }`}
                      style={{ height: `${day.value > 0 ? pct : 3}%` }}
                    />
                  </div>
                  <span
                    className={`text-xs capitalize ${
                      day.isToday ? 'font-semibold text-ink' : 'text-ink-subtle'
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 lg:col-span-4">
          <div className="border-b border-line pb-3.5">
            <h2 className="text-sm font-semibold text-ink">Répartition par catégorie</h2>
            <p className="text-xs text-ink-muted">Part des ventes récentes</p>
          </div>
          <div className="mt-4 space-y-3.5">
            {topCategories.map(([cat, amount]) => {
              const share = Math.round((amount / totalCatValue) * 100);
              return (
                <div key={cat}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-ink">{cat}</span>
                    <span className="font-mono text-ink-muted tabular-nums shrink-0">{share}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div className="h-full bg-accent" style={{ width: `${share}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Data Tables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-line bg-surface lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-sm font-semibold text-ink">Derniers tickets de caisse</h2>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="text-xs font-medium text-accent-text hover:underline whitespace-nowrap shrink-0"
            >
              Nouvelle vente
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas text-ink-muted">
                  <th className="px-5 py-2.5 font-medium">Ticket</th>
                  <th className="px-3 py-2.5 font-medium">Client</th>
                  <th className="px-3 py-2.5 font-medium">Règlement</th>
                  <th className="px-3 py-2.5 text-right font-medium">Total</th>
                  <th className="px-5 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {state.sales.slice(0, 6).map((sale) => (
                  <tr key={sale.id} className="h-11 hover:bg-surface-muted/60">
                    <td className="px-5 py-2">
                      <div className="font-mono font-medium text-ink tabular-nums">
                        {sale.receiptNumber}
                      </div>
                      <div className="text-[11px] text-ink-subtle tabular-nums">
                        {formatDateTime(sale.date)}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-ink">{sale.clientName}</td>
                    <td className="px-3 py-2 text-ink-muted">
                      {paymentMethodLabel(sale.paymentMethod)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-ink tabular-nums">
                      {formatDZD(sale.total)}
                    </td>
                    <td className="px-5 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onPrintReceipt(sale)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-text hover:underline whitespace-nowrap"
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

        <div className="flex flex-col gap-6 lg:col-span-5">
          <div className="rounded-lg border border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink">À réapprovisionner</h2>
              <button
                type="button"
                onClick={() => onNavigate('stock')}
                className="text-xs font-medium text-accent-text hover:underline whitespace-nowrap shrink-0"
              >
                Tout le stock
              </button>
            </div>
            {lowStockProducts.length === 0 ? (
              <p className="px-5 py-6 text-xs text-ink-muted">
                Toutes les références sont au-dessus de leur seuil d’alerte.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {lowStockProducts.slice(0, 4).map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-ink">{p.name}</div>
                      <div className="text-[11px] text-ink-subtle tabular-nums">
                        {p.sku} · Seuil {p.minStock}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          p.stock === 0 ? 'text-danger' : 'text-warn'
                        }`}
                      >
                        {p.stock === 0 ? 'Rupture' : `${p.stock} rest.`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPrintLabel(p)}
                        title="Imprimer étiquette"
                        className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                      >
                        <Tag className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink">Commandes clients à suivre</h2>
              <button
                type="button"
                onClick={() => onNavigate('orders')}
                className="text-xs font-medium text-accent-text hover:underline whitespace-nowrap shrink-0"
              >
                Ouvrir
              </button>
            </div>
            <div className="divide-y divide-line">
              {activeOrders.slice(0, 3).map((o) => {
                const dueAlert = getOrderDueAlert(o);
                return (
                  <div key={o.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-ink">{o.clientName}</div>
                      <div className="text-[11px] text-ink-muted">
                        {o.reference} ·{' '}
                        <span className={orderStatusTone(o.status)}>
                          {orderStatusLabel(o.status)}
                        </span>
                        {dueAlert && (
                          <span
                            className={`font-semibold ${
                              dueAlert.level === 'overdue'
                                ? 'text-danger'
                                : dueAlert.level === 'today'
                                  ? 'text-warn'
                                  : 'text-ink-subtle'
                            }`}
                          >
                            {' '}· {dueAlert.label}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums shrink-0">
                      <div className="font-semibold text-ink">{formatDZD(o.total)}</div>
                      <div className="text-[11px] text-warn">
                        Reste {formatDZD(Math.max(0, o.total - o.depositPaid))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
