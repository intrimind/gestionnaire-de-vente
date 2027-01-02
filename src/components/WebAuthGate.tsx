import { useState } from 'react';
import { Lock } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface WebAuthGateProps {
  storeName: string;
  onNotify: (message: string, tone?: 'ok' | 'warn' | 'danger') => void;
}

function translateError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou mot de passe incorrect.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Veuillez d’abord confirmer votre adresse e-mail.';
  }
  if (lower.includes('too many requests')) {
    return 'Trop de tentatives. Patientez quelques instants avant de réessayer.';
  }
  return 'Connexion impossible. Vérifiez vos identifiants et votre connexion Internet.';
}

export function WebAuthGate({ storeName, onNotify }: WebAuthGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError('');
    setBusy(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        setError(translateError(authError.message));
        return;
      }
      setPassword('');
      onNotify('Connexion réussie — synchronisation en cours.', 'ok');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 text-ink">
      <div className="w-full max-w-md rounded-xl border border-line bg-surface p-6 sm:p-8">
        <div className="flex items-start gap-3 border-b border-line pb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
            <Lock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              {storeName || 'Gestion Boutique'}
            </p>
            <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
              Espace privé
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Connectez-vous avec les identifiants qui vous ont été attribués pour accéder à la
              boutique en ligne.
            </p>
          </div>
        </div>

        {!isSupabaseConfigured ? (
          <div className="mt-5 rounded-md border border-warn/40 bg-warn/10 px-4 py-3 text-xs text-warn">
            Service d’authentification non configuré sur cet hébergement. Ajoutez les variables
            d’environnement de connexion dans les réglages du projet web.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink">
                Adresse e-mail
              </label>
              <input
                required
                type="email"
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError('');
                }}
                placeholder="Ex. boutique@exemple.dz"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink">Mot de passe</label>
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="Saisissez votre mot de passe"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
              />
            </div>

            {error && <p className="text-xs font-medium text-danger">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-accent px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {busy ? 'Connexion en cours…' : 'Se connecter'}
            </button>
          </form>
        )}

        <p className="mt-5 border-t border-line pt-4 text-center text-[11px] text-ink-subtle">
          Accès sur invitation uniquement · Aucune inscription publique
        </p>
      </div>
    </div>
  );
}
