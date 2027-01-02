import { useRef, useState } from 'react';
import {
  Download,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LabelFormat, Product, Sale, StoreSettings } from '../types';
import { formatPhone, hashPassword } from '../utils/format';
import { isSupabaseConfigured, type CloudSyncStatus } from '../lib/supabase';
import { IS_DEMO_MODE, IS_DESKTOP_MODE } from '../lib/appMode';
import type { LicenseState } from '../lib/license';
import { CloudSyncCard } from './CloudSyncCard';
import { LicenseSettingsCard } from './ActivationScreen';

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
  onClearAllData: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  cloudUserEmail: string | null;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  onSyncNow: () => Promise<void>;
  onPushCloud: () => Promise<void>;
  onPullCloud: () => Promise<void>;
  onNotify: (message: string, tone?: 'ok' | 'warn' | 'danger') => void;
  license: LicenseState | null;
  onLicenseActivated: (nextState: LicenseState) => void;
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
  onClearAllData,
  onExportBackup,
  onImportBackup,
  cloudUserEmail,
  syncStatus,
  lastSyncedAt,
  syncError,
  onSyncNow,
  onPushCloud,
  onPullCloud,
  onNotify,
  license,
  onLicenseActivated,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<StoreSettings>({ ...settings });
  const [scanTest, setScanTest] = useState('');
  const [lastScanned, setLastScanned] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [newProdCat, setNewProdCat] = useState('');
  const [newExpCat, setNewExpCat] = useState('');

  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  const hasManagerPassword = Boolean(settings.managerPasswordHash);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...draft,
      managerPasswordHash: settings.managerPasswordHash,
    });
    onNotify('Paramètres du magasin enregistrés.', 'ok');
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');

    if (hasManagerPassword) {
      if (!currentPwd) {
        setPwdError('Veuillez saisir le mot de passe actuel.');
        return;
      }
      const currentHash = await hashPassword(currentPwd);
      if (currentHash !== settings.managerPasswordHash) {
        setPwdError('Mot de passe actuel incorrect.');
        return;
      }
    }

    if (newPwd.trim().length < 4) {
      setPwdError('Le nouveau mot de passe doit contenir au moins 4 caractères.');
      return;
    }

    if (newPwd !== confirmPwd) {
      setPwdError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setPwdBusy(true);
    try {
      const nextHash = await hashPassword(newPwd);
      onUpdateSettings({ ...settings, managerPasswordHash: nextHash });
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      onNotify(
        hasManagerPassword
          ? 'Mot de passe Gérant mis à jour.'
          : 'Mot de passe Gérant activé. Il sera demandé à chaque passage vers Gérant.',
        'ok'
      );
    } finally {
      setPwdBusy(false);
    }
  };

  const handleRemovePassword = async () => {
    setPwdError('');
    if (!currentPwd) {
      setPwdError('Saisissez le mot de passe actuel pour le désactiver.');
      return;
    }
    setPwdBusy(true);
    try {
      const currentHash = await hashPassword(currentPwd);
      if (currentHash !== settings.managerPasswordHash) {
        setPwdError('Mot de passe actuel incorrect.');
        return;
      }
      onUpdateSettings({ ...settings, managerPasswordHash: undefined });
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      onNotify('Protection par mot de passe désactivée.', 'warn');
    } finally {
      setPwdBusy(false);
    }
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
          Identité de la boutique, catégories personnalisées, douchette, imprimante tickets et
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
                  inputMode="tel"
                  value={formatPhone(draft.phone)}
                  onChange={(e) => setDraft({ ...draft, phone: formatPhone(e.target.value) })}
                  placeholder="Ex. 05 50 12 34 56"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle"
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
                  <option value="45x35">45 × 35 mm (Boutique)</option>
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
                  value={draft.cashDrawerOpening || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, cashDrawerOpening: Number(e.target.value) || 0 })
                  }
                  placeholder="0"
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle tabular-nums"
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
              {IS_DEMO_MODE
                ? 'Mode démonstration (bac à sable)'
                : isSupabaseConfigured && !IS_DESKTOP_MODE
                  ? 'Données hors ligne & synchronisation'
                  : 'Données locales & sauvegardes'}
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-ink-muted">
              {IS_DEMO_MODE
                ? 'Vous testez la version de démonstration : les modifications sont effacées automatiquement au rechargement de la page, et les sauvegardes/exports sont désactivés.'
                : isSupabaseConfigured && !IS_DESKTOP_MODE
                  ? 'Toutes vos données sont enregistrées localement sur cet appareil pour fonctionner sans coupure même sans Internet, et sauvegardées automatiquement dans le cloud dès que vous êtes connecté.'
                  : 'Toutes vos données sont enregistrées directement sur cet ordinateur pour fonctionner 100 % hors ligne. Pensez à exporter régulièrement une sauvegarde JSON sur une clé USB ou un disque externe.'}
            </p>
            <div className="mt-4 space-y-2.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Sauvegarder (JSON)
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Restaurer (JSON)
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportBackup(file);
                    e.target.value = '';
                  }}
                />
              </div>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(true);
                    setConfirmReset(false);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-danger/50 bg-danger/10 px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Vider les données de démo (démarrer à zéro)
                </button>
              ) : (
                <div className="space-y-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-xs">
                  <p className="font-medium text-danger">
                    Supprimer tous les articles, ventes, clients, commandes, fournisseurs, BL et
                    dépenses ?
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Vos paramètres magasin, catégories et mot de passe Gérant seront conservés.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllData();
                        setConfirmClear(false);
                      }}
                      className="rounded bg-danger px-3 py-1.5 font-medium text-white"
                    >
                      Oui, tout vider
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded border border-line-strong bg-surface px-3 py-1.5 font-medium text-ink"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              )}

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(true);
                    setConfirmClear(false);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-line-strong bg-transparent px-3.5 py-2 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Recharger les données de démo
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-line-strong bg-canvas p-3 text-xs">
                  <span className="font-medium text-ink">Recharger les exemples de démonstration ?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setConfirmReset(false);
                    }}
                    className="rounded bg-accent px-3 py-1 font-medium text-white"
                  >
                    Oui, recharger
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

      {/* Compte & Synchronisation cloud (uniquement hors mode desktop 100 % local et hors démo) */}
      {isSupabaseConfigured && !IS_DESKTOP_MODE && !IS_DEMO_MODE && (
        <CloudSyncCard
          userEmail={cloudUserEmail}
          syncStatus={syncStatus}
          lastSyncedAt={lastSyncedAt}
          syncError={syncError}
          onSyncNow={onSyncNow}
          onPushCloud={onPushCloud}
          onPullCloud={onPullCloud}
          onNotify={onNotify}
        />
      )}

      {/* Licence & activation (uniquement sur la version Windows .exe) */}
      {IS_DESKTOP_MODE && license && (
        <LicenseSettingsCard license={license} onActivated={onLicenseActivated} />
      )}

      {/* Sécurité & mot de passe Gérant */}
      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Lock className="h-4 w-4 text-accent-text" />
              Sécurité & mot de passe Gérant
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Demandé à chaque bascule du mode Vendeur vers le mode Gérant (Fournisseurs,
              Comptabilité, Paramètres). Le passage de Gérant vers Vendeur reste immédiat.
            </p>
          </div>
          <span
            className={`text-xs font-medium ${hasManagerPassword ? 'text-ok' : 'text-ink-subtle'}`}
          >
            {hasManagerPassword ? 'Protection active' : 'Non défini'}
          </span>
        </div>

        <form onSubmit={handleSavePassword} className="mt-4 max-w-2xl space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {hasManagerPassword && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Mot de passe actuel
                </label>
                <input
                  type="password"
                  value={currentPwd}
                  onChange={(e) => {
                    setCurrentPwd(e.target.value);
                    setPwdError('');
                  }}
                  autoComplete="current-password"
                  placeholder="Saisissez le mot de passe actuel"
                  className="w-full max-w-sm rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                {hasManagerPassword ? 'Nouveau mot de passe' : 'Mot de passe Gérant'}
              </label>
              <input
                type="password"
                value={newPwd}
                onChange={(e) => {
                  setNewPwd(e.target.value);
                  setPwdError('');
                }}
                autoComplete="new-password"
                placeholder="Minimum 4 caractères"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Confirmer le mot de passe
              </label>
              <input
                type="password"
                value={confirmPwd}
                onChange={(e) => {
                  setConfirmPwd(e.target.value);
                  setPwdError('');
                }}
                autoComplete="new-password"
                placeholder="Retapez le mot de passe"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
          </div>

          {pwdError && <p className="text-xs font-medium text-danger">{pwdError}</p>}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={pwdBusy}
              className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {hasManagerPassword ? 'Mettre à jour le mot de passe' : 'Activer le mot de passe'}
            </button>
            {hasManagerPassword && (
              <button
                type="button"
                disabled={pwdBusy}
                onClick={handleRemovePassword}
                className="rounded-md border border-line-strong bg-transparent px-4 py-2 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-danger disabled:opacity-50"
              >
                Désactiver la protection
              </button>
            )}
          </div>
          <p className="text-[11px] text-ink-subtle">
            Protège l’accès aux sections sensibles (Fournisseurs, Comptabilité, Paramètres) sur
            cet appareil en boutique.
          </p>
        </form>
      </section>

      {/* Catégories personnalisées */}
      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="border-b border-line pb-3">
          <h2 className="text-sm font-semibold text-ink">Catégories personnalisées</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Ajoutez ou supprimez vos propres catégories pour le catalogue et la comptabilité. Les
            modifications sont conservées localement et synchronisées automatiquement dans le cloud.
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
