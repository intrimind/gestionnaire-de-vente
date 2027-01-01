const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

let mainWindow = null;

// --- Vérification de licence hors ligne (Ed25519 — clé publique uniquement) ---
const TRIAL_DAYS = 15;
const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
const LICENSE_PREFIX = 'GB1';
const LICENSE_DOMAIN = 'GB-LIFE-V1';
const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PUBLIC_KEY_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MCowBQYDK2VwAyEAsfirmBdvDyoAadEFc5Md33KAG3yiA4eATcJ2pYYjpJw=',
  '-----END PUBLIC KEY-----',
].join('\n');

const publicKeyObject = crypto.createPublicKey(PUBLIC_KEY_PEM);

function getLicenseFilePath() {
  return path.join(app.getPath('userData'), 'license-state.json');
}

function getDeviceFallbackPath() {
  return path.join(app.getPath('userData'), 'device.id');
}

function readHardwareFingerprint() {
  if (process.platform === 'win32') {
    try {
      const output = execFileSync(
        'reg.exe',
        ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
        { encoding: 'utf8', windowsHide: true, timeout: 3000 }
      );
      const match = output.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
      if (match && match[1]) {
        return `win:${match[1].trim()}`;
      }
    } catch {
      // Fallback below
    }
  } else if (process.platform === 'linux') {
    for (const file of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
      try {
        const value = fs.readFileSync(file, 'utf8').trim();
        if (value) return `linux:${value}`;
      } catch {
        // continue
      }
    }
  }

  // Fallback persistant stocké dans userData
  const fallbackPath = getDeviceFallbackPath();
  try {
    const existing = fs.readFileSync(fallbackPath, 'utf8').trim();
    if (existing) return existing;
  } catch {
    // create below
  }
  const generated = `fb:${os.hostname()}:${os.platform()}:${os.arch()}:${crypto.randomUUID()}`;
  try {
    fs.mkdirSync(path.dirname(fallbackPath), { recursive: true });
    fs.writeFileSync(fallbackPath, generated, 'utf8');
  } catch {
    // ignore write error
  }
  return generated;
}

function formatDeviceId(fingerprint) {
  const hash = crypto
    .createHash('sha256')
    .update(`GESTION-BOUTIQUE-DEVICE-V1:${fingerprint}`, 'utf8')
    .digest('hex')
    .toUpperCase();
  return `GB-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}`;
}

let cachedDeviceId = null;
function getDeviceId() {
  if (!cachedDeviceId) {
    cachedDeviceId = formatDeviceId(readHardwareFingerprint());
  }
  return cachedDeviceId;
}

function normalizeDeviceId(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/\s+/g, '');
}

function normalizeLicenseKey(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
}

function decodeCrockfordBase32(input) {
  const clean = input
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '');

  let bits = 0;
  let value = 0;
  const output = [];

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
  return Buffer.from(output);
}

function verifyLicenseSignature(deviceId, rawKey) {
  const normalizedKey = normalizeLicenseKey(rawKey);
  if (!normalizedKey.startsWith(LICENSE_PREFIX)) return false;
  const payload = normalizedKey.slice(LICENSE_PREFIX.length);
  const sigBytes = decodeCrockfordBase32(payload);
  if (!sigBytes || sigBytes.length < 64) return false;
  const signature = sigBytes.subarray(0, 64);

  const message = Buffer.from(`${LICENSE_DOMAIN}:${normalizeDeviceId(deviceId)}`, 'utf8');
  try {
    return crypto.verify(null, message, publicKeyObject, signature);
  } catch {
    return false;
  }
}

function parseValidIsoMs(raw) {
  if (typeof raw !== 'string') return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms) || ms < Date.UTC(2024, 0, 1)) return null;
  return ms;
}

