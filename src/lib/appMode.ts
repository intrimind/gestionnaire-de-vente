export type AppMode = 'desktop' | 'web' | 'demo';

const DEFAULT_DESKTOP_DOWNLOAD_URL =
  'https://www.dropbox.com/scl/fi/1u1l8f71j5z3z2wyvb3sb/Gestion-Boutique-Setup-1.0.0.exe?rlkey=wrj0afaaajsear492gzjhzl74&st=s34rw40w&dl=1';

function resolveAppMode(): AppMode {
  if (typeof window !== 'undefined' && window.desktopApp?.isDesktop) {
    return 'desktop';
  }
  const envMode = String(import.meta.env.VITE_APP_MODE ?? '')
    .trim()
    .toLowerCase();
  if (envMode === 'web') return 'web';
  if (envMode === 'demo') return 'demo';
  return 'desktop';
}

export const APP_MODE: AppMode = resolveAppMode();
export const IS_DESKTOP_MODE = APP_MODE === 'desktop';
export const IS_WEB_MODE = APP_MODE === 'web';
export const IS_DEMO_MODE = APP_MODE === 'demo';

function resolveDownloadUrl(): string {
  const custom = String(import.meta.env.VITE_DOWNLOAD_URL ?? '').trim();
  if (custom && /^https?:\/\//i.test(custom)) {
    return custom;
  }
  return DEFAULT_DESKTOP_DOWNLOAD_URL;
}

export const DESKTOP_DOWNLOAD_URL = resolveDownloadUrl();
export const DEMO_BLOCKED_EVENT = 'gb-demo-blocked';

export function emitDemoBlocked(reason: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(DEMO_BLOCKED_EVENT, { detail: reason }));
}
