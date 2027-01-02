import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { LabelFormat, Product, StoreSettings } from '../types';
import { formatDZD } from '../utils/format';
import { BarcodeSvg } from './BarcodeSvg';
import { DemoWatermark } from './DemoWatermark';

interface PrintLabelModalProps {
  product: Product | null;
  products: Product[];
  settings: StoreSettings;
  onSelectProduct: (product: Product) => void;
  onClose: () => void;
}

const FORMAT_META: Record<
  LabelFormat,
  {
    label: string;
    sizeClass: string;
    barcodeH: number;
    barcodeWrapClass: string;
    storeClass: string;
    skuClass: string;
    nameClass: string;
    variantClass: string;
    priceClass: string;
    widthMm: number;
    heightMm: number;
    printClass: string;
  }
> = {
  '45x35': {
    label: '45 × 35 mm (Boutique)',
    sizeClass: 'w-[225px] min-h-[175px] p-2.5',
    barcodeH: 20,
    barcodeWrapClass: 'max-h-[46px] print:max-h-[10.5mm]',
    storeClass: 'text-[11px] print:text-[8.5pt]',
    skuClass: 'text-[8px] print:text-[6pt]',
    nameClass: 'text-[10.5px] print:text-[8pt]',
    variantClass: 'text-[8px] print:text-[6pt]',
    priceClass: 'text-[19px] print:text-[15.5pt]',
    widthMm: 45,
    heightMm: 35,
    printClass: 'print:w-[45mm] print:h-[35mm] print:min-h-0 print:px-[2mm] print:py-[1.5mm]',
  },
  '40x20': {
    label: '40 × 20 mm (Petite)',
    sizeClass: 'w-[190px] min-h-[96px] p-2',
    barcodeH: 15,
    barcodeWrapClass: 'max-h-[30px] print:max-h-[7mm]',
    storeClass: 'text-[9px] print:text-[6.5pt]',
    skuClass: 'text-[7px] print:text-[5.5pt]',
    nameClass: 'text-[8.5px] print:text-[6.5pt]',
    variantClass: 'text-[7px] print:text-[5.5pt]',
    priceClass: 'text-[12px] print:text-[9.5pt]',
    widthMm: 40,
    heightMm: 20,
    printClass: 'print:w-[40mm] print:h-[20mm] print:min-h-0 print:px-[1.5mm] print:py-[1mm]',
  },
  '50x30': {
    label: '50 × 30 mm (Standard)',
    sizeClass: 'w-[240px] min-h-[144px] p-2.5',
    barcodeH: 18,
    barcodeWrapClass: 'max-h-[40px] print:max-h-[9.5mm]',
    storeClass: 'text-[11px] print:text-[8.5pt]',
    skuClass: 'text-[8px] print:text-[6pt]',
    nameClass: 'text-[10.5px] print:text-[8pt]',
    variantClass: 'text-[8px] print:text-[6pt]',
    priceClass: 'text-[17px] print:text-[14pt]',
    widthMm: 50,
    heightMm: 30,
    printClass: 'print:w-[50mm] print:h-[30mm] print:min-h-0 print:px-[2mm] print:py-[1.5mm]',
  },
  '60x40': {
    label: '60 × 40 mm (Grande)',
    sizeClass: 'w-[280px] min-h-[186px] p-3',
    barcodeH: 21,
    barcodeWrapClass: 'max-h-[52px] print:max-h-[12mm]',
    storeClass: 'text-[12.5px] print:text-[9.5pt]',
    skuClass: 'text-[8.5px] print:text-[6.5pt]',
    nameClass: 'text-[12px] print:text-[9.5pt]',
    variantClass: 'text-[9px] print:text-[7pt]',
    priceClass: 'text-[23px] print:text-[18pt]',
    widthMm: 60,
    heightMm: 40,
    printClass: 'print:w-[60mm] print:h-[40mm] print:min-h-0 print:px-[2.5mm] print:py-[2mm]',
  },
};

