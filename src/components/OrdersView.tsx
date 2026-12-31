import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  Client,
  CustomerOrder,
  LineItem,
  OrderPayment,
  OrderStatus,
  PaymentMethod,
  Product,
  UserRole,
} from '../types';
import {
  formatDateShort,
  formatDateTime,
  formatDZD,
  formatPhone,
  getOrderDueAlert,
  nextId,
  orderStatusLabel,
  orderStatusTone,
  paymentMethodLabel,
} from '../utils/format';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { Modal } from './Modal';
import { ViewModeToggle, type ViewMode } from './ViewModeToggle';
import type { PaymentReceiptPayload } from './PrintPaymentReceiptModal';

interface OrdersViewProps {
  orders: CustomerOrder[];
  clients: Client[];
  products: Product[];
  role: UserRole;
  onSaveOrder: (order: CustomerOrder, isEditing: boolean) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onAddOrderPayment: (orderId: string, payment: OrderPayment, markDelivered: boolean) => void;
  onConvertQuoteToOrder: (orderId: string) => void;
  onDeleteOrder: (orderId: string) => void;
  onPrintPaymentReceipt: (payload: PaymentReceiptPayload) => void;
}

const ORDER_STATUSES: OrderStatus[] = [
  'en_attente',
  'commande_fournisseur',
  'recu_boutique',
  'pret',
  'livre',
  'annule',
];

function getOrderPayments(order: CustomerOrder): OrderPayment[] {
  if (order.payments && order.payments.length > 0) return order.payments;
  if (order.depositPaid > 0) {
    return [
      {
        id: `legacy-${order.id}`,
        date: order.date,
        amount: order.depositPaid,
        method: 'especes',
        note: 'Acompte initial',
      },
    ];
  }
  return [];
}

