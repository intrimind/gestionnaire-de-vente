import { useState } from 'react';
import { Plus, Printer, RotateCcw, ScanBarcode, Tag, Trash2 } from 'lucide-react';
import type { LabelFormat, Product, Sale, StoreSettings } from '../types';

interface SettingsViewProps {
  settings: StoreSettings;
  productCategories: string[];
  expenseCategories: string[];
  sampleProduct: Product | null;
  sampleSale: Sale | null;
  onUpdateSettings: (settings: StoreSettings) => void;
  onAddProductCategory: (name: string) => void;
  onRemoveProductCategory: (name: string) => void;
  onAddExpenseCategory: (name: string) => void;
  onRemoveExpenseCategory: (name: string) => void;
  onTestReceipt: (sale: Sale) => void;
  onTestLabel: (product: Product) => void;
  onResetDemoData: () => void;
  onNotify: (message: string, tone?: 'ok' | 'warn' | 'danger') => void;
}

export function SettingsView({
  settings,
  productCategories,
  expenseCategories,
  sampleProduct,
  sampleSale,
  onUpdateSettings,
  onAddProductCategory,
  onRemoveProductCategory,
  onAddExpenseCategory,
  onRemoveExpenseCategory,
  onTestReceipt,
  onTestLabel,
  onResetDemoData,
  onNotify,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<StoreSettings>({ ...settings });
  const [scanTest, setScanTest] = useState('');
  const [lastScanned, setLastScanned] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const [newProdCat, setNewProdCat] = useState('');
  const [newExpCat, setNewExpCat] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(draft);
    onNotify('Paramètres Décor Home enregistrés.', 'ok');
  };

  const handleAddProdCat = () => {
    const trimmed = newProdCat.trim();
    if (!trimmed) return;
    onAddProductCategory(trimmed);
    setNewProdCat('');
  };

  const handleAddExpCat = () => {
    const trimmed = newExpCat.trim();
    if (!trimmed) return;
    onAddExpenseCategory(trimmed);
    setNewExpCat('');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Paramètres & Matériel boutique
        </h1>
        <p className="mt-1 text-xs text-ink-muted">
          Identité Décor Home, catégories personnalisées, douchette, imprimante tickets et
          étiquettes
        </p>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-lg border border-line bg-surface p-5">
            <h2 className="border-b border-line pb-3 text-sm font-semibold text-ink">
              Informations du magasin (en-tête tickets & factures)
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Nom du magasin
                </label>
                <input
                  type="text"
                  value={draft.storeName}
                  onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Téléphone</label>
                <input
                  type="text"
                  value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Slogan / sous-titre ticket
                </label>
                <input
                  type="text"
                  value={draft.tagline}
                  onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Adresse</label>
                <input
                  type="text"
                  value={draft.address}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Wilaya</label>
                <input
                  type="text"
                  value={draft.wilaya}
                  onChange={(e) => setDraft({ ...draft, wilaya: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Registre de commerce (RC)
                </label>
                <input
                  type="text"
                  value={draft.rc}
                  onChange={(e) => setDraft({ ...draft, rc: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">NIF</label>
                <input
                  type="text"
                  value={draft.nif}
                  onChange={(e) => setDraft({ ...draft, nif: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Pied de ticket
                </label>
                <textarea
                  rows={2}
                  value={draft.receiptFooter}
                  onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-surface p-5">
            <h2 className="border-b border-line pb-3 text-sm font-semibold text-ink">
              Caisse, devise & impression
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Largeur ticket thermique
                </label>
                <select
                  value={draft.receiptWidth}
                  onChange={(e) =>
                    setDraft({ ...draft, receiptWidth: e.target.value as '80mm' | '58mm' })
                  }
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                >
                  <option value="80mm">80 mm (Standard)</option>
                  <option value="58mm">58 mm (Compact)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Format d’étiquette par défaut
                </label>
                <select
                  value={draft.defaultLabelFormat}
                  onChange={(e) =>
                    setDraft({ ...draft, defaultLabelFormat: e.target.value as LabelFormat })
                  }
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                >
                  <option value="40x20">40 × 20 mm</option>
                  <option value="50x30">50 × 30 mm (Standard)</option>
                  <option value="60x40">60 × 40 mm</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Préfixe EAN-13 (Algérie : 613)
                </label>
                <input
                  type="text"
                  maxLength={3}
                  value={draft.barcodePrefix}
                  onChange={(e) => setDraft({ ...draft, barcodePrefix: e.target.value })}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Fond de caisse initial (DA)
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.cashDrawerOpening}
                  onChange={(e) =>
                    setDraft({ ...draft, cashDrawerOpening: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink tabular-nums"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end border-t border-line pt-4">
              <button
                type="submit"
                className="rounded-md bg-accent px-5 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Enregistrer les paramètres
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-lg border border-line bg-surface p-5">
            <h2 className="border-b border-line pb-3 text-sm font-semibold text-ink">
              Test du matériel Windows
            </h2>
            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-md border border-line bg-canvas p-3.5">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <ScanBarcode className="h-4 w-4 text-accent-text" />
                  Douchette code-barres (USB / Clavier)
                </div>
                <p className="mt-1 text-[11px] text-ink-muted">
                  Cliquez ci-dessous et scannez une étiquette pour vérifier la lecture instantanée.
                </p>
                <input
                  type="text"
                  value={scanTest}
                  onChange={(e) => setScanTest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      setLastScanned(scanTest.trim());
                      setScanTest('');
                    }
                  }}
                  placeholder="En attente d’un scan…"
                  className="mt-2 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle"
                />
                {lastScanned && (
                  <p className="mt-1.5 font-mono text-[11px] text-ok">
                    Dernier code lu : {lastScanned}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
                <div>
                  <div className="font-semibold text-ink">
                    Imprimante tickets ({draft.receiptWidth})
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    Ouvrir un ticket d’essai prêt à imprimer
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!sampleSale}
                  onClick={() => sampleSale && onTestReceipt(sampleSale)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Tester
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
                <div>
                  <div className="font-semibold text-ink">Imprimante d’étiquettes</div>
                  <div className="text-[11px] text-ink-muted">
                    Aperçu planche code-barres {draft.defaultLabelFormat}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!sampleProduct}
                  onClick={() => sampleProduct && onTestLabel(sampleProduct)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
                >
                  <Tag className="h-3.5 w-3.5" />
                  Tester
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-surface p-5">
            <h2 className="border-b border-line pb-3 text-sm font-semibold text-ink">
              Données hors ligne & synchronisation
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-ink-muted">
              Toutes vos données sont enregistrées localement dans ce navigateur afin de fonctionner
              sans coupure même sans Internet. La structure est prête pour être reliée à Supabase
              (via GitHub / Vercel) dès que vous le souhaiterez.
            </p>
            <div className="mt-4">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-danger/40 bg-transparent px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Réinitialiser les données de démo
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-xs">
                  <span className="font-medium text-danger">Confirmer la remise à zéro ?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setConfirmReset(false);
                    }}
                    className="rounded bg-danger px-3 py-1 font-medium text-white"
                  >
                    Oui, réinitialiser
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded border border-line-strong bg-surface px-3 py-1 font-medium text-ink"
                  >
                    Annuler
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* Catégories personnalisées */}
      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="border-b border-line pb-3">
          <h2 className="text-sm font-semibold text-ink">Catégories personnalisées</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Ajoutez ou supprimez vos propres catégories pour le catalogue et la comptabilité. Les
            modifications sont conservées localement et prêtes pour la future synchronisation cloud.
          </p>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Product categories */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-ink">
              Catégories d’articles ({productCategories.length})
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newProdCat}
                onChange={(e) => setNewProdCat(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddProdCat();
                  }
                }}
                placeholder="Ex. Tapis & Kilims"
                className="flex-1 rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
              <button
                type="button"
                onClick={handleAddProdCat}
                disabled={!newProdCat.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-45 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter
              </button>
            </div>
            <div className="divide-y divide-line rounded-md border border-line bg-canvas">
              {productCategories.map((cat) => (
                <div key={cat} className="flex items-center justify-between px-3 py-2 text-xs">
                  <span className="text-ink">{cat}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveProductCategory(cat)}
                    disabled={productCategories.length <= 1}
                    title="Supprimer cette catégorie"
                    aria-label={`Supprimer la catégorie ${cat}`}
                    className="rounded p-1 text-ink-subtle hover:bg-surface-muted hover:text-danger disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Expense categories */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-ink">
              Catégories de dépenses ({expenseCategories.length})
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newExpCat}
                onChange={(e) => setNewExpCat(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddExpCat();
                  }
                }}
                placeholder="Ex. Internet & Téléphone"
                className="flex-1 rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
              <button
                type="button"
                onClick={handleAddExpCat}
                disabled={!newExpCat.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-45 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter
              </button>
            </div>
            <div className="divide-y divide-line rounded-md border border-line bg-canvas">
              {expenseCategories.map((cat) => (
                <div key={cat} className="flex items-center justify-between px-3 py-2 text-xs">
                  <span className="text-ink">{cat}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveExpenseCategory(cat)}
                    disabled={expenseCategories.length <= 1}
                    title="Supprimer cette catégorie"
                    aria-label={`Supprimer la catégorie ${cat}`}
                    className="rounded p-1 text-ink-subtle hover:bg-surface-muted hover:text-danger disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