export function PrintLabelModal({
  product,
  products,
  settings,
  onSelectProduct,
  onClose,
}: PrintLabelModalProps) {
  const [copies, setCopies] = useState(1);
  const [format, setFormat] = useState<LabelFormat>(
    settings.defaultLabelFormat in FORMAT_META ? settings.defaultLabelFormat : '45x35'
  );
  const [showStore, setShowStore] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showSku, setShowSku] = useState(true);

  useEffect(() => {
    setFormat(settings.defaultLabelFormat in FORMAT_META ? settings.defaultLabelFormat : '45x35');
  }, [settings.defaultLabelFormat, product?.id]);

  if (!product) return null;

  const meta = FORMAT_META[format] ?? FORMAT_META['45x35'];
  const labelCount = Math.max(1, Math.min(24, copies));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px] print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="Impression d'étiquettes code-barres"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-line bg-surface text-ink print:block print:max-h-none print:w-auto print:max-w-none print:overflow-visible print:rounded-none print:border-none print:bg-white">
        <div className="flex items-center justify-between border-b border-line px-6 py-4 no-print">
          <div>
            <h2 className="text-base font-semibold text-ink">Studio d’étiquettes code-barres</h2>
            <p className="text-xs text-ink-muted">
              Optimisé pour imprimante thermique d’étiquettes · {meta.label}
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

        <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12 print:block print:overflow-visible">
          <div className="space-y-4 border-b border-line p-5 md:col-span-5 md:border-r md:border-b-0 no-print">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink">Article</label>
              <select
                value={product.id}
                onChange={(e) => {
                  const found = products.find((p) => p.id === e.target.value);
                  if (found) onSelectProduct(found);
                }}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.sku}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink">Format d’étiquette</label>
              <div className="grid grid-cols-1 gap-1.5">
                {(Object.keys(FORMAT_META) as LabelFormat[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormat(f)}
                    className={`rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      format === f
                        ? 'border-accent bg-accent-soft text-accent-text'
                        : 'border-line bg-canvas text-ink-muted hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    {FORMAT_META[f].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink">
                Nombre d’exemplaires (1–24)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={copies}
                onChange={(e) => setCopies(Number(e.target.value) || 1)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink tabular-nums"
              />
            </div>

            <div className="space-y-2 border-t border-line pt-4 text-xs text-ink">
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={showStore}
                  onChange={(e) => setShowStore(e.target.checked)}
                  className="accent-accent"
                />
                Afficher « {settings.storeName} »
              </label>
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={showPrice}
                  onChange={(e) => setShowPrice(e.target.checked)}
                  className="accent-accent"
                />
                Afficher le prix de vente (DA)
              </label>
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={showSku}
                  onChange={(e) => setShowSku(e.target.checked)}
                  className="accent-accent"
                />
                Afficher la référence SKU
              </label>
            </div>
          </div>

          <div className="bg-canvas p-6 md:col-span-7 print:bg-white print:p-0">
            <div className="mb-3 flex items-center justify-between text-xs text-ink-muted no-print">
              <span>Aperçu de la planche ({labelCount} étiquette{labelCount > 1 ? 's' : ''})</span>
              <span className="font-mono tabular-nums">{product.barcode}</span>
            </div>
            <style>
              {`@media print { @page { size: ${meta.widthMm}mm ${meta.heightMm}mm; margin: 0; } }`}
            </style>
            <div className="print-area flex flex-wrap gap-3 print:block print:gap-0">
              {Array.from({ length: labelCount }).map((_, idx) => (
                <div
                  key={idx}
                  className={`relative flex flex-col justify-between overflow-hidden rounded border border-dashed border-[#888F96] bg-white text-black print:rounded-none print:border-none print:break-after-page print:last:break-after-auto ${meta.sizeClass} ${meta.printClass}`}
                >
                  <DemoWatermark compact />
                  <div className="shrink-0">
                    <div className="flex items-baseline justify-between gap-1.5">
                      {showStore && (
                        <span
                          className={`font-sans font-bold leading-none tracking-tight text-black truncate ${meta.storeClass}`}
                        >
                          {settings.storeName}
                        </span>
                      )}
                      {showSku && (
                        <span
                          className={`font-mono font-medium leading-none text-black shrink-0 ${meta.skuClass}`}
                        >
                          {product.sku}
                        </span>
                      )}
                    </div>
                    <div
                      className={`mt-1 font-bold leading-tight text-black line-clamp-1 ${meta.nameClass}`}
                    >
                      {product.name}
                    </div>
                    {format !== '40x20' && product.variant && (
                      <div
                        className={`font-medium leading-tight text-black truncate ${meta.variantClass}`}
                      >
                        {product.variant}
                      </div>
                    )}
                  </div>

                  {showPrice && (
                    <div
                      className={`my-0.5 shrink-0 border-t border-black pt-1 text-center font-mono font-bold leading-none tracking-tight text-black tabular-nums ${meta.priceClass}`}
                    >
                      {formatDZD(product.salePrice)}
                    </div>
                  )}

                  <div
                    className={`flex w-full shrink-0 items-center justify-center overflow-hidden ${meta.barcodeWrapClass}`}
                  >
                    <BarcodeSvg
                      value={product.barcode}
                      height={meta.barcodeH}
                      className="h-full max-h-full w-[94%] mx-auto"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas px-6 py-3.5 no-print">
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
            Lancer l’impression ({labelCount})
          </button>
        </div>
      </div>
    </div>
  );
}