export function OrdersView({
  orders,
  clients,
  products,
  role,
  onSaveOrder,
  onUpdateOrderStatus,
  onAddOrderPayment,
  onConvertQuoteToOrder,
  onDeleteOrder,
  onPrintPaymentReceipt,
}: OrdersViewProps) {
  const [tab, setTab] = useState<'commande' | 'devis'>('commande');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [search, setSearch] = useState('');
  const [onlyUrgent, setOnlyUrgent] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomerOrder | null>(null);

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<CustomerOrder | null>(null);
  const [newKind, setNewKind] = useState<'commande' | 'devis'>('commande');
  const [clientId, setClientId] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [deliveryMode, setDeliveryMode] = useState<'retrait' | 'livraison'>('retrait');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [initialDeposit, setInitialDeposit] = useState<number>(0);
  const [initialDepositMethod, setInitialDepositMethod] = useState<PaymentMethod>('especes');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [selectedProdId, setSelectedProdId] = useState('');

  // Versements Modal state
  const [paymentOrderId, setPaymentOrderId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('especes');
  const [payNote, setPayNote] = useState('');
  const [pendingPayments, setPendingPayments] = useState<OrderPayment[]>([]);
  const [markDelivered, setMarkDelivered] = useState(true);
  const [printPromptPayload, setPrintPromptPayload] = useState<PaymentReceiptPayload | null>(null);

  const cashierLabel = role === 'gerant' ? 'Gérant' : 'Vendeur';

  const paymentOrder = useMemo(
    () => (paymentOrderId ? orders.find((o) => o.id === paymentOrderId) ?? null : null),
    [orders, paymentOrderId]
  );

  const alertStats = useMemo(() => {
    let overdue = 0;
    let today = 0;
    for (const o of orders) {
      const alert = getOrderDueAlert(o);
      if (alert?.level === 'overdue') overdue += 1;
      else if (alert?.level === 'today') today += 1;
    }
    return { overdue, today, urgent: overdue + today };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((o) => {
      if (o.kind !== tab) return false;
      if (tab === 'commande' && onlyUrgent) {
        const alert = getOrderDueAlert(o);
        if (!alert || (alert.level !== 'overdue' && alert.level !== 'today')) return false;
      }
      if (!q) return true;
      return (
        o.reference.toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
    if (tab !== 'commande') return list;
    return [...list].sort((a, b) => {
      const aa = getOrderDueAlert(a);
      const ab = getOrderDueAlert(b);
      const rank = (x: ReturnType<typeof getOrderDueAlert>) =>
        !x ? 3 : x.level === 'overdue' ? 0 : x.level === 'today' ? 1 : 2;
      const diff = rank(aa) - rank(ab);
      if (diff !== 0) return diff;
      if (aa && ab) return aa.daysDelta - ab.daysDelta;
      return 0;
    });
  }, [orders, tab, search, onlyUrgent]);

  const commandesCount = orders.filter((o) => o.kind === 'commande').length;
  const devisCount = orders.filter((o) => o.kind === 'devis').length;
  const totalBalanceDue = orders
    .filter((o) => o.kind === 'commande' && o.status !== 'annule')
    .reduce((acc, o) => acc + Math.max(0, o.total - o.depositPaid), 0);

  const openCreate = (kind: 'commande' | 'devis') => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setEditingOrder(null);
    setNewKind(kind);
    setClientId('');
    setDueDate(d.toISOString().slice(0, 10));
    setItems([]);
    setSelectedProdId('');
    setInitialDeposit(0);
    setInitialDepositMethod('especes');
    setDiscountPercent(0);
    setNotes('');
    setDeliveryMode('retrait');
    setDeliveryAddress('');
    setModalOpen(true);
  };

  const openEdit = (order: CustomerOrder) => {
    setEditingOrder(order);
    setNewKind(order.kind);
    setClientId(order.clientId);
    setDueDate(order.dueDate);
    setItems(order.items.map((i) => ({ ...i })));
    setSelectedProdId('');
    setDiscountPercent(order.discountPercent ?? 0);
    setDeliveryMode(order.deliveryMode);
    setDeliveryAddress(order.deliveryMode === 'livraison' ? order.deliveryAddress : '');
    setNotes(order.notes);
    setModalOpen(true);
  };

  const openPayments = (order: CustomerOrder) => {
    setPaymentOrderId(order.id);
    setPayAmount('');
    setPayMethod('especes');
    setPayNote('');
    setPendingPayments([]);
    setMarkDelivered(true);
  };

  const addLineItem = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) => (i.productId === prod.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          qty: 1,
          unitPrice: prod.salePrice,
        },
      ];
    });
    setSelectedProdId('');
  };

  const formSubtotal = items.reduce((acc, i) => acc + i.qty * i.unitPrice, 0);
  const clampedDiscountPct = Math.max(0, Math.min(100, discountPercent));
  const formDiscountAmount = Math.round((formSubtotal * clampedDiscountPct) / 100);
  const formTotal = Math.max(0, formSubtotal - formDiscountAmount);

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const client = clients.find((c) => c.id === clientId);
    if (!client || items.length === 0) return;

    if (editingOrder) {
      const existingPayments = getOrderPayments(editingOrder);
      const updatedOrder: CustomerOrder = {
        ...editingOrder,
        dueDate,
        clientId: client.id,
        clientName: client.name,
        clientPhone: client.phone,
        items,
        subtotal: formSubtotal,
        discountPercent: clampedDiscountPct,
        discountAmount: formDiscountAmount,
        total: formTotal,
        payments: existingPayments,
        deliveryMode,
        deliveryAddress:
          deliveryMode === 'retrait'
            ? 'Retrait boutique'
            : deliveryAddress.trim() || `${client.address}, ${client.wilaya}`,
        notes: notes.trim(),
      };
      onSaveOrder(updatedOrder, true);
      setModalOpen(false);
      setEditingOrder(null);
      return;
    }

    const prefix = newKind === 'commande' ? 'CMD' : 'DEV';
    const num = String(orders.length + 90).padStart(3, '0');
    const clampedDeposit =
      newKind === 'commande' ? Math.min(formTotal, Math.max(0, initialDeposit)) : 0;
    const nowIso = new Date().toISOString();
    const payments: OrderPayment[] =
      clampedDeposit > 0
        ? [
            {
              id: nextId('pay'),
              date: nowIso,
              amount: clampedDeposit,
              method: initialDepositMethod,
              note: 'Acompte initial',
            },
          ]
        : [];
    const year = new Date().getFullYear();
    const order: CustomerOrder = {
      id: nextId('ord'),
      reference: `${prefix}-${year}-${num}`,
      kind: newKind,
      date: nowIso,
      dueDate,
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      items,
      subtotal: formSubtotal,
      discountPercent: clampedDiscountPct,
      discountAmount: formDiscountAmount,
      total: formTotal,
      depositPaid: clampedDeposit,
      payments,
      deliveryMode,
      deliveryAddress:
        deliveryMode === 'retrait'
          ? 'Retrait boutique'
          : deliveryAddress.trim() || `${client.address}, ${client.wilaya}`,
      status: 'en_attente',
      notes: notes.trim(),
    };
    onSaveOrder(order, false);
    setModalOpen(false);
    setTab(newKind);
  };

  const handleStagePayment = () => {
    if (!paymentOrder) return;
    const baseRemaining = Math.max(0, paymentOrder.total - paymentOrder.depositPaid);
    const stagedTotal = pendingPayments.reduce((a, p) => a + p.amount, 0);
    const remainingAfterPending = Math.max(0, baseRemaining - stagedTotal);
    const parsed = Math.min(remainingAfterPending, Math.max(0, Number(payAmount) || 0));
    if (parsed <= 0) return;

    const staged: OrderPayment = {
      id: nextId('pay'),
      date: new Date().toISOString(),
      amount: parsed,
      method: payMethod,
      note: payNote.trim() || undefined,
    };
    setPendingPayments((prev) => [...prev, staged]);
    setPayAmount('');
    setPayNote('');
  };

  const handleSubmitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentOrder) return;
    const baseRemaining = Math.max(0, paymentOrder.total - paymentOrder.depositPaid);
    const stagedTotal = pendingPayments.reduce((a, p) => a + p.amount, 0);
    const remainingAfterPending = Math.max(0, baseRemaining - stagedTotal);
    const typedAmount = Math.min(remainingAfterPending, Math.max(0, Number(payAmount) || 0));

    const toCommit: OrderPayment[] = [...pendingPayments];
    if (typedAmount > 0) {
      toCommit.push({
        id: nextId('pay'),
        date: new Date().toISOString(),
        amount: typedAmount,
        method: payMethod,
        note: payNote.trim() || undefined,
      });
    }
    if (toCommit.length === 0) return;

    const paidBefore = paymentOrder.depositPaid;
    let runningPaid = paidBefore;
    toCommit.forEach((payment) => {
      runningPaid += payment.amount;
      const settlesOrder = runningPaid >= paymentOrder.total;
      onAddOrderPayment(paymentOrder.id, payment, settlesOrder && markDelivered);
    });

    const paidAfter = Math.min(paymentOrder.total, runningPaid);
    const existingPayments = getOrderPayments(paymentOrder);
    const orderSnapshot: CustomerOrder = {
      ...paymentOrder,
      depositPaid: paidAfter,
      payments: [...existingPayments, ...toCommit],
    };

    setPrintPromptPayload({
      order: orderSnapshot,
      payments: toCommit,
      paidBefore,
      paidAfter,
      mode: toCommit.length > 1 ? 'batch' : 'single',
      cashier: cashierLabel,
    });

    setPendingPayments([]);
    setPayAmount('');
    setPayNote('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Commandes clients & Devis
          </h1>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {commandesCount} commandes · {devisCount} devis · Soldes restants à encaisser :{' '}
            <span className="font-mono font-semibold text-warn">
              {formatDZD(totalBalanceDue)}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openCreate('devis')}
            className="rounded-md border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
          >
            Nouveau devis
          </button>
          <button
            type="button"
            onClick={() => openCreate('commande')}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouvelle commande
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setTab('commande')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'commande'
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Commandes clients ({commandesCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('devis')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'devis'
                ? 'bg-seg-active text-seg-active-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Devis ({devisCount})
          </button>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Référence, client ou article…"
              className="w-full rounded-md border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle"
            />
          </div>
          <ViewModeToggle value={viewMode} onChange={setViewMode} modes={['list', 'grid']} />
        </div>
      </div>

      {tab === 'commande' && alertStats.urgent > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
            alertStats.overdue > 0
              ? 'border-danger/40 bg-danger/10 text-danger'
              : 'border-warn/40 bg-warn/10 text-warn'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {alertStats.overdue > 0 &&
                `${alertStats.overdue} commande${alertStats.overdue > 1 ? 's' : ''} en retard`}
              {alertStats.overdue > 0 && alertStats.today > 0 ? ' · ' : ''}
              {alertStats.today > 0 &&
                `${alertStats.today} à échéance aujourd’hui`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOnlyUrgent((prev) => !prev)}
            className="rounded-md border border-current/30 bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap"
          >
            {onlyUrgent ? 'Afficher toutes' : 'Filtrer les urgentes'}
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface p-10 text-center">
          <p className="text-sm font-medium text-ink">
            {tab === 'commande' ? 'Aucune commande trouvée' : 'Aucun devis trouvé'}
          </p>
          <button
            type="button"
            onClick={() => openCreate(tab)}
            className="mt-3 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
          >
            Créer {tab === 'commande' ? 'une commande' : 'un devis'}
          </button>
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : 'space-y-3'}>
          {filtered.map((order) => {
            const balance = Math.max(0, order.total - order.depositPaid);
            const paymentsList = getOrderPayments(order);
            const dueAlert = getOrderDueAlert(order);
            const cardAccent =
              dueAlert?.level === 'overdue'
                ? 'border-l-4 border-l-danger'
                : dueAlert?.level === 'today'
                  ? 'border-l-4 border-l-warn'
                  : '';
            return (
              <div
                key={order.id}
                className={`flex flex-col justify-between rounded-lg border border-line bg-surface p-5 transition-colors hover:border-line-strong ${cardAccent}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-ink tabular-nums">
                        {order.reference}
                      </span>
                      <span aria-hidden="true" className="text-line-strong">·</span>
                      <span className="font-semibold text-ink">{order.clientName}</span>
                      <span aria-hidden="true" className="text-line-strong">·</span>
                      <span className="font-mono text-ink-muted tabular-nums">
                        {formatPhone(order.clientPhone)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-muted">
                      <span>Échéance {formatDateShort(order.dueDate)}</span>
                      {dueAlert && (
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            dueAlert.level === 'overdue'
                              ? 'text-danger'
                              : dueAlert.level === 'today'
                                ? 'text-warn'
                                : 'text-ink-muted'
                          }`}
                        >
                          <span aria-hidden="true" className="text-line-strong font-normal">·</span>
                          {dueAlert.level !== 'soon' && <AlertTriangle className="h-3 w-3" />}
                          {dueAlert.label}
                        </span>
                      )}
                      <span aria-hidden="true" className="text-line-strong">·</span>
                      <span>
                        {order.deliveryMode === 'retrait'
                          ? 'Retrait boutique'
                          : `Livraison : ${order.deliveryAddress}`}
                      </span>
                      {order.notes ? <span>· {order.notes}</span> : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(order)}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap"
                    >
                      <Pencil className="h-3 w-3" />
                      Modifier
                    </button>
                    {(order.kind === 'devis' || order.depositPaid === 0) && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(order)}
                        title={
                          order.kind === 'devis'
                            ? 'Supprimer ce devis'
                            : 'Supprimer cette commande sans versement'
                        }
                        aria-label={`Supprimer ${order.reference}`}
                        className="inline-flex items-center rounded-md border border-danger/30 bg-canvas p-1.5 text-danger hover:bg-danger-soft"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {tab === 'commande' ? (
                      <select
                        value={order.status}
                        onChange={(e) =>
                          onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                        }
                        aria-label={`Statut ${order.reference}`}
                        className={`rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium ${orderStatusTone(order.status)}`}
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s} className="text-ink bg-surface">
                            {orderStatusLabel(s)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onConvertQuoteToOrder(order.id)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap"
                      >
                        Convertir en commande
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1 text-xs">
                    {order.items.map((item) => (
                      <div
                        key={`${order.id}-${item.productId}`}
                        className="flex items-center gap-2 text-ink"
                      >
                        <span className="font-mono text-ink-muted tabular-nums">{item.qty}×</span>
                        <span>{item.name}</span>
                        <span className="font-mono text-ink-subtle tabular-nums">
                          ({formatDZD(item.unitPrice)})
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-right tabular-nums">
                    <div>
                      <div className="text-[11px] text-ink-subtle">Total</div>
                      <div className="font-mono text-sm font-semibold text-ink">
                        {formatDZD(order.total)}
                      </div>
                      {(order.discountAmount ?? 0) > 0 && (
                        <div className="font-mono text-[10px] font-medium text-ok">
                          Remise {order.discountPercent ? `−${order.discountPercent}% ` : ''}
                          (−{formatDZD(order.discountAmount ?? 0)})
                        </div>
                      )}
                    </div>
                    {tab === 'commande' && (
                      <>
                        <div>
                          <div className="text-[11px] text-ink-subtle">
                            Versé ({paymentsList.length})
                          </div>
                          <div className="font-mono text-sm font-medium text-ok">
                            {formatDZD(order.depositPaid)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-ink-subtle">Solde restant</div>
                          <div
                            className={`font-mono text-sm font-semibold ${
                              balance > 0 ? 'text-warn' : 'text-ok'
                            }`}
                          >
                            {balance === 0 ? 'Soldé' : formatDZD(balance)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openPayments(order)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-accent bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent-text hover:opacity-90 whitespace-nowrap"
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          {balance > 0 && order.status !== 'annule' ? 'Versements' : 'Historique'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Order or Quote Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingOrder(null);
        }}
        title={
          editingOrder
            ? `Modifier ${editingOrder.reference}`
            : newKind === 'commande'
              ? 'Nouvelle commande client'
              : 'Nouveau devis client'
        }
        subtitle={
          editingOrder
            ? 'Les versements déjà enregistrés seront conservés.'
            : 'Sélectionnez le client, les articles et l’acompte éventuel en DZD.'
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmitOrder} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Client *</label>
              <select
                required
                value={clientId}
                onChange={(e) => {
                  const nextIdVal = e.target.value;
                  setClientId(nextIdVal);
                  const chosen = clients.find((c) => c.id === nextIdVal);
                  setDiscountPercent(chosen?.discountPercent && chosen.discountPercent > 0 ? chosen.discountPercent : 0);
                }}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="">Choisir un client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.wilaya}){c.discountPercent > 0 ? ` — −${c.discountPercent}%` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                {newKind === 'commande' ? 'Date prévue' : 'Valable jusqu’au'}
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Mode de remise</label>
              <select
                value={deliveryMode}
                onChange={(e) => setDeliveryMode(e.target.value as 'retrait' | 'livraison')}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="retrait">Retrait en boutique</option>
                <option value="livraison">Livraison client</option>
              </select>
            </div>
            {deliveryMode === 'livraison' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Adresse de livraison
                </label>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Adresse, quartier, wilaya…"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>
            )}
          </div>

          <div className="rounded-md border border-line bg-canvas p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="flex-1 rounded-md border border-line bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="">Choisir un article…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatDZD(p.salePrice)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedProdId}
                onClick={addLineItem}
                className="rounded-md bg-seg-active px-3.5 py-2 text-xs font-medium text-seg-active-ink hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
              >
                Ajouter
              </button>
            </div>
            {items.length > 0 && (
              <div className="mt-3 divide-y divide-line rounded border border-line bg-surface">
                {items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <span className="truncate font-medium text-ink">{item.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min={1}
                        value={item.qty}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((i) =>
                              i.productId === item.productId
                                ? { ...i, qty: Math.max(1, Number(e.target.value) || 1) }
                                : i
                            )
                          )
                        }
                        className="w-14 rounded border border-line bg-canvas px-2 py-1 text-right font-mono text-ink tabular-nums"
                      />
                      <span className="w-24 text-right font-mono font-semibold text-ink tabular-nums">
                        {formatDZD(item.qty * item.unitPrice)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.filter((i) => i.productId !== item.productId))
                        }
                        aria-label={`Retirer ${item.name}`}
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {!editingOrder && newKind === 'commande' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">
                    Acompte initial versé (DA)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={formTotal || undefined}
                    value={initialDeposit || ''}
                    onChange={(e) => setInitialDeposit(Number(e.target.value) || 0)}
                    placeholder="0"
                    className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">
                    Mode de règlement de l’acompte
                  </label>
                  <select
                    value={initialDepositMethod}
                    onChange={(e) => setInitialDepositMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  >
                    <option value="especes">Espèces</option>
                    <option value="carte">Carte CIB / Edahabia</option>
                    <option value="virement">Virement</option>
                    <option value="cheque">Chèque</option>
                  </select>
                </div>
              </>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Remise client (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={discountPercent || ''}
                onChange={(e) =>
                  setDiscountPercent(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                }
                placeholder="0"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Notes / précisions
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Couleur souhaitée, chantier, instructions…"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div className="space-y-0.5 text-xs tabular-nums">
              {formDiscountAmount > 0 && (
                <div className="text-[11px] text-ink-muted">
                  Sous-total <span className="font-mono">{formatDZD(formSubtotal)}</span>
                  <span className="mx-1.5 text-line-strong">·</span>
                  <span className="font-medium text-ok">
                    Remise −{clampedDiscountPct}% (−{formatDZD(formDiscountAmount)})
                  </span>
                </div>
              )}
              <div>
                <span className="text-ink-muted">
                  {formDiscountAmount > 0 ? 'Total net : ' : 'Total : '}
                </span>
                <span className="font-mono text-base font-semibold text-ink">
                  {formatDZD(formTotal)}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingOrder(null);
                }}
                className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!clientId || items.length === 0}
                className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-45"
              >
                {editingOrder ? 'Enregistrer les modifications' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Installment Payments (Versements) Modal */}
      <Modal
        open={Boolean(paymentOrder)}
        onClose={() => setPaymentOrderId(null)}
        title={paymentOrder ? `Versements — ${paymentOrder.reference}` : ''}
        subtitle={
          paymentOrder ? `${paymentOrder.clientName} · ${formatPhone(paymentOrder.clientPhone)}` : ''
        }
        maxWidthClass="max-w-lg"
      >
        {paymentOrder && (() => {
          const paymentsList = getOrderPayments(paymentOrder);
          const remaining = Math.max(0, paymentOrder.total - paymentOrder.depositPaid);
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 divide-x divide-line rounded-md border border-line bg-canvas text-center tabular-nums">
                <div className="p-3">
                  <div className="text-[11px] text-ink-subtle">Total</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-ink">
                    {formatDZD(paymentOrder.total)}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-ink-subtle">Total versé</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-ok">
                    {formatDZD(paymentOrder.depositPaid)}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-ink-subtle">Solde restant</div>
                  <div
                    className={`mt-1 font-mono text-sm font-semibold ${
                      remaining > 0 ? 'text-warn' : 'text-ok'
                    }`}
                  >
                    {remaining === 0 ? 'Soldé' : formatDZD(remaining)}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-ink">
                    Historique des versements ({paymentsList.length})
                  </h3>
                  {paymentsList.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onPrintPaymentReceipt({
                          order: paymentOrder,
                          payments: paymentsList,
                          paidBefore: 0,
                          paidAfter: paymentOrder.depositPaid,
                          mode: 'summary',
                          cashier: cashierLabel,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted whitespace-nowrap"
                    >
                      <Printer className="h-3 w-3" />
                      Récapitulatif
                    </button>
                  )}
                </div>
                {paymentsList.length === 0 ? (
                  <p className="rounded-md border border-line bg-canvas p-3 text-ink-muted">
                    Aucun versement enregistré pour le moment.
                  </p>
                ) : (
                  <div className="divide-y divide-line rounded-md border border-line bg-surface">
                    {paymentsList.map((p, idx) => {
                      const cumulativeAtPoint = paymentsList
                        .slice(0, idx + 1)
                        .reduce((acc, item) => acc + item.amount, 0);
                      const paidBeforeLine = Math.max(0, cumulativeAtPoint - p.amount);
                      const paidAfterLine = Math.min(paymentOrder.total, cumulativeAtPoint);
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-ink">
                              {paymentMethodLabel(p.method)}
                              {p.note ? (
                                <span className="font-normal text-ink-muted"> · {p.note}</span>
                              ) : null}
                            </div>
                            <div className="font-mono text-[11px] text-ink-subtle tabular-nums">
                              {formatDateTime(p.date)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-semibold text-ok tabular-nums">
                              + {formatDZD(p.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onPrintPaymentReceipt({
                                  order: paymentOrder,
                                  payments: [p],
                                  paidBefore: paidBeforeLine,
                                  paidAfter: paidAfterLine,
                                  mode: 'single',
                                  cashier: cashierLabel,
                                })
                              }
                              title="Imprimer le reçu de ce versement"
                              aria-label="Imprimer le reçu de ce versement"
                              className="flex h-7 w-7 items-center justify-center rounded border border-line bg-canvas text-ink-muted hover:border-accent hover:text-accent-text"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {remaining > 0 && paymentOrder.status !== 'annule' && (() => {
                const stagedTotal = pendingPayments.reduce((a, p) => a + p.amount, 0);
                const remainingAfterPending = Math.max(0, remaining - stagedTotal);
                const typedVal = Math.max(0, Number(payAmount) || 0);
                const canStage = typedVal > 0 && remainingAfterPending > 0;
                const totalToSaveCount = pendingPayments.length + (typedVal > 0 && remainingAfterPending > 0 ? 1 : 0);

                return (
                  <form
                    onSubmit={handleSubmitPayment}
                    className="space-y-3 rounded-md border border-line bg-canvas p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">Ajouter un versement</span>
                      <span className="text-[11px] text-ink-subtle tabular-nums">
                        Reste : {formatDZD(remainingAfterPending)}
                      </span>
                    </div>

                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                          Montant (DA) *
                        </label>
                        <input
                          required={pendingPayments.length === 0}
                          type="number"
                          min={pendingPayments.length === 0 ? 1 : 0}
                          max={remainingAfterPending || undefined}
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          placeholder="0"
                          className="h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleStagePayment}
                        disabled={!canStage}
                        title="Saisir ce versement"
                        aria-label="Saisir ce versement"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-accent bg-accent-soft text-accent-text transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" />
                      </button>

                      <div className="min-w-0 flex-1">
                        <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                          Mode de règlement
                        </label>
                        <select
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                          className="h-9 w-full rounded-md border border-line bg-surface px-3 text-xs text-ink"
                        >
                          <option value="especes">Espèces</option>
                          <option value="carte">Carte CIB / Edahabia</option>
                          <option value="virement">Virement</option>
                          <option value="cheque">Chèque</option>
                        </select>
                      </div>
                    </div>

                    {remainingAfterPending > 0 && (
                      <div className="flex justify-start">
                        <button
                          type="button"
                          onClick={() => setPayAmount(String(remainingAfterPending))}
                          className="text-[11px] font-medium text-accent-text hover:underline tabular-nums"
                        >
                          Tout solder ({formatDZD(remainingAfterPending)})
                        </button>
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                        Remarque (optionnel)
                      </label>
                      <input
                        type="text"
                        value={payNote}
                        onChange={(e) => setPayNote(e.target.value)}
                        placeholder="Ex. 2e versement, reçu n°…"
                        className="h-9 w-full rounded-md border border-line bg-surface px-3 text-xs text-ink placeholder:text-ink-subtle"
                      />
                    </div>

                    {pendingPayments.length > 0 && (
                      <div className="divide-y divide-line rounded-md border border-accent/40 bg-surface">
                        {pendingPayments.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0 truncate text-ink">
                              <span className="font-medium">{paymentMethodLabel(p.method)}</span>
                              {p.note ? (
                                <span className="text-ink-muted"> · {p.note}</span>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono font-semibold text-accent-text tabular-nums">
                                {formatDZD(p.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingPayments((prev) =>
                                    prev.filter((item) => item.id !== p.id)
                                  )
                                }
                                aria-label="Retirer ce versement"
                                className="rounded p-0.5 text-ink-subtle hover:text-danger"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-[11px] text-ink-muted">
                      <input
                        type="checkbox"
                        checked={markDelivered}
                        onChange={(e) => setMarkDelivered(e.target.checked)}
                        className="rounded border-line accent-accent"
                      />
                      Marquer la commande comme « Livré » si ce versement solde le total
                    </label>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPaymentOrderId(null)}
                        className="rounded-md border border-line-strong px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
                      >
                        Fermer
                      </button>
                      <button
                        type="submit"
                        disabled={totalToSaveCount === 0}
                        className="rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {pendingPayments.length > 1
                          ? `Enregistrer les versements (${totalToSaveCount})`
                          : 'Enregistrer le versement'}
                      </button>
                    </div>
                  </form>
                );
              })()}

              {(remaining === 0 || paymentOrder.status === 'annule') && (
                <div className="flex justify-end border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={() => setPaymentOrderId(null)}
                    className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
                  >
                    Fermer
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* Post-payment print prompt */}
      <Modal
        open={Boolean(printPromptPayload)}
        onClose={() => setPrintPromptPayload(null)}
        title="Versement enregistré"
        subtitle={
          printPromptPayload
            ? `Commande ${printPromptPayload.order.reference} · ${printPromptPayload.order.clientName}`
            : ''
        }
        maxWidthClass="max-w-sm"
      >
        {printPromptPayload && (() => {
          const totalReceivedNow = printPromptPayload.payments.reduce((a, p) => a + p.amount, 0);
          const remainingNow = Math.max(
            0,
            printPromptPayload.order.total - printPromptPayload.paidAfter
          );
          return (
            <div className="space-y-4 text-xs">
              <div className="space-y-1.5 rounded-md border border-line bg-canvas p-3.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Reçu ce jour</span>
                  <span className="font-mono font-semibold text-ok">
                    {formatDZD(totalReceivedNow)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Reste à payer</span>
                  <span
                    className={`font-mono font-semibold ${
                      remainingNow === 0 ? 'text-ok' : 'text-warn'
                    }`}
                  >
                    {remainingNow === 0 ? 'Soldé' : formatDZD(remainingNow)}
                  </span>
                </div>
              </div>
              <p className="text-ink-muted">
                Voulez-vous imprimer le reçu de versement pour le client ?
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPrintPromptPayload(null)}
                  className="rounded-md border border-line-strong bg-transparent px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  Non, fermer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const payload = printPromptPayload;
                    setPrintPromptPayload(null);
                    onPrintPaymentReceipt(payload);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimer le reçu
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'devis' ? 'Supprimer le devis' : 'Supprimer la commande'}
        itemLabel={deleteTarget ? `${deleteTarget.reference} — ${deleteTarget.clientName}` : ''}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteOrder(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
