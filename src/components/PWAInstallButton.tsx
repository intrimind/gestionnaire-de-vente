import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex w-full items-center justify-center gap-2 rounded-md border border-[#3B7A65] bg-[#22352E] px-3 py-2 text-xs font-medium text-[#8CD1B5] transition-colors hover:bg-[#2a4239] whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        Installer sur Windows
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-[#2C3136] bg-[#24282C] px-3 py-2 text-xs font-medium text-[#E6E8EB] hover:bg-[#2D3237] whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          Installer l’app
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1113]/70 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-6 text-ink">
              <h3 className="text-base font-semibold">Installer sur iPhone / iPad</h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                1. Touchez le bouton <strong>Partager</strong> dans Safari.
                <br />
                2. Choisissez <strong>Sur l’écran d’accueil</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
