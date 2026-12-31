import { useMemo, useState } from 'react';
import { Eye, Plus, Search, Trash2 } from 'lucide-react';
import type { Client, CustomerOrder, Sale, UserRole } from '../types';
import { formatDateShort, formatDZD, formatPhone, getOrderDueAlert, nextId } from '../utils/format';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { Modal } from './Modal';
import { ViewModeToggle, type ViewMode } from './ViewModeToggle';

interface ClientsViewProps {
  clients: Client[];
  sales: Sale[];
  orders: CustomerOrder[];
  role: UserRole;
  onSaveClient: (client: Client, isNew: boolean) => void;
  onDeleteClient: (clientId: string) => void;
}

export function ClientsView({
  clients,
  sales,
  orders,
  role,
  onSaveClient,
  onDeleteClient,
}: ClientsViewProps) {
  const [segment, setSegment] = useState<'tous' | 'particulier' | 'professionnel'>('tous');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Client | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

  const clientMetrics = useMemo(() => {
    const map = new Map<string, { spent: number; count: number; lastDate: string }>();
    clients.forEach((c) => {
      const cSales = sales.filter((s) => s.clientId === c.id);
      const spent = cSales.reduce((a, s) => a + s.total, 0);
      const lastDate = cSales[0]?.date ?? c.createdAt;
      map.set(c.id, { spent, count: cSales.length, lastDate });
    });
    return map;
  }, [clients, sales]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    return clients.filter((c) => {
      const segOk = segment === 'tous' || c.type === segment;
      const phoneDigits = c.phone.replace(/\D/g, '');
      const qOk =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (qDigits.length >= 2 && phoneDigits.includes(qDigits)) ||
        c.wilaya.toLowerCase().includes(q) ||
        (c.company ?? '').toLowerCase().includes(q);
      return segOk && qOk;
    });
  }, [clients, segment, search]);

  const openNew = () => {
    setIsCreating(true);
    setEditing({
      id: nextId('cli'),
      name: '',
      type: 'particulier',
      company: '',
      phone: '',
      email: '',
      wilaya: '',
      address: '',
      discountPercent: 0,
      loyaltyPoints: 0,
      notes: '',
      createdAt: new Date().toISOString(),
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    onSaveClient(editing, isCreating);
    setEditing(null);
    setIsCreating(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Fichier client</h1>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {clients.length} clients enregistrés ·{' '}
            {clients.filter((c) => c.type === 'professionnel').length} professionnels / architectes
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Nouveau client
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-line bg-surface p-1">
          {[
            { id: 'tous', label: 'Tous' },
            { id: 'particulier', label: 'Particuliers' },
            { id: 'professionnel', label: 'Professionnels' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSegment(t.id as typeof segment)}
              className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                segment === t.id
                  ? 'bg-seg-active text-seg-active-ink'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom, téléphone, wilaya ou société…"
              className="w-full rounded-md border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle"
            />
          </div>
          <ViewModeToggle value={viewMode} onChange={setViewMode} modes={['list', 'grid']} />
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas text-ink-muted">
                  <th className="px-5 py-3 font-medium">Client</th>
                  <th className="px-3 py-3 font-medium">Contact</th>
                  <th className="px-3 py-3 font-medium">Wilaya</th>
                  <th className="px-3 py-3 text-right font-medium">Remise</th>
                  <th className="px-3 py-3 text-right font-medium">Achats cumulés</th>
                  <th className="px-3 py-3 text-right font-medium">Fidélité</th>
                  <th className="px-5 py-3 text-right font-medium">Fiche</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((client) => {
                  const stats = clientMetrics.get(client.id) ?? {
                    spent: 0,
                    count: 0,
                    lastDate: client.createdAt,
                  };
                  return (
                    <tr key={client.id} className="hover:bg-surface-muted/60">
                      <td className="px-5 py-3">
                        <div className="font-medium text-ink">{client.name}</div>
                        <div className="text-[11px] text-ink-subtle">
                          {client.type === 'professionnel'
                            ? `Pro${client.company ? ` · ${client.company}` : ''}`
                            : 'Particulier'}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-mono text-[11px] text-ink tabular-nums">
                          {formatPhone(client.phone) || '—'}
                        </div>
                        <div className="text-[11px] text-ink-subtle">{client.email || '—'}</div>
                      </td>
                      <td className="px-3 py-3 text-ink-muted">{client.wilaya}</td>
                      <td className="px-3 py-3 text-right font-mono text-ok tabular-nums">
                        {client.discountPercent > 0 ? `−${client.discountPercent}%` : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                        <div>{formatDZD(stats.spent)}</div>
                        <div className="font-sans text-[10px] font-normal text-ink-subtle">
                          {stats.count} ticket{stats.count > 1 ? 's' : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-ink-muted tabular-nums">
                        {client.loyaltyPoints} pts
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedClient(client)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ouvrir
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((client) => {
            const stats = clientMetrics.get(client.id) ?? {
              spent: 0,
              count: 0,
              lastDate: client.createdAt,
            };
            return (
              <div
                key={client.id}
                className="flex flex-col justify-between rounded-lg border border-line bg-surface p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-ink">
                        {client.name}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {client.type === 'professionnel' ? 'Professionnel' : 'Particulier'} ·{' '}
                        {client.wilaya}
                      </div>
                    </div>
                    {client.discountPercent > 0 && (
                      <span className="font-mono text-xs font-medium text-ok shrink-0">
                        −{client.discountPercent}%
                      </span>
                    )}
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-ink-muted">
                    <div className="font-mono text-ink tabular-nums">
                      {formatPhone(client.phone) || '—'}
                    </div>
                    <div className="truncate">{client.email || '—'}</div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                  <div className="font-mono font-semibold text-ink tabular-nums">
                    {formatDZD(stats.spent)}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedClient(client)}
                    className="font-medium text-accent-text hover:underline"
                  >
                    Ouvrir fiche
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Client Detail Modal */}
      <Modal
        open={Boolean(selectedClient)}
        onClose={() => setSelectedClient(null)}
        title={selectedClient?.name ?? ''}
        subtitle={
          selectedClient
            ? `${selectedClient.type === 'professionnel' ? 'Client professionnel' : 'Particulier'} · ${selectedClient.wilaya}`
            : ''
        }
        maxWidthClass="max-w-2xl"
        footer={
          selectedClient && (
            <>
              {role === 'gerant' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedClient;
                    setSelectedClient(null);
                    setDeleteTarget(target);
                  }}
                  className="mr-auto inline-flex items-center gap-1.5 rounded-md border border-danger/35 px-3 py-2 text-xs font-medium text-danger hover:bg-danger-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Supprimer
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setEditing({ ...selectedClient });
                  setSelectedClient(null);
                }}
                className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Modifier la fiche
              </button>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
              >
                Fermer
              </button>
            </>
          )
        }
      >
        {selectedClient && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 gap-4 rounded-md border border-line bg-canvas p-4 sm:grid-cols-2">
              <div>
                <div className="text-ink-subtle">Téléphone</div>
                <div className="mt-0.5 font-mono font-medium text-ink tabular-nums">
                  {formatPhone(selectedClient.phone) || '—'}
                </div>
              </div>
              <div>
                <div className="text-ink-subtle">E-mail</div>
                <div className="mt-0.5 font-medium text-ink">
                  {selectedClient.email || '—'}
                </div>
              </div>
              <div>
                <div className="text-ink-subtle">Adresse</div>
                <div className="mt-0.5 text-ink">
                  {selectedClient.address || '—'}, {selectedClient.wilaya}
                </div>
              </div>
              <div>
                <div className="text-ink-subtle">Avantages</div>
                <div className="mt-0.5 font-mono text-ink tabular-nums">
                  Remise {selectedClient.discountPercent}% · {selectedClient.loyaltyPoints} pts
                  fidélité
                </div>
              </div>
              {selectedClient.notes && (
                <div className="sm:col-span-2 border-t border-line pt-2.5">
                  <div className="text-ink-subtle">Notes & préférences déco</div>
                  <div className="mt-0.5 text-ink">{selectedClient.notes}</div>
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 font-semibold text-ink">Historique des achats en caisse</h3>
              {sales.filter((s) => s.clientId === selectedClient.id).length === 0 ? (
                <p className="text-ink-muted">Aucun achat enregistré pour ce client.</p>
              ) : (
                <div className="divide-y divide-line rounded-md border border-line">
                  {sales
                    .filter((s) => s.clientId === selectedClient.id)
                    .map((s) => (
                      <div key={s.id} className="flex items-center justify-between px-4 py-2.5">
                        <div>
                          <div className="font-mono font-medium text-ink">
                            {s.receiptNumber}
                          </div>
                          <div className="text-[11px] text-ink-subtle">
                            {formatDateShort(s.date)}
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          {formatDZD(s.total)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 font-semibold text-ink">Commandes & devis associés</h3>
              {orders.filter((o) => o.clientId === selectedClient.id).length === 0 ? (
                <p className="text-ink-muted">Aucune commande ou devis associé.</p>
              ) : (
                <div className="divide-y divide-line rounded-md border border-line">
                  {orders
                    .filter((o) => o.clientId === selectedClient.id)
                    .map((o) => {
                      const dueAlert = getOrderDueAlert(o);
                      return (
                        <div key={o.id} className="flex items-center justify-between px-4 py-2.5">
                          <div>
                            <div className="font-mono font-medium text-ink">
                              {o.reference} · {o.kind === 'commande' ? 'Commande' : 'Devis'}
                            </div>
                            <div className="text-[11px] text-ink-subtle">
                              Échéance {formatDateShort(o.dueDate)}
                              {dueAlert && (
                                <span
                                  className={`font-semibold ${
                                    dueAlert.level === 'overdue'
                                      ? 'text-danger'
                                      : dueAlert.level === 'today'
                                        ? 'text-warn'
                                        : 'text-ink-muted'
                                  }`}
                                >
                                  {' '}· {dueAlert.label}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-ink tabular-nums">
                            {formatDZD(o.total)}
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Client Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => {
          setEditing(null);
          setIsCreating(false);
        }}
        title={isCreating ? 'Nouveau client' : `Modifier — ${editing?.name}`}
        maxWidthClass="max-w-lg"
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">Nom complet *</label>
                <input
                  required
                  type="text"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Type</label>
                <select
                  value={editing.type}
                  onChange={(e) =>
                    setEditing({ ...editing, type: e.target.value as Client['type'] })
                  }
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                >
                  <option value="particulier">Particulier</option>
                  <option value="professionnel">Professionnel / Décorateur</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Remise habituelle (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={editing.discountPercent || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, discountPercent: Number(e.target.value) || 0 })
                  }
                  placeholder="0"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
                />
              </div>
              {editing.type === 'professionnel' && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-ink">
                    Société / Studio
                  </label>
                  <input
                    type="text"
                    value={editing.company ?? ''}
                    onChange={(e) => setEditing({ ...editing, company: e.target.value })}
                    className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Téléphone</label>
                <input
                  type="text"
                  inputMode="tel"
                  value={formatPhone(editing.phone)}
                  onChange={(e) => setEditing({ ...editing, phone: formatPhone(e.target.value) })}
                  placeholder="Ex. 05 50 12 34 56"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Wilaya</label>
                <input
                  type="text"
                  value={editing.wilaya}
                  onChange={(e) => setEditing({ ...editing, wilaya: e.target.value })}
                  placeholder="Ex. Alger"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">E-mail</label>
                <input
                  type="email"
                  value={editing.email}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">Adresse</label>
                <input
                  type="text"
                  value={editing.address}
                  onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Notes & préférences
                </label>
                <textarea
                  rows={2}
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <div>
                {!isCreating && role === 'gerant' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = editing;
                      setEditing(null);
                      setIsCreating(false);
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
                    setEditing(null);
                    setIsCreating(false);
                  }}
                  className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  Enregistrer
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Supprimer la fiche client"
        itemLabel={deleteTarget?.name ?? ''}
        warning={(() => {
          if (!deleteTarget) return undefined;
          const sCount = sales.filter((s) => s.clientId === deleteTarget.id).length;
          const oCount = orders.filter((o) => o.clientId === deleteTarget.id).length;
          const parts: string[] = [];
          if (sCount > 0) parts.push(`${sCount} vente(s)`);
          if (oCount > 0) parts.push(`${oCount} commande(s)/devis`);
          if (parts.length === 0) return undefined;
          return `Ce client est lié à ${parts.join(' et ')}. Les anciens tickets et commandes conserveront son nom et son téléphone.`;
        })()}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteClient(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
