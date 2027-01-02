import { Printer, X } from 'lucide-react';
import type { CustomerOrder, OrderPayment, StoreSettings } from '../types';
import { formatDateTime, formatDZD, formatPhone, paymentMethodLabel } from '../utils/format';
import { BarcodeSvg } from './BarcodeSvg';
import { DemoWatermark } from './DemoWatermark';

export interface PaymentReceiptPayload {
  order: CustomerOrder;
  payments: OrderPayment[];
  paidBefore: number;
  paidAfter: number;
  mode: 'single' | 'batch' | 'summary';
  cashier: string;
}

interface PrintPaymentReceiptModalProps {
  receipt: PaymentReceiptPayload | null;
  settings: StoreSettings;
  onClose: () => void;
}

export function PrintPaymentReceiptModal({
  receipt,
  settings,
  onClose,
}: PrintPaymentReceiptModalProps) {
  if (!receipt) return null;

  const { order, payments, paidBefore, paidAfter, mode, cashier } = receipt;
  const widthClass = settings.receiptWidth === '58mm' ? 'w-[240px]' : 'w-[310px]';
  const amountThisReceipt = payments.reduce((acc, p) => acc + p.amount, 0);
  const remaining = Math.max(0, order.total - paidAfter);
  const receiptDate =
    payments.length > 0 ? payments[payments.length - 1].date : order.date;
  const docTitle =
    mode === 'summary' ? 'RÉCAPITULATIF DES VERSEMENTS' : 'REÇU DE VERSEMENT';
  const barcodeSeed = `${order.reference}-${payments.length}-${Math.round(amountThisReceipt)}`
    .replace(/[^0-9]/g, '')
    .padEnd(13, '0')
    .slice(0, 13);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px] print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="Aperçu du reçu de versement"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-lg border border-line bg-canvas print:block print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-none print:bg-white">
        <div className="flex items-center justify-between border-b border-line bg-surface px-5 py-3.5 no-print">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              {mode === 'summary' ? 'Récapitulatif des versements' : 'Reçu de versement'}
            </h2>
            <p className="text-xs text-ink-muted">
              Format {settings.receiptWidth} · {order.reference}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex justify-center overflow-y-auto p-6 print:block print:overflow-visible print:p-0">
          {/* Paper ticket stays pure white for realistic thermal print output */}
          <div
            className={`print-area relative mx-auto ${widthClass} rounded-sm border border-line-strong bg-white p-5 font-mono text-[11px] leading-relaxed text-[#111111]`}
          >
            <DemoWatermark />
            <div className="text-center">
              <div className="font-display text-2xl font-semibold tracking-tight text-[#111111]">
                {settings.storeName}
              </div>
              <div className="mt-0.5 text-[10px] text-[#444444]">{settings.tagline}</div>
              <div className="mt-2 text-[10px] text-[#333333]">
                {settings.address}, {settings.wilaya}
              </div>
              <div className="text-[10px] text-[#333333]">Tél : {formatPhone(settings.phone)}</div>
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="text-center text-[11px] font-bold tracking-wide text-[#111111]">
              {docTitle}
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="space-y-0.5 text-[10px]">
              <div className="flex justify-between gap-2">
                <span>Commande</span>
                <span className="font-semibold tabular-nums">{order.reference}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Date</span>
                <span className="tabular-nums">{formatDateTime(receiptDate)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Client</span>
                <span className="truncate font-medium">{order.clientName}</span>
              </div>
              {order.clientPhone && (
                <div className="flex justify-between gap-2">
                  <span>Tél</span>
                  <span className="tabular-nums">{formatPhone(order.clientPhone)}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span>Caissier</span>
                <span>{cashier}</span>
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="mb-1.5 text-[10px] font-semibold uppercase text-[#444444]">
              Articles commandés
            </div>
            <div className="space-y-1 text-[10px]">
              {order.items.map((item) => (
                <div key={`${item.productId}-${item.sku}`} className="flex justify-between gap-2">
                  <span className="truncate">
                    {item.qty}× {item.name}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {formatDZD(item.qty * item.unitPrice)}
                  </span>
                </div>
              ))}
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="mb-1.5 text-[10px] font-semibold uppercase text-[#444444]">
              {mode === 'summary' ? 'Détail des versements' : 'Versement enregistré'}
            </div>
            <div className="space-y-1.5 text-[10px]">
              {payments.map((p, idx) => (
                <div key={p.id} className="space-y-0.5">
                  <div className="flex justify-between gap-2 font-semibold text-[#111111]">
                    <span>
                      {mode === 'summary' ? `#${idx + 1} · ` : ''}
                      {paymentMethodLabel(p.method)}
                    </span>
                    <span className="tabular-nums">{formatDZD(p.amount)}</span>
                  </div>
                  <div className="flex justify-between gap-2 text-[9px] text-[#555555]">
                    <span className="tabular-nums">{formatDateTime(p.date)}</span>
                    {p.note && <span className="truncate">{p.note}</span>}
                  </div>
                </div>
              ))}
            </div>

            {mode !== 'single' && (
              <div className="mt-2 flex justify-between border-t border-[#111111] pt-1.5 text-[12px] font-semibold tabular-nums">
                <span>{mode === 'summary' ? 'TOTAL VERSÉ' : 'REÇU CE JOUR'}</span>
                <span>{formatDZD(amountThisReceipt)}</span>
              </div>
            )}

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span>Total commande</span>
                <span>{formatDZD(order.total)}</span>
              </div>
              {mode !== 'summary' && paidBefore > 0 && (
                <div className="flex justify-between text-[10px] text-[#444444]">
                  <span>Versé précédemment</span>
                  <span>{formatDZD(paidBefore)}</span>
                </div>
              )}
              {mode === 'single' && (
                <div className="flex justify-between font-semibold">
                  <span>Ce versement</span>
                  <span>{formatDZD(amountThisReceipt)}</span>
                </div>
              )}
              <div className="flex justify-between text-[10px]">
                <span>Total cumulé versé</span>
                <span>{formatDZD(paidAfter)}</span>
              </div>
              <div className="flex justify-between border-t border-[#111111] pt-1.5 text-[13px] font-semibold">
                <span>{remaining === 0 ? 'STATUT' : 'RESTE À PAYER'}</span>
                <span>{remaining === 0 ? 'SOLDÉ' : formatDZD(remaining)}</span>
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="px-4">
              <BarcodeSvg value={barcodeSeed} height={26} />
            </div>

            <div className="mt-2.5 text-center text-[9.5px] leading-snug text-[#444444] whitespace-pre-line">
              {settings.receiptFooter}
            </div>
            <div className="mt-1.5 text-center text-[9px] text-[#666666]">
              Conservez ce reçu comme justificatif de paiement.
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3.5 no-print">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-line-strong bg-transparent px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
          >
            Fermer
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimer le reçu
          </button>
        </div>
      </div>
    </div>
  );
}