function readStoredLicenseState() {
  try {
    const raw = fs.readFileSync(getLicenseFilePath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return {
      firstRunAt: parseValidIsoMs(parsed.firstRunAt) ? new Date(Date.parse(parsed.firstRunAt)).toISOString() : undefined,
      lastSeenAt: parseValidIsoMs(parsed.lastSeenAt) ? new Date(Date.parse(parsed.lastSeenAt)).toISOString() : undefined,
      licenseKey: typeof parsed.licenseKey === 'string' ? parsed.licenseKey : undefined,
      activatedAt: parseValidIsoMs(parsed.activatedAt) ? new Date(Date.parse(parsed.activatedAt)).toISOString() : undefined,
    };
  } catch {
    return {};
  }
}

function writeStoredLicenseState(data) {
  try {
    const filePath = getLicenseFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // ignore write error
  }
}

function buildLicenseResponse(clientHints = {}) {
  const deviceId = getDeviceId();
  const stored = readStoredLicenseState();
  const nowMs = Date.now();

  const candidateFirstMs = [
    parseValidIsoMs(stored.firstRunAt),
    parseValidIsoMs(clientHints.firstRunAt),
    nowMs,
  ].filter((v) => v !== null);
  const firstRunMs = Math.min(...candidateFirstMs);

  const prevLastSeenMs = [
    parseValidIsoMs(stored.lastSeenAt),
    parseValidIsoMs(clientHints.lastSeenAt),
  ].filter((v) => v !== null);
  const highestPrevMs = prevLastSeenMs.length > 0 ? Math.max(...prevLastSeenMs) : nowMs;

  // Détection simple de recul d'horloge système (> 6 heures)
  const clockTampered = nowMs + 6 * 60 * 60 * 1000 < highestPrevMs;
  const effectiveNowMs = Math.max(nowMs, highestPrevMs);

  const validKey =
    stored.licenseKey && verifyLicenseSignature(deviceId, stored.licenseKey)
      ? stored.licenseKey
      : undefined;

  const nextStored = {
    firstRunAt: new Date(firstRunMs).toISOString(),
    lastSeenAt: new Date(effectiveNowMs).toISOString(),
    ...(validKey ? { licenseKey: validKey, activatedAt: stored.activatedAt || new Date(nowMs).toISOString() } : {}),
  };
  writeStoredLicenseState(nextStored);

  const elapsedMs = Math.max(0, effectiveNowMs - firstRunMs);
  const remainingMs = Math.max(0, TRIAL_MS - elapsedMs);
  const daysRemaining = remainingMs > 0 ? Math.ceil(remainingMs / (24 * 60 * 60 * 1000)) : 0;

  let status = 'trial';
  if (validKey) {
    status = 'activated';
  } else if (remainingMs <= 0) {
    status = 'expired';
  }

  return {
    deviceId,
    status,
    trialDays: TRIAL_DAYS,
    daysRemaining: validKey ? 0 : daysRemaining,
    firstRunAt: nextStored.firstRunAt,
    lastSeenAt: nextStored.lastSeenAt,
    activatedAt: nextStored.activatedAt || null,
    licenseKey: validKey || null,
    clockTampered: Boolean(!validKey && clockTampered),
  };
}

function registerLicenseIpc() {
  ipcMain.handle('license:get-state', (_event, clientHints) => {
    const safeHints =
      clientHints && typeof clientHints === 'object'
        ? {
            firstRunAt: typeof clientHints.firstRunAt === 'string' ? clientHints.firstRunAt : undefined,
            lastSeenAt: typeof clientHints.lastSeenAt === 'string' ? clientHints.lastSeenAt : undefined,
          }
        : {};
    return buildLicenseResponse(safeHints);
  });

  ipcMain.handle('license:activate', (_event, rawKey) => {
    const deviceId = getDeviceId();
    const cleaned = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!cleaned) {
      return {
        ok: false,
        error: 'Veuillez saisir une clé d’activation.',
        state: buildLicenseResponse(),
      };
    }

    if (!verifyLicenseSignature(deviceId, cleaned)) {
      return {
        ok: false,
        error:
          'Clé invalide pour cet appareil. Vérifiez le Code Appareil transmis et recollez la clé complète.',
        state: buildLicenseResponse(),
      };
    }

    const stored = readStoredLicenseState();
    const nowIso = new Date().toISOString();
    const normalized = normalizeLicenseKey(cleaned);
    const body = normalized.slice(LICENSE_PREFIX.length);
    const formatted = `${LICENSE_PREFIX}-${body.match(/.{1,5}/g).join('-')}`;

    writeStoredLicenseState({
      firstRunAt: stored.firstRunAt || nowIso,
      lastSeenAt: nowIso,
      licenseKey: formatted,
      activatedAt: nowIso,
    });

    return {
      ok: true,
      state: buildLicenseResponse(),
    };
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'Gestion Boutique',
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#1E2124',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) {
      mainWindow.maximize();
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('context-menu', (_event, params) => {
    const template = [];

    if (params.isEditable) {
      template.push(
        { label: 'Couper', role: 'cut', enabled: params.editFlags.canCut },
        { label: 'Copier', role: 'copy', enabled: params.editFlags.canCopy },
        { label: 'Coller', role: 'paste', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { label: 'Tout sélectionner', role: 'selectAll', enabled: params.editFlags.canSelectAll }
      );
    } else if (params.selectionText && params.selectionText.trim().length > 0) {
      template.push(
        { label: 'Copier', role: 'copy' },
        { type: 'separator' },
        { label: 'Tout sélectionner', role: 'selectAll' }
      );
    }

    if (template.length > 0 && mainWindow) {
      Menu.buildFromTemplate(template).popup({ window: mainWindow });
    }
  });

  const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
  void mainWindow.loadFile(indexPath);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerLicenseIpc();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
