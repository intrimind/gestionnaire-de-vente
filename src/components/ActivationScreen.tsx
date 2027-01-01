import { useState } from 'react';
import { Check, Copy, Download, KeyRound, ShieldCheck } from 'lucide-react';
import {
  activateLicenseKey,
  formatLicenseKey,
  type LicenseState,
} from '../lib/license';
import { Modal } from './Modal';

interface ActivationFormProps {
  license: LicenseState;
  onActivated: (nextState: LicenseState) => void;
  compact?: boolean;
}

function DeviceIdRow({ deviceId }: { deviceId: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(deviceId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback sélection manuelle
      const el = document.getElementById('gb-device-id-value');
      if (el) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-canvas px-3.5 py-2.5">
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-ink-muted">Code Appareil</div>
        <div
          id="gb-device-id-value"
          className="mt-0.5 select-all font-mono text-sm font-semibold tracking-wide text-ink tabular-nums"
        >
          {deviceId}
        </div>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted whitespace-nowrap"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-ok" />
            Copié
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            Copier
          </>
        )}
      </button>
    </div>
  );
}

function ActivationForm({ license, onActivated, compact = false }: ActivationFormProps) {
  const [keyInput, setKeyInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setError('Veuillez coller votre clé d’activation.');
      return;
    }

    setBusy(true);
    try {
      const result = await activateLicenseKey(trimmed);
      if (!result.ok) {
        setError(result.error ?? 'Clé invalide pour cet appareil.');
        return;
      }
      setKeyInput('');
      onActivated(result.state);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-3' : 'space-y-4'}>
      <DeviceIdRow deviceId={license.deviceId} />

      <div>
        <label className="mb-1.5 block text-xs font-medium text-ink">
          Clé d’activation à vie
        </label>
        <textarea
          rows={compact ? 2 : 3}
          value={keyInput}
          onChange={(e) => {
            setKeyInput(e.target.value);
            setError('');
          }}
          placeholder="Collez ici la clé reçue (commence par GB1-...)"
          spellCheck={false}
          className="w-full resize-none rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-subtle"
        />
        {error && <p className="mt-1.5 text-xs font-medium text-danger">{error}</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p className="text-[11px] text-ink-subtle">
          Envoyez votre Code Appareil à votre revendeur pour recevoir votre clé unique.
        </p>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {busy ? 'Vérification…' : 'Activer la licence'}
        </button>
      </div>
    </form>
  );
}

interface ActivationScreenProps {
  storeName: string;
  license: LicenseState;
  onActivated: (nextState: LicenseState) => void;
  onExportBackup: () => void;
}

export function ActivationScreen({
  storeName,
  license,
  onActivated,
  onExportBackup,
}: ActivationScreenProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 text-ink">
      <div className="w-full max-w-lg rounded-xl border border-line bg-surface p-6 sm:p-8">
        <div className="flex items-start gap-3 border-b border-line pb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
            <KeyRound className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              {storeName || 'Gestion Boutique'}
            </p>
            <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
              Période d’essai terminée
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Vos {license.trialDays} jours d’essai gratuit sont écoulés. Toutes vos données
              restent enregistrées intactes sur cet appareil — activez votre licence à vie pour
              continuer à travailler.
            </p>
          </div>
        </div>

        {license.clockTampered && (
          <div className="mt-4 rounded-md border border-warn/40 bg-warn/10 px-3.5 py-2.5 text-xs text-warn">
            Un décalage d’horloge système a été détecté. Vérifiez la date et l’heure de
            l’ordinateur ou saisissez votre clé d’activation.
          </div>
        )}

        <div className="mt-5">
          <ActivationForm license={license} onActivated={onActivated} />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <span className="text-[11px] text-ink-subtle">
            Activation 100 % hors ligne · Licence liée à cet appareil
          </span>
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-transparent px-3 py-1.5 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter une sauvegarde (JSON)
          </button>
        </div>
      </div>
    </div>
  );
}

interface ActivationModalProps {
  open: boolean;
  onClose: () => void;
  license: LicenseState;
  onActivated: (nextState: LicenseState) => void;
}

export function ActivationModal({
  open,
  onClose,
  license,
  onActivated,
}: ActivationModalProps) {
  const daysLabel =
    license.daysRemaining <= 1
      ? `${license.daysRemaining} jour restant`
      : `${license.daysRemaining} jours restants`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Activer la licence à vie"
      subtitle={`Essai gratuit en cours (${daysLabel} sur ${license.trialDays}). L’activation est définitive et hors ligne.`}
      maxWidthClass="max-w-lg"
    >
      <ActivationForm
        license={license}
        onActivated={(next) => {
          onActivated(next);
          onClose();
        }}
      />
    </Modal>
  );
}

interface LicenseSettingsCardProps {
  license: LicenseState;
  onActivated: (nextState: LicenseState) => void;
}

export function LicenseSettingsCard({
  license,
  onActivated,
}: LicenseSettingsCardProps) {
  const isActivated = license.status === 'activated';
  const daysLabel =
    license.daysRemaining <= 1
      ? `${license.daysRemaining} jour restant`
      : `${license.daysRemaining} jours restants`;

  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            {isActivated ? (
              <ShieldCheck className="h-4 w-4 text-ok" />
            ) : (
              <KeyRound className="h-4 w-4 text-accent-text" />
            )}
            Licence & activation
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {isActivated
              ? 'Votre licence à vie est vérifiée et liée de façon définitive à cet appareil.'
              : `Période d’essai gratuit de ${license.trialDays} jours · Activation unique à vie, 100 % hors ligne.`}
          </p>
        </div>
        <span
          className={`text-xs font-semibold ${
            isActivated
              ? 'text-ok'
              : license.status === 'expired'
                ? 'text-danger'
                : 'text-warn'
          }`}
        >
          {isActivated
            ? 'Licence à vie active'
            : license.status === 'expired'
              ? 'Essai expiré'
              : `Essai : ${daysLabel}`}
        </span>
      </div>

      <div className="mt-4 max-w-2xl space-y-3">
        {isActivated ? (
          <>
            <DeviceIdRow deviceId={license.deviceId} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-md border border-line bg-canvas px-3.5 py-2.5">
                <div className="text-[11px] text-ink-muted">Type de licence</div>
                <div className="mt-0.5 font-semibold text-ink">À vie (sans expiration)</div>
              </div>
              <div className="rounded-md border border-line bg-canvas px-3.5 py-2.5">
                <div className="text-[11px] text-ink-muted">Date d’activation</div>
                <div className="mt-0.5 font-medium text-ink">
                  {license.activatedAt
                    ? new Date(license.activatedAt).toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                      })
                    : '—'}
                </div>
              </div>
            </div>
            {license.licenseKey && (
              <div className="rounded-md border border-line bg-canvas px-3.5 py-2.5">
                <div className="text-[11px] text-ink-muted">Clé enregistrée</div>
                <div className="mt-0.5 break-all font-mono text-[11px] text-ink-subtle">
                  {formatLicenseKey(license.licenseKey)}
                </div>
              </div>
            )}
          </>
        ) : (
          <ActivationForm license={license} onActivated={onActivated} compact />
        )}
      </div>
    </section>
  );
}
