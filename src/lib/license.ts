export type LicenseStatusKind = 'trial' | 'activated' | 'expired';

export interface LicenseState {
  deviceId: string;
  status: LicenseStatusKind;
  trialDays: number;
  daysRemaining: number;
  firstRunAt: string;
  lastSeenAt: string;
  activatedAt: string | null;
  licenseKey: string | null;
  clockTampered: boolean;
}

export interface ActivateResult {
  ok: boolean;
  error?: string;
  state: LicenseState;
}

interface DesktopLicenseBridge {
  isDesktop?: boolean;
  platform?: string;
  getLicenseState?: (clientHints?: {
    firstRunAt?: string;
    lastSeenAt?: string;
  }) => Promise<LicenseState>;
  activateLicense?: (rawKey: string) => Promise<ActivateResult>;
}

declare global {
  interface Window {
    desktopApp?: DesktopLicenseBridge;
  }
}

export const TRIAL_DAYS = 15;
const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
const LICENSE_PREFIX = 'GB1';
const LICENSE_DOMAIN = 'GB-LIFE-V1';
const DEVICE_ID_KEY = 'gb-device-id-v1';
const LICENSE_STATE_KEY = 'gb-license-state-v1';
const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

// Clé publique Ed25519 uniquement (permet de vérifier les clés, jamais d'en générer)
const PUBLIC_KEY_RAW_HEX =
  'b1f8ab98176f0f2a0069d10573931ddf72801b7ca20387804dc276a58623a49c';

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export function normalizeDeviceId(raw: string): string {
  return raw.toUpperCase().replace(/\s+/g, '');
}

export function normalizeLicenseKey(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

export function formatLicenseKey(raw: string): string {
  const normalized = normalizeLicenseKey(raw);
  if (!normalized.startsWith(LICENSE_PREFIX)) return raw.trim().toUpperCase();
  const body = normalized.slice(LICENSE_PREFIX.length);
  const chunks = body.match(/.{1,5}/g) ?? [];
  return chunks.length > 0 ? `${LICENSE_PREFIX}-${chunks.join('-')}` : LICENSE_PREFIX;
}

function decodeCrockfordBase32(input: string): Uint8Array<ArrayBuffer> | null {
  const clean = input
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '');

  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < clean.length; i += 1) {
    const idx = CROCKFORD_ALPHABET.indexOf(clean[i]);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.push((value >>> bits) & 0xff);
    }
  }
  return new Uint8Array(output);
}

async function verifyLicenseKeyInBrowser(deviceId: string, rawKey: string): Promise<boolean> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return false;
  const normalized = normalizeLicenseKey(rawKey);
  if (!normalized.startsWith(LICENSE_PREFIX)) return false;
  const payload = normalized.slice(LICENSE_PREFIX.length);
  const sigBytes = decodeCrockfordBase32(payload);
  if (!sigBytes || sigBytes.length < 64) return false;
  const signature = sigBytes.slice(0, 64);

  try {
    const publicKey = await crypto.subtle.importKey(
      'raw',
      hexToBytes(PUBLIC_KEY_RAW_HEX),
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    const message = new TextEncoder().encode(
      `${LICENSE_DOMAIN}:${normalizeDeviceId(deviceId)}`
    );
    return await crypto.subtle.verify({ name: 'Ed25519' }, publicKey, signature, message);
  } catch {
    return false;
  }
}

interface StoredWebLicense {
  firstRunAt?: string;
  lastSeenAt?: string;
  licenseKey?: string;
  activatedAt?: string;
}

function parseValidIsoMs(raw?: string): number | null {
  if (typeof raw !== 'string') return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms) || ms < Date.UTC(2024, 0, 1)) return null;
  return ms;
}

