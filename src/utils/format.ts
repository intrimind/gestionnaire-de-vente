import type { OrderStatus, PaymentMethod, PurchaseOrderStatus } from '../types';
import { emitDemoBlocked, IS_DEMO_MODE } from '../lib/appMode';

export function formatDZD(amount: number, showDecimal = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('fr-DZ', {
    minimumFractionDigits: showDecimal ? 2 : 0,
    maximumFractionDigits: showDecimal ? 2 : 0,
  })
    .format(safe)
    .replace(/\u202f|\u00a0/g, ' ');
  return `${formatted} DA`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f|\u00a0/g, ' ');
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function computeMarginPercent(purchasePrice: number, salePrice: number): number {
  if (salePrice <= 0) return 0;
  return Math.round(((salePrice - purchasePrice) / salePrice) * 100);
}

export function generateBarcode(prefix = '613', existingBarcodes: string[] = []): string {
  const cleanPrefix = prefix.replace(/\D/g, '').slice(0, 3) || '613';
  const taken = new Set(existingBarcodes);
  for (let attempt = 0; attempt < 50; attempt++) {
    const body = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join('');
    const code12 = `${cleanPrefix}${body}`;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += Number(code12[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (sum % 10)) % 10;
    const candidate = `${code12}${check}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${cleanPrefix}${Date.now().toString().slice(-10)}`.slice(0, 13);
}

const AZERTY_DIGIT_MAP: Record<string, string> = {
  '&': '1',
  'é': '2',
  'É': '2',
  '"': '3',
  '“': '3',
  '”': '3',
  "'": '4',
  '’': '4',
  '‘': '4',
  '(': '5',
  '-': '6',
  '–': '6',
  '—': '6',
  'è': '7',
  'È': '7',
  '_': '8',
  'ç': '9',
  'Ç': '9',
  'à': '0',
  'À': '0',
};

const ARABIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function digitFromKeyCode(code: string): string | null {
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return code.slice(6);
  return null;
}

export function digitFromKeyEvent(e: {
  code?: string;
  key?: string;
  keyCode?: number;
  which?: number;
}): string | null {
  if (e.code) {
    const byCode = digitFromKeyCode(e.code);
    if (byCode !== null) return byCode;
  }
  if (e.key && /^[0-9]$/.test(e.key)) {
    return e.key;
  }
  if (e.key && AZERTY_DIGIT_MAP[e.key]) {
    return AZERTY_DIGIT_MAP[e.key];
  }
  if (e.key && ARABIC_DIGIT_MAP[e.key]) {
    return ARABIC_DIGIT_MAP[e.key];
  }
  const kc = e.keyCode || e.which || 0;
  if (kc >= 48 && kc <= 57) return String(kc - 48);
  if (kc >= 96 && kc <= 105) return String(kc - 96);
  return null;
}

export function normalizeScannerBarcode(raw: string): string {
  const trimmed = raw.replace(/[\r\n\t\u200e\u200f\u202a-\u202e]/g, '').trim();
  if (!trimmed) return '';
  if (/^[0-9]+$/.test(trimmed)) return trimmed;

  // Convert unshifted FR AZERTY top-row symbols or Arabic-Indic digits back to ASCII digits
  let converted = '';
  for (const ch of trimmed) {
    if (ch >= '0' && ch <= '9') {
      converted += ch;
    } else if (AZERTY_DIGIT_MAP[ch]) {
      converted += AZERTY_DIGIT_MAP[ch];
    } else if (ARABIC_DIGIT_MAP[ch]) {
      converted += ARABIC_DIGIT_MAP[ch];
    } else {
      // Not a pure AZERTY/Arabic barcode string (e.g. SKU like DH-VAS-001 or search text)
      return trimmed;
    }
  }
  return converted.length >= 6 ? converted : trimmed;
}

export function formatPhone(value: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+')) {
    return trimmed.replace(/\s+/g, ' ');
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/(\d{2})(?=\d)/g, '$1 ');
}

const CATEGORY_SKU_CODES: Record<string, string> = {
  'Vases & Céramique': 'VAS',
  Luminaires: 'LUM',
  'Textile & Coussins': 'TEX',
  'Miroirs & Muraux': 'MIR',
  'Bougies & Parfums': 'BOU',
  'Plateaux & Objets': 'PLA',
  'Mobilier d’appoint': 'MOB',
  'Arts de la table': 'TAB',
};

export function generateSku(category: string, existingSkus: string[] = []): string {
  const code = CATEGORY_SKU_CODES[category] ?? 'ART';
  const prefix = `DH-${code}-`;
  const usedNumbers = existingSkus
    .filter((s) => s.toUpperCase().startsWith(prefix))
    .map((s) => parseInt(s.slice(prefix.length), 10))
    .filter((n) => Number.isFinite(n));
  let next = usedNumbers.length > 0 ? Math.max(...usedNumbers) + 1 : 1;
  while (existingSkus.some((s) => s.toUpperCase() === `${prefix}${String(next).padStart(3, '0')}`)) {
    next += 1;
  }
  return `${prefix}${String(next).padStart(3, '0')}`;
}

export function paymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'especes':
      return 'Espèces';
    case 'carte':
      return 'Carte CIB / Edahabia';
    case 'virement':
      return 'Virement';
    case 'cheque':
      return 'Chèque';
  }
}

