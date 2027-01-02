import { Printer, X } from 'lucide-react';
import type { SaleReturn, StoreSettings } from '../types';
import { formatDateTime, formatDZD, formatPhone, paymentMethodLabel } from '../utils/format';
import { BarcodeSvg } from './BarcodeSvg';
import { DemoWatermark } from './DemoWatermark';

interface PrintReturnReceiptModalProps {
  saleReturn: SaleReturn | null;
  settings: StoreSettings;
  onClose: () => void;
}

function resolutionTitle(resolution: SaleReturn['resolution']): string {
  switch (resolution) {
    case 'remboursement':
      return 'TICKET DE REMBOURSEMENT';
    case 'avoir':
      return 'BON D’AVOIR CLIENT';
    case 'echange':
      return 'TICKET D’ÉCHANGE';
  }
}

function resolutionTotalLabel(resolution: SaleReturn['resolution']): string {
  switch (resolution) {
    case 'remboursement':
      return 'TOTAL REMBOURSÉ';
    case 'avoir':
      return 'VALEUR DE L’AVOIR';
    case 'echange':
      return 'VALEUR D’ÉCHANGE';
  }
}

export function PrintReturnReceiptModal({
  saleReturn,
  settings,
  onClose,
}: PrintReturnReceiptModalProps) {
  if (!saleReturn) return null;

  const widthClass = settings.receiptWidth === '58mm' ? 'w-[240px]' : 'w-[310px]';
  const barcodeSeed = `${saleReturn.returnNumber}-${Math.round(saleReturn.totalRefund)}`
    .replace(/[^0-9]/g, '')
    .padEnd(13, '0')
    .slice(0, 13);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px] print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="Aperçu du ticket de retour"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-lg border border-line bg-canvas print:block print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-none print:bg-white">
        <div className="flex items-center justify-between border-b border-line bg-surface px-5 py-3.5 no-print">
          <div>
            <h2 className="text-sm font-semibold text-ink">Aperçu ticket de retour</h2>
            <p className="text-xs text-ink-muted">
              Format {settings.receiptWidth} · {saleReturn.returnNumber}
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
              {resolutionTitle(saleReturn.resolution)}
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="space-y-0.5 text-[10px]">
              <div className="flex justify-between gap-2">
                <span>N° Retour</span>
                <span className="font-semibold tabular-nums">{saleReturn.returnNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Ticket origine</span>
                <span className="tabular-nums">{saleReturn.receiptNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Date</span>
                <span className="tabular-nums">{formatDateTime(saleReturn.date)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Client</span>
                <span className="truncate">{saleReturn.clientName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Caissier</span>
                <span>{saleReturn.cashier}</span>
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="mb-1.5 text-[10px] font-semibold uppercase text-[#444444]">
              Articles retournés
            </div>
            <div className="space-y-2">
              {saleReturn.items.map((item) => (
                <div key={`${item.productId}-${item.sku}`}>
                  <div className="font-medium text-[#111111]">{item.name}</div>
                  <div className="flex justify-between text-[10px] text-[#444444] tabular-nums">
                    <span>
                      {item.qty} × {formatDZD(item.unitPrice)}
                    </span>
                    <span className="font-semibold text-[#111111]">
                      {formatDZD(item.qty * item.unitPrice)}
                    </span>
                  </div>
                  <div className="text-[9px] text-[#555555]">
                    {item.restock ? 'Bon état (remis en stock)' : 'Défectueux / casse'}
                  </div>
                </div>
              ))}
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between border-t border-[#111111] pt-1.5 text-[13px] font-semibold">
                <span>{resolutionTotalLabel(saleReturn.resolution)}</span>
                <span>{formatDZD(saleReturn.totalRefund)}</span>
              </div>
              {saleReturn.resolution === 'remboursement' && (
                <div className="flex justify-between pt-1 text-[10px]">
                  <span>Remboursé par</span>
                  <span>{paymentMethodLabel(saleReturn.method)}</span>
                </div>
              )}
              {saleReturn.reason && (
                <div className="pt-1 text-[10px] text-[#333333]">
                  Motif : {saleReturn.reason}
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-[#888888]" />

            <div className="px-4">
              <BarcodeSvg value={barcodeSeed} height={26} />
            </div>

            <div className="mt-2.5 text-center text-[9.5px] leading-snug text-[#444444]">
              {saleReturn.resolution === 'avoir'
                ? 'À présenter en caisse lors d’un prochain achat.'
                : 'Merci pour votre confiance.'}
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
            Imprimer le ticket
          </button>
        </div>
      </div>
    </div>
  );
}
