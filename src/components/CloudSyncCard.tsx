import { useState } from 'react';
import { Cloud, CloudDownload, CloudUpload, LogOut, RefreshCw } from 'lucide-react';
import { isSupabaseConfigured, supabase, type CloudSyncStatus } from '../lib/supabase';
import { formatDateTime } from '../utils/format';

interface CloudSyncCardProps {
  userEmail: string | null;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  onSyncNow: () => Promise<void>;
  onPushCloud: () => Promise<void>;
  onPullCloud: () => Promise<void>;
  onNotify: (message: string, tone?: 'ok' | 'warn' | 'danger') => void;
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou mot de passe incorrect.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Veuillez d’abord confirmer votre adresse e-mail depuis votre boîte de réception.';
  }
  if (lower.includes('user already registered')) {
    return 'Un compte existe déjà avec cette adresse e-mail. Essayez de vous connecter.';
  }
  if (lower.includes('password should be at least')) {
    return 'Le mot de passe doit contenir au moins 6 caractères.';
  }
  return message;
}

export function CloudSyncCard({
  userEmail,
  syncStatus,
  lastSyncedAt,
  syncError,
  onSyncNow,
  onPushCloud,
  onPullCloud,
  onNotify,
}: CloudSyncCardProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [confirmPull, setConfirmPull] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setAuthError(translateAuthError(error.message));
          return;
        }
        setPassword('');
        onNotify('Connecté à Supabase — synchronisation en cours.', 'ok');
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) {
          setAuthError(translateAuthError(error.message));
          return;
        }
        setPassword('');
        if (data.session) {
          onNotify('Compte créé et connecté à Supabase.', 'ok');
        } else {
          onNotify(
            'Compte créé : confirmez l’e-mail reçu puis connectez-vous.',
            'ok'
          );
          setAuthMode('login');
        }
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setConfirmPull(false);
    onNotify('Déconnecté de Supabase (vos données locales restent conservées).', 'ok');
  };

  const statusMeta: Record<CloudSyncStatus, { label: string; tone: string }> = {
    idle: { label: 'Prêt', tone: 'text-ink-subtle' },
    syncing: { label: 'Synchronisation…', tone: 'text-accent-text' },
    synced: { label: 'Synchronisé', tone: 'text-ok' },
    offline: { label: 'Hors ligne (local)', tone: 'text-warn' },
    error: { label: 'Erreur de synchro', tone: 'text-danger' },
  };

  const badge = statusMeta[syncStatus];

  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Cloud className="h-4 w-4 text-accent-text" />
            Compte & synchronisation Supabase
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Vos données restent toujours disponibles hors ligne sur ce PC et se synchronisent dès que
            la connexion revient.
          </p>
        </div>
        {isSupabaseConfigured && userEmail && (
          <span className={`text-xs font-medium ${badge.tone}`}>{badge.label}</span>
        )}
      </div>

      {!isSupabaseConfigured ? (
        <div className="mt-4 space-y-2 rounded-md border border-line bg-canvas p-4 text-xs text-ink-muted">
          <p className="font-medium text-ink">Connexion Supabase non configurée sur cet environnement</p>
          <p>
            Ajoutez les deux variables suivantes dans <strong>Vercel → Settings → Environment Variables</strong>{' '}
            (ou dans un fichier <code className="font-mono text-ink">.env</code> local) puis relancez le
            déploiement :
          </p>
          <ul className="list-disc space-y-1 pl-5 font-mono text-[11px] text-ink">
            <li>VITE_SUPABASE_URL</li>
            <li>VITE_SUPABASE_PUBLISHABLE_KEY</li>
          </ul>
          <p className="pt-1 text-[11px] text-ink-subtle">
            Exécutez aussi une fois le script <code className="font-mono">supabase/schema.sql</code>{' '}
            dans l’onglet <strong>SQL Editor</strong> de votre projet Supabase.
          </p>
        </div>
      ) : !userEmail ? (
        <form onSubmit={handleAuthSubmit} className="mt-4 max-w-md space-y-4">
          <div className="inline-flex rounded-md border border-line bg-canvas p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
              }}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                authMode === 'login'
                  ? 'bg-seg-active text-seg-active-ink'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Se connecter
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setAuthError('');
              }}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                authMode === 'signup'
                  ? 'bg-seg-active text-seg-active-ink'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Créer le compte magasin
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Adresse e-mail</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setAuthError('');
                }}
                autoComplete="email"
                placeholder="Ex. boutique@decorhome.dz"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Mot de passe</label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setAuthError('');
                }}
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                placeholder="Minimum 6 caractères"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>
          </div>

          {authError && <p className="text-xs font-medium text-danger">{authError}</p>}

          <button
            type="submit"
            disabled={authBusy}
            className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {authBusy
              ? 'Connexion…'
              : authMode === 'login'
                ? 'Se connecter à Supabase'
                : 'Créer le compte et activer la synchro'}
          </button>
        </form>
      ) : (
        <div className="mt-4 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-canvas px-4 py-3">
            <div>
              <div className="font-medium text-ink">{userEmail}</div>
              <div className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                {lastSyncedAt
                  ? `Dernière synchronisation : ${formatDateTime(lastSyncedAt)}`
                  : 'Pas encore synchronisé sur cet appareil'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <LogOut className="h-3.5 w-3.5" />
              Se déconnecter
            </button>
          </div>

          {syncError && (
            <p className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-danger">
              {syncError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={() => void onSyncNow()}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Synchroniser
            </button>
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={() => void onPushCloud()}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-transparent px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Envoyer vers le cloud
            </button>
            {!confirmPull ? (
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => setConfirmPull(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-transparent px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                Récupérer du cloud
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-warn/40 bg-warn/10 px-3 py-1.5">
                <span className="font-medium text-warn">
                  Remplacer les données locales par le cloud ?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmPull(false);
                    void onPullCloud();
                  }}
                  className="rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-white"
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPull(false)}
                  className="rounded border border-line-strong bg-surface px-2.5 py-1 text-[11px] font-medium text-ink"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
