import { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import type { Expense, PaymentMethod, Product, Sale, StoreSettings } from '../types';
import {
  exportToCsv,
  formatDateShort,
  formatDZD,
  nextId,
  paymentMethodLabel,
} from '../utils/format';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { Modal } from './Modal';

interface AccountingViewProps {
  sales: Sale[];
  expenses: Expense[];
  expenseCategories: string[];
  products: Product[];
  settings: StoreSettings;
  onAddExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => void;
  onAddExpenseCategory: (name: string) => void;
}

export function AccountingView({
  sales,
  expenses,
  expenseCategories,
  products,
  settings,
  onAddExpense,
  onDeleteExpense,
  onAddExpenseCategory,
}: AccountingViewProps) {
  const [tab, setTab] = useState<'journal' | 'depenses' | 'z_caisse'>('journal');
  const [expenseModal, setExpenseModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [countedCash, setCountedCash] = useState<string>('');
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);

  const [newExp, setNewExp] = useState({
    date: todayStr,
    label: '',
    category: '',
    amount: 0,
    paymentMethod: 'especes' as PaymentMethod,
    reference: '',
  });

  const allExpenseCategories = useMemo(() => {
    const set = new Set([...expenseCategories, ...expenses.map((e) => e.category)]);
    return Array.from(set);
  }, [expenseCategories, expenses]);

  const totalRevenue = sales.reduce((a, s) => a + s.total, 0);
  const totalExpenses = expenses.reduce((a, e) => a + e.amount, 0);

  const estimatedGrossMargin = useMemo(() => {
    let costOfGoods = 0;
    sales.forEach((sale) => {
      sale.items.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        costOfGoods += (prod?.purchasePrice ?? 0) * item.qty;
      });
    });
    return totalRevenue - costOfGoods;
  }, [sales, products, totalRevenue]);

  const netCashflow = totalRevenue - totalExpenses;

  const ledger = useMemo(() => {
    const entries = [
      ...sales.map((s) => ({
        id: s.id,
        date: s.date.slice(0, 10),
        ref: s.receiptNumber,
        label: s.note ? `Vente · ${s.clientName} (${s.note})` : `Vente · ${s.clientName}`,
        kind: 'recette' as const,
        payment: paymentMethodLabel(s.paymentMethod),
        amount: s.total,
      })),
      ...expenses.map((e) => ({
        id: e.id,
        date: e.date,
        ref: e.reference || 'DEP',
        label: `${e.label} (${e.category})`,
        kind: 'depense' as const,
        payment: paymentMethodLabel(e.paymentMethod),
        amount: -e.amount,
      })),
    ];
    return entries.sort((a, b) => b.date.localeCompare(a.date));
  }, [sales, expenses]);

  const todaySales = sales.filter((s) => s.date.slice(0, 10) === todayStr);
  const todayByMethod = (['especes', 'carte', 'virement', 'cheque'] as PaymentMethod[]).map((m) => ({
    method: m,
    count: todaySales.filter((s) => s.paymentMethod === m).length,
    total: todaySales.filter((s) => s.paymentMethod === m).reduce((a, s) => a + s.total, 0),
  }));
  const todayCashSales = todayByMethod.find((x) => x.method === 'especes')?.total ?? 0;
  const todayCashExpenses = expenses
    .filter((e) => e.date === todayStr && e.paymentMethod === 'especes')
    .reduce((a, e) => a + e.amount, 0);
  const expectedDrawerCash = settings.cashDrawerOpening + todayCashSales - todayCashExpenses;
  const drawerDiff = countedCash !== '' ? Number(countedCash) - expectedDrawerCash : 0;

  const handleExport = () => {
    exportToCsv(
      `decor-home-comptabilite-${todayStr}.csv`,
      ['Date', 'Référence', 'Libellé', 'Type', 'Mode paiement', 'Montant DA'],
      ledger.map((l) => [
        l.date,
        l.ref,
        l.label,
        l.kind === 'recette' ? 'Recette' : 'Dépense',
        l.payment,
        l.amount,
      ])
    );
  };

  const handleQuickAddCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    onAddExpenseCategory(trimmed);
    setNewExp((prev) => ({ ...prev, category: trimmed }));
    setNewCatName('');
    setAddingCat(false);
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExp.label.trim() || !newExp.category || newExp.amount <= 0) return;
    onAddExpense({
      id: nextId('exp'),
      ...newExp,
      reference: newExp.reference.trim() || undefined,
    });
    setNewExp({
      date: todayStr,
      label: '',
      category: '',
      amount: 0,
      paymentMethod: 'especes',
      reference: '',
    });
    setAddingCat(false);
    setNewCatName('');
    setExpenseModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Comptabilité & Caisse
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            Suivi de trésorerie, marges brutes et clôture quotidienne Z en DZD
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export comptable CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setAddingCat(false);
              setNewCatName('');
              setNewExp((prev) => ({ ...prev, category: '' }));
              setExpenseModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter une dépense
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-line rounded-lg border border-line bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-5">
          <div className="text-xs font-medium text-ink-muted">Recettes encaissées</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-ok tabular-nums">
            {formatDZD(totalRevenue)}
          </div>
          <div className="mt-1 text-xs text-ink-subtle">{sales.length} ventes</div>
        </div>
        <div className="p-5 sm:border-l sm:border-line lg:border-l-0">
          <div className="text-xs font-medium text-ink-muted">Dépenses & achats</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-danger tabular-nums">
            {formatDZD(totalExpenses)}
          </div>
          <div className="mt-1 text-xs text-ink-subtle">{expenses.length} écritures</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-ink-muted">Marge brute estimée</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {formatDZD(estimatedGrossMargin)}
          </div>
          <div className="mt-1 text-xs text-ink-subtle tabular-nums">
            {totalRevenue > 0 ? Math.round((estimatedGrossMargin / totalRevenue) * 100) : 0}% du CA
          </div>
        </div>
        <div className="p-5 sm:border-l sm:border-line lg:border-l-0">
          <div className="text-xs font-medium text-ink-muted">Solde net (Recettes − Dépenses)</div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              netCashflow >= 0 ? 'text-accent-text' : 'text-danger'
            }`}
          >
            {formatDZD(netCashflow)}
          </div>
          <div className="mt-1 text-xs text-ink-subtle">Période active</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-md border border-line bg-surface p-1">
        {[
          { id: 'journal', label: 'Journal des mouvements' },
          { id: 'depenses', label: `Dépenses (${expenses.length})` },
          { id: 'z_caisse', label: 'Clôture de caisse (Z)' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === t.id
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'journal' && (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas text-ink-muted">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Référence</th>
                  <th className="px-3 py-3 font-medium">Libellé</th>
                  <th className="px-3 py-3 font-medium">Règlement</th>
                  <th className="px-5 py-3 text-right font-medium">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ledger.map((row) => (
                  <tr key={`${row.kind}-${row.id}`} className="h-11 hover:bg-surface-muted/60">
                    <td className="px-5 py-2 text-ink-muted tabular-nums">
                      {formatDateShort(row.date)}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-ink">{row.ref}</td>
                    <td className="px-3 py-2 text-ink">{row.label}</td>
                    <td className="px-3 py-2 text-ink-muted">{row.payment}</td>
                    <td
                      className={`px-5 py-2 text-right font-mono font-semibold tabular-nums ${
                        row.amount >= 0 ? 'text-ok' : 'text-danger'
                      }`}
                    >
                      {row.amount >= 0
                        ? `+ ${formatDZD(row.amount)}`
                        : `− ${formatDZD(Math.abs(row.amount))}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'depenses' && (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas text-ink-muted">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Charge / Dépense</th>
                  <th className="px-3 py-3 font-medium">Catégorie</th>
                  <th className="px-3 py-3 font-medium">Paiement</th>
                  <th className="px-3 py-3 text-right font-medium">Montant</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="h-11 hover:bg-surface-muted/60">
                    <td className="px-5 py-2 text-ink-muted tabular-nums">
                      {formatDateShort(exp.date)}
                    </td>
                    <td className="px-3 py-2 font-medium text-ink">{exp.label}</td>
                    <td className="px-3 py-2 text-ink-muted">{exp.category}</td>
                    <td className="px-3 py-2 text-ink-muted">
                      {paymentMethodLabel(exp.paymentMethod)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-danger tabular-nums">
                      − {formatDZD(exp.amount)}
                    </td>
                    <td className="px-5 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(exp)}
                        title="Supprimer cette dépense"
                        aria-label={`Supprimer la dépense ${exp.label}`}
                        className="rounded p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'z_caisse' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-lg border border-line bg-surface p-5 lg:col-span-7">
            <h2 className="border-b border-line pb-3 text-sm font-semibold text-ink">
              Ventilation du jour ({formatDateShort(todayStr)})
            </h2>
            <div className="divide-y divide-line text-xs">
              {todayByMethod.map((row) => (
                <div key={row.method} className="flex items-center justify-between py-3">
                  <div>
                    <div className="font-medium text-ink">
                      {paymentMethodLabel(row.method)}
                    </div>
                    <div className="text-[11px] text-ink-subtle">{row.count} ticket(s)</div>
                  </div>
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {formatDZD(row.total)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-line bg-surface p-5 lg:col-span-5">
            <h2 className="border-b border-line pb-3 text-sm font-semibold text-ink">
              Contrôle du tiroir-caisse (Espèces)
            </h2>
            <div className="mt-3 space-y-2.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-ink-muted">Fond de caisse initial</span>
                <span className="font-mono text-ink">
                  {formatDZD(settings.cashDrawerOpening)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">+ Ventes espèces du jour</span>
                <span className="font-mono text-ok">{formatDZD(todayCashSales)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">− Dépenses espèces du jour</span>
                <span className="font-mono text-danger">{formatDZD(todayCashExpenses)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-2.5 font-semibold text-ink">
                <span>Montant théorique en caisse</span>
                <span className="font-mono">{formatDZD(expectedDrawerCash)}</span>
              </div>
              <div className="pt-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Espèces comptées réellement (DA)
                </label>
                <input
                  type="number"
                  min={0}
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  placeholder={String(expectedDrawerCash)}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink tabular-nums"
                />
              </div>
              {countedCash !== '' && (
                <div className="flex justify-between border-t border-line pt-2.5 font-semibold">
                  <span>Écart de caisse</span>
                  <span
                    className={`font-mono ${drawerDiff === 0 ? 'text-ok' : 'text-danger'}`}
                  >
                    {drawerDiff > 0 ? `+ ${formatDZD(drawerDiff)}` : formatDZD(drawerDiff)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Expense Modal */}
      <Modal
        open={expenseModal}
        onClose={() => {
          setExpenseModal(false);
          setAddingCat(false);
        }}
        title="Enregistrer une dépense"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmitExpense} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Libellé *</label>
            <input
              required
              type="text"
              value={newExp.label}
              onChange={(e) => setNewExp({ ...newExp, label: e.target.value })}
              placeholder="Ex. Rouleaux papier thermique 80mm"
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Date</label>
              <input
                type="date"
                value={newExp.date}
                onChange={(e) => setNewExp({ ...newExp, date: e.target.value })}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Montant (DA) *
              </label>
              <input
                required
                type="number"
                min={1}
                value={newExp.amount || ''}
                onChange={(e) => setNewExp({ ...newExp, amount: Number(e.target.value) || 0 })}
                placeholder="0"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Catégorie *</label>
              {!addingCat ? (
                <div className="flex gap-1.5">
                  <select
                    required
                    value={newExp.category}
                    onChange={(e) => setNewExp({ ...newExp, category: e.target.value })}
                    className="flex-1 rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Choisir une catégorie…</option>
                    {allExpenseCategories.map((c) => (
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
                    className="flex-1 rounded-md border border-line bg-canvas px-2.5 py-2 text-xs text-ink placeholder:text-ink-subtle"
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
                    className="rounded-md border border-line px-2 py-2 text-xs text-ink-muted"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Règlement</label>
              <select
                value={newExp.paymentMethod}
                onChange={(e) =>
                  setNewExp({ ...newExp, paymentMethod: e.target.value as PaymentMethod })
                }
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="especes">Espèces</option>
                <option value="virement">Virement</option>
                <option value="carte">Carte CIB / Edahabia</option>
                <option value="cheque">Chèque</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">
              N° facture / référence
            </label>
            <input
              type="text"
              value={newExp.reference}
              onChange={(e) => setNewExp({ ...newExp, reference: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => {
                setExpenseModal(false);
                setAddingCat(false);
              }}
              className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={!newExp.label.trim() || !newExp.category || newExp.amount <= 0}
              className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-45"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Supprimer la dépense"
        itemLabel={
          deleteTarget ? `${deleteTarget.label} (${formatDZD(deleteTarget.amount)})` : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteExpense(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