function readWebLicense(): StoredWebLicense {
  try {
    const raw = window.localStorage.getItem(LICENSE_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as StoredWebLicense;
  } catch {
    return {};
  }
}

function writeWebLicense(data: StoredWebLicense): void {
  try {
    window.localStorage.setItem(LICENSE_STATE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function getOrCreateWebDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^GB-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/.test(existing)) {
      return existing;
    }
  } catch {
    // ignore
  }

  const randomBytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i += 1) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  const id = `GB-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;

  try {
    window.localStorage.setItem(DEVICE_ID_KEY, id);
  } catch {
    // ignore
  }
  return id;
}

export async function loadLicenseState(): Promise<LicenseState> {
  const localStored = readWebLicense();
  const bridge = window.desktopApp;

  if (bridge?.isDesktop && typeof bridge.getLicenseState === 'function') {
    const state = await bridge.getLicenseState({
      firstRunAt: localStored.firstRunAt,
      lastSeenAt: localStored.lastSeenAt,
    });
    // Miroir local pour protéger contre la suppression accidentelle d'un seul emplacement
    writeWebLicense({
      firstRunAt: state.firstRunAt,
      lastSeenAt: state.lastSeenAt,
      licenseKey: state.licenseKey ?? undefined,
      activatedAt: state.activatedAt ?? undefined,
    });
    return state;
  }

  const deviceId = getOrCreateWebDeviceId();
  const nowMs = Date.now();
  const firstRunMs = Math.min(
    ...[parseValidIsoMs(localStored.firstRunAt), nowMs].filter((v): v is number => v !== null)
  );
  const prevLastMs = parseValidIsoMs(localStored.lastSeenAt);
  const highestPrevMs = prevLastMs ?? nowMs;
  const clockTampered = nowMs + 6 * 60 * 60 * 1000 < highestPrevMs;
  const effectiveNowMs = Math.max(nowMs, highestPrevMs);

  let validKey: string | undefined;
  if (localStored.licenseKey) {
    const ok = await verifyLicenseKeyInBrowser(deviceId, localStored.licenseKey);
    if (ok) validKey = formatLicenseKey(localStored.licenseKey);
  }

  const nextStored: StoredWebLicense = {
    firstRunAt: new Date(firstRunMs).toISOString(),
    lastSeenAt: new Date(effectiveNowMs).toISOString(),
    ...(validKey
      ? { licenseKey: validKey, activatedAt: localStored.activatedAt ?? new Date(nowMs).toISOString() }
      : {}),
  };
  writeWebLicense(nextStored);

  const elapsedMs = Math.max(0, effectiveNowMs - firstRunMs);
  const remainingMs = Math.max(0, TRIAL_MS - elapsedMs);
  const daysRemaining = remainingMs > 0 ? Math.ceil(remainingMs / (24 * 60 * 60 * 1000)) : 0;

  return {
    deviceId,
    status: validKey ? 'activated' : remainingMs <= 0 ? 'expired' : 'trial',
    trialDays: TRIAL_DAYS,
    daysRemaining: validKey ? 0 : daysRemaining,
    firstRunAt: nextStored.firstRunAt!,
    lastSeenAt: nextStored.lastSeenAt!,
    activatedAt: nextStored.activatedAt ?? null,
    licenseKey: validKey ?? null,
    clockTampered: Boolean(!validKey && clockTampered),
  };
}

export async function activateLicenseKey(rawKey: string): Promise<ActivateResult> {
  const trimmed = rawKey.trim();
  const bridge = window.desktopApp;

  if (bridge?.isDesktop && typeof bridge.activateLicense === 'function') {
    const res = await bridge.activateLicense(trimmed);
    writeWebLicense({
      firstRunAt: res.state.firstRunAt,
      lastSeenAt: res.state.lastSeenAt,
      licenseKey: res.state.licenseKey ?? undefined,
      activatedAt: res.state.activatedAt ?? undefined,
    });
    return res;
  }

  const current = await loadLicenseState();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Veuillez saisir une clé d’activation.',
      state: current,
    };
  }

  const valid = await verifyLicenseKeyInBrowser(current.deviceId, trimmed);
  if (!valid) {
    return {
      ok: false,
      error:
        'Clé invalide pour cet appareil. Vérifiez le Code Appareil transmis et recollez la clé complète.',
      state: current,
    };
  }

  const formatted = formatLicenseKey(trimmed);
  const nowIso = new Date().toISOString();
  writeWebLicense({
    firstRunAt: current.firstRunAt,
    lastSeenAt: nowIso,
    licenseKey: formatted,
    activatedAt: nowIso,
  });

  return {
    ok: true,
    state: await loadLicenseState(),
  };
}