export function orderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'en_attente':
      return 'En attente';
    case 'commande_fournisseur':
      return 'Commandé fournisseur';
    case 'recu_boutique':
      return 'Reçu en boutique';
    case 'pret':
      return 'Prêt';
    case 'livre':
      return 'Livré';
    case 'annule':
      return 'Annulé';
  }
}

export function orderStatusTone(status: OrderStatus): string {
  switch (status) {
    case 'livre':
    case 'pret':
      return 'text-ok';
    case 'annule':
      return 'text-danger';
    case 'en_attente':
    case 'commande_fournisseur':
      return 'text-warn';
    case 'recu_boutique':
      return 'text-accent-text';
  }
}

export interface OrderDueAlert {
  level: 'overdue' | 'today' | 'soon';
  daysDelta: number;
  label: string;
}

export function getOrderDueAlert(order: {
  kind: 'commande' | 'devis';
  status: OrderStatus;
  dueDate: string;
}): OrderDueAlert | null {
  if (order.kind !== 'commande' || order.status === 'livre' || order.status === 'annule') {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(order.dueDate || '');
  if (!match) return null;
  const due = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysDelta = Math.round((due.getTime() - today.getTime()) / 86_400_000);

  if (daysDelta < 0) {
    const daysLate = Math.abs(daysDelta);
    return {
      level: 'overdue',
      daysDelta,
      label: `En retard de ${daysLate} j`,
    };
  }
  if (daysDelta === 0) {
    return {
      level: 'today',
      daysDelta: 0,
      label: 'Échéance aujourd’hui',
    };
  }
  if (daysDelta <= 2) {
    return {
      level: 'soon',
      daysDelta,
      label: daysDelta === 1 ? 'Demain' : `Dans ${daysDelta} j`,
    };
  }
  return null;
}

export function purchaseOrderStatusLabel(status: PurchaseOrderStatus): string {
  switch (status) {
    case 'brouillon':
      return 'Brouillon';
    case 'envoye':
      return 'En attente';
    case 'recu_partiel':
      return 'Reçu partiel';
    case 'recu':
      return 'Entré en stock';
  }
}

export function purchaseOrderStatusTone(status: PurchaseOrderStatus): string {
  switch (status) {
    case 'recu':
      return 'text-ok';
    case 'envoye':
    case 'recu_partiel':
      return 'text-warn';
    case 'brouillon':
      return 'text-ink-muted';
  }
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  if (IS_DEMO_MODE) {
    emitDemoBlocked('L’export CSV est désactivé en mode démonstration.');
    return;
  }
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[;"\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function nextId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function hashPassword(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
