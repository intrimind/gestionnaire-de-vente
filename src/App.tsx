/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ClipboardList,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type {
  AppState,
  Client,
  CustomerOrder,
  Expense,
  NavSection,
  OrderPayment,
  OrderStatus,
  Product,
  PurchaseOrder,
  Sale,
  SaleReturn,
  StockMovement,
  StoreSettings,
  Supplier,
  ThemeMode,
  UserRole,
} from './types';
import { INITIAL_STATE } from './data/seed';
import {
  formatDZD,
  generateBarcode,
  generateSku,
  getOrderDueAlert,
  hashPassword,
  nextId,
} from './utils/format';
import { DashboardView } from './components/DashboardView';
import { PosView } from './components/PosView';
import { SalesView } from './components/SalesView';
import { StockView } from './components/StockView';
import { OrdersView } from './components/OrdersView';
import { ClientsView } from './components/ClientsView';
import { SuppliersView } from './components/SuppliersView';
import { AccountingView } from './components/AccountingView';
import { SettingsView } from './components/SettingsView';
import { PrintReceiptModal } from './components/PrintReceiptModal';
import { PrintLabelModal } from './components/PrintLabelModal';
import {
  PrintPaymentReceiptModal,
  type PaymentReceiptPayload,
} from './components/PrintPaymentReceiptModal';
import { PrintReturnReceiptModal } from './components/PrintReturnReceiptModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Modal } from './components/Modal';
import {
  isValidAppState,
  pullStoreState,
  pushStoreState,
  supabase,
  type CloudSyncStatus,
} from './lib/supabase';
import { loadLicenseState, type LicenseState } from './lib/license';
import { ActivationModal, ActivationScreen } from './components/ActivationScreen';
import {
  DEMO_BLOCKED_EVENT,
  DESKTOP_DOWNLOAD_URL,
  IS_DEMO_MODE,
  IS_DESKTOP_MODE,
  IS_WEB_MODE,
} from './lib/appMode';
import { WebAuthGate } from './components/WebAuthGate';

const STORAGE_KEY = 'decor-home-state-v1';
const UPDATED_AT_KEY = 'decor-home-updated-at-v1';
const LAST_SYNCED_KEY = 'decor-home-last-synced-at-v1';
const THEME_KEY = 'decor-home-theme';

interface ToastMessage {
  id: number;
  message: string;
  tone: 'ok' | 'warn' | 'danger';
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  gerantOnly?: boolean;
}[] = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'pos', label: 'Caisse (POS)', icon: ShoppingCart },
  { id: 'sales', label: 'Ventes', icon: ShoppingBag },
  { id: 'stock', label: 'Stock & Catalogue', icon: Package },
  { id: 'orders', label: 'Commandes & Devis', icon: ClipboardList },
  { id: 'clients', label: 'Fichier client', icon: Users },
  { id: 'suppliers', label: 'Fournisseurs', icon: Truck, gerantOnly: true },
  { id: 'accounting', label: 'Comptabilité', icon: Receipt, gerantOnly: true },
  { id: 'settings', label: 'Paramètres', icon: Settings, gerantOnly: true },
];

function mergeWithInitialState(parsed: Partial<AppState>): AppState {
  return {
    ...INITIAL_STATE,
    ...parsed,
    products: Array.isArray(parsed.products) ? parsed.products : INITIAL_STATE.products,
    stockMovements: Array.isArray(parsed.stockMovements)
      ? parsed.stockMovements
      : INITIAL_STATE.stockMovements,
    clients: Array.isArray(parsed.clients) ? parsed.clients : INITIAL_STATE.clients,
    sales: Array.isArray(parsed.sales) ? parsed.sales : INITIAL_STATE.sales,
    returns: Array.isArray(parsed.returns) ? parsed.returns : [],
    orders: Array.isArray(parsed.orders) ? parsed.orders : INITIAL_STATE.orders,
    suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : INITIAL_STATE.suppliers,
    purchaseOrders: Array.isArray(parsed.purchaseOrders)
      ? parsed.purchaseOrders
      : INITIAL_STATE.purchaseOrders,
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : INITIAL_STATE.expenses,
    productCategories:
      parsed.productCategories && parsed.productCategories.length > 0
        ? parsed.productCategories
        : INITIAL_STATE.productCategories,
    expenseCategories:
      parsed.expenseCategories && parsed.expenseCategories.length > 0
        ? parsed.expenseCategories
        : INITIAL_STATE.expenseCategories,
    settings: { ...INITIAL_STATE.settings, ...(parsed.settings ?? {}) },
  };
}

function loadInitialState(): AppState {
  if (IS_DEMO_MODE) return INITIAL_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidAppState(parsed)) return INITIAL_STATE;
    return mergeWithInitialState(parsed);
  } catch {
    return INITIAL_STATE;
  }
}

function loadInitialLastSyncedAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_SYNCED_KEY);
  } catch {
    return null;
  }
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [role, setRole] = useState<UserRole>('gerant');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [labelProduct, setLabelProduct] = useState<Product | null>(null);
  const [paymentReceipt, setPaymentReceipt] = useState<PaymentReceiptPayload | null>(null);
  const [returnReceipt, setReturnReceipt] = useState<SaleReturn | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);

  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(() => !IS_WEB_MODE || !supabase);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => loadInitialLastSyncedAt());
  const [syncError, setSyncError] = useState<string | null>(null);

  const [license, setLicense] = useState<LicenseState | null>(null);
  const [activationModalOpen, setActivationModalOpen] = useState(false);

  const hasMountedRef = useRef(false);
  const skipNextPushRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (IS_DEMO_MODE) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (hasMountedRef.current && !skipNextPushRef.current) {
        window.localStorage.setItem(UPDATED_AT_KEY, new Date().toISOString());
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#1E2124' : '#F0F1EE');
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    if (
      role === 'vendeur' &&
      (activeNav === 'suppliers' || activeNav === 'accounting' || activeNav === 'settings')
    ) {
      setActiveNav('dashboard');
    }
  }, [role, activeNav]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeNav]);

  useEffect(() => {
    if (!IS_DESKTOP_MODE) return;
    let active = true;
    const refreshLicense = () => {
      void loadLicenseState().then((next) => {
        if (active) setLicense(next);
      });
    };
    refreshLicense();
    const intervalId = window.setInterval(refreshLicense, 60 * 60 * 1000);
    window.addEventListener('focus', refreshLicense);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshLicense);
    };
  }, []);

  const notify = useCallback((message: string, tone: ToastMessage['tone'] = 'ok') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 3200);
  }, []);

  useEffect(() => {
    if (!IS_DEMO_MODE) return;
    const handleBlocked = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      notify(detail || 'Action désactivée en mode démonstration.', 'warn');
    };
    window.addEventListener(DEMO_BLOCKED_EVENT, handleBlocked);
    return () => window.removeEventListener(DEMO_BLOCKED_EVENT, handleBlocked);
  }, [notify]);

  const formatSyncErr = (err: unknown): string => {
    let rawMessage = '';
    let code = '';
    let hint = '';

    if (err instanceof Error) {
      rawMessage = err.message ?? '';
    } else if (err && typeof err === 'object') {
      const obj = err as { message?: unknown; code?: unknown; hint?: unknown; error_description?: unknown };
      if (typeof obj.message === 'string') rawMessage = obj.message;
      else if (typeof obj.error_description === 'string') rawMessage = obj.error_description;
      if (typeof obj.code === 'string') code = obj.code;
      if (typeof obj.hint === 'string') hint = obj.hint;
    }

    const lower = rawMessage.toLowerCase();
    if (
      code === '42P01' ||
      code === 'PGRST205' ||
      lower.includes('could not find the table') ||
      lower.includes('does not exist')
    ) {
      return 'Espace de stockage cloud introuvable. Contactez l’administrateur.';
    }
    if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
      return `Accès refusé par le serveur cloud. ${rawMessage ? `Détail : ${rawMessage}` : 'Vérifiez les droits d’accès.'}`;
    }
    if (code === 'PGRST301' || lower.includes('jwt') || lower.includes('not authenticated')) {
      return 'Session expirée : déconnectez-vous puis reconnectez-vous à votre compte.';
    }
    if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
      return 'Connexion réseau impossible vers le serveur cloud. Vérifiez votre accès Internet.';
    }
    if (rawMessage) {
      return [code ? `[${code}]` : '', rawMessage, hint ? `(${hint})` : ''].filter(Boolean).join(' ');
    }
    return 'Impossible de contacter le serveur cloud pour le moment.';
  };

  const handlePushCloud = useCallback(async () => {
    if (!cloudUserId || !supabase) return;
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const serverUpdatedAt = await pushStoreState(cloudUserId, stateRef.current);
      window.localStorage.setItem(UPDATED_AT_KEY, serverUpdatedAt);
      window.localStorage.setItem(LAST_SYNCED_KEY, serverUpdatedAt);
      setLastSyncedAt(serverUpdatedAt);
      setSyncStatus('synced');
      notify('Données envoyées vers le cloud.', 'ok');
    } catch (err) {
      setSyncStatus('error');
      setSyncError(formatSyncErr(err));
    }
  }, [cloudUserId, notify]);

  const handlePullCloud = useCallback(async () => {
    if (!cloudUserId || !supabase) return;
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const snapshot = await pullStoreState(cloudUserId);
      if (!snapshot) {
        setSyncStatus('synced');
        notify('Aucune sauvegarde trouvée dans le cloud pour ce compte.', 'warn');
        return;
      }
      skipNextPushRef.current = true;
      setState(mergeWithInitialState(snapshot.data));
      window.localStorage.setItem(UPDATED_AT_KEY, snapshot.updatedAt);
      window.localStorage.setItem(LAST_SYNCED_KEY, snapshot.updatedAt);
      setLastSyncedAt(snapshot.updatedAt);
      setSyncStatus('synced');
      notify('Données récupérées depuis le cloud.', 'ok');
    } catch (err) {
      setSyncStatus('error');
      setSyncError(formatSyncErr(err));
    }
  }, [cloudUserId, notify]);

  const handleSyncNow = useCallback(
    async (overrideUserId?: string, silent = false) => {
      const uid = overrideUserId ?? cloudUserId;
      if (!uid || !supabase) return;
      if (!navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const snapshot = await pullStoreState(uid);
        const localUpdatedRaw = window.localStorage.getItem(UPDATED_AT_KEY);
        const localMs = localUpdatedRaw ? new Date(localUpdatedRaw).getTime() : 0;
        const cloudMs = snapshot ? new Date(snapshot.updatedAt).getTime() : 0;

        if (snapshot && cloudMs > localMs + 1000) {
          skipNextPushRef.current = true;
          setState(mergeWithInitialState(snapshot.data));
          window.localStorage.setItem(UPDATED_AT_KEY, snapshot.updatedAt);
          window.localStorage.setItem(LAST_SYNCED_KEY, snapshot.updatedAt);
          setLastSyncedAt(snapshot.updatedAt);
          setSyncStatus('synced');
          if (!silent) notify('Données mises à jour depuis le cloud.', 'ok');
        } else {
          const serverUpdatedAt = await pushStoreState(uid, stateRef.current);
          window.localStorage.setItem(UPDATED_AT_KEY, serverUpdatedAt);
          window.localStorage.setItem(LAST_SYNCED_KEY, serverUpdatedAt);
          setLastSyncedAt(serverUpdatedAt);
          setSyncStatus('synced');
          if (!silent) notify('Synchronisation cloud réussie.', 'ok');
        }
      } catch (err) {
        setSyncStatus('error');
        setSyncError(formatSyncErr(err));
      }
    },
    [cloudUserId, notify]
  );

  // Keep browser / desktop window title synced with configured store name
  useEffect(() => {
    const name = state.settings.storeName.trim();
    document.title = name ? `${name} — Gestion` : 'Gestion Boutique';
  }, [state.settings.storeName]);

  // Track Supabase Auth session (désactivé en mode desktop local et mode démo)
  useEffect(() => {
    if (IS_DESKTOP_MODE || IS_DEMO_MODE) {
      setAuthChecked(true);
      return;
    }
    const client = supabase;
    if (!client) {
      setAuthChecked(true);
      return;
    }
    let mounted = true;

    void client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const user = data.session?.user ?? null;
      setCloudUserId(user?.id ?? null);
      setCloudUserEmail(user?.email ?? null);
      setAuthChecked(true);
      if (user) {
        void handleSyncNow(user.id, true);
      }
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const user = session?.user ?? null;
      setCloudUserId(user?.id ?? null);
      setCloudUserEmail(user?.email ?? null);
      setAuthChecked(true);
      if (user) {
        void handleSyncNow(user.id, true);
      } else {
        setSyncStatus('idle');
        setSyncError(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-sync automatically when coming back online
  useEffect(() => {
    const onOnline = () => {
      if (cloudUserId) void handleSyncNow(cloudUserId, true);
    };
    const onOffline = () => {
      if (cloudUserId) setSyncStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [cloudUserId, handleSyncNow]);

  // Debounced auto-push on local state changes when signed in & online
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }
    if (IS_DESKTOP_MODE || IS_DEMO_MODE || !cloudUserId || !supabase) return;
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    const timer = window.setTimeout(() => {
      setSyncStatus('syncing');
      setSyncError(null);
      pushStoreState(cloudUserId, stateRef.current)
        .then((serverUpdatedAt) => {
          window.localStorage.setItem(UPDATED_AT_KEY, serverUpdatedAt);
          window.localStorage.setItem(LAST_SYNCED_KEY, serverUpdatedAt);
          setLastSyncedAt(serverUpdatedAt);
          setSyncStatus('synced');
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncError(formatSyncErr(err));
        });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [state, cloudUserId]);

  const navigate = (section: NavSection) => {
    setActiveNav(section);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleRequestRole = (targetRole: UserRole) => {
    if (targetRole === role) return;
    if (targetRole === 'vendeur') {
      setRole('vendeur');
      if (state.settings.managerPasswordHash) {
        notify('Mode Vendeur activé — accès Gérant verrouillé.', 'ok');
      }
      return;
    }
    if (state.settings.managerPasswordHash) {
      setUnlockInput('');
      setUnlockError('');
      setUnlockModalOpen(true);
      setMobileMenuOpen(false);
    } else {
      setRole('gerant');
    }
  };

  const handleUnlockGerant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockInput) {
      setUnlockError('Veuillez saisir le mot de passe Gérant.');
      return;
    }
    setUnlockBusy(true);
    try {
      const hash = await hashPassword(unlockInput);
      if (hash === state.settings.managerPasswordHash) {
        setRole('gerant');
        setUnlockModalOpen(false);
        setUnlockInput('');
        setUnlockError('');
        notify('Session Gérant déverrouillée.', 'ok');
      } else {
        setUnlockError('Mot de passe incorrect.');
      }
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleCompleteSale = (sale: Sale) => {
    setState((prev) => {
      const updatedProducts = prev.products.map((p) => {
        const line = sale.items.find((i) => i.productId === p.id);
        if (!line) return p;
        return { ...p, stock: Math.max(0, p.stock - line.qty) };
      });
      const newMovements: StockMovement[] = sale.items.map((item) => ({
        id: nextId('mv'),
        date: sale.date,
        productId: item.productId,
        productName: item.name,
        type: 'vente',
        quantityDelta: -item.qty,
        reason: `Vente ${sale.receiptNumber}`,
        user: sale.cashier,
      }));
      const earnedPoints = Math.floor(sale.total / 1000);
      const updatedClients = sale.clientId
        ? prev.clients.map((c) =>
            c.id === sale.clientId ? { ...c, loyaltyPoints: c.loyaltyPoints + earnedPoints } : c
          )
        : prev.clients;

      return {
        ...prev,
        products: updatedProducts,
        clients: updatedClients,
        sales: [sale, ...prev.sales],
        stockMovements: [...newMovements, ...prev.stockMovements],
      };
    });
    notify(`Vente ${sale.receiptNumber} enregistrée (${formatDZD(sale.total)}).`, 'ok');
  };

  const handleCancelSale = (saleId: string) => {
    const target = state.sales.find((s) => s.id === saleId);
    if (!target) return;
    if ((state.returns ?? []).some((r) => r.saleId === saleId)) {
      notify(
        `Impossible d’annuler ${target.receiptNumber} : un retour est déjà enregistré sur ce ticket.`,
        'warn'
      );
      return;
    }
    setState((prev) => {
      const sale = prev.sales.find((s) => s.id === saleId);
      if (!sale) return prev;
      if ((prev.returns ?? []).some((r) => r.saleId === saleId)) return prev;
      const isOrderPayment = Boolean(sale.note?.startsWith('Versement '));
      const updatedProducts = isOrderPayment
        ? prev.products
        : prev.products.map((p) => {
            const line = sale.items.find((i) => i.productId === p.id);
            if (!line) return p;
            return { ...p, stock: p.stock + line.qty };
          });
      const restoreMovements: StockMovement[] = isOrderPayment
        ? []
        : sale.items.map((item) => ({
            id: nextId('mv'),
            date: new Date().toISOString(),
            productId: item.productId,
            productName: item.name,
            type: 'entree',
            quantityDelta: item.qty,
            reason: `Annulation vente ${sale.receiptNumber}`,
            user: 'Gérant',
          }));
      const earnedPoints = Math.floor(sale.total / 1000);
      const updatedClients = sale.clientId
        ? prev.clients.map((c) =>
            c.id === sale.clientId
              ? { ...c, loyaltyPoints: Math.max(0, c.loyaltyPoints - earnedPoints) }
              : c
          )
        : prev.clients;
      return {
        ...prev,
        products: updatedProducts,
        clients: updatedClients,
        sales: prev.sales.filter((s) => s.id !== saleId),
        stockMovements: [...restoreMovements, ...prev.stockMovements],
      };
    });
    notify(`Vente ${target.receiptNumber} annulée et stock ajusté.`, 'warn');
  };

  const handleCreateReturn = (saleReturn: SaleReturn) => {
    if (role !== 'gerant') return;
    setState((prev) => {
      const updatedProducts = prev.products.map((p) => {
        const retItem = saleReturn.items.find((i) => i.productId === p.id && i.restock);
        if (!retItem) return p;
        return { ...p, stock: p.stock + retItem.qty };
      });
      const newMovements: StockMovement[] = saleReturn.items.map((item) => ({
        id: nextId('mv'),
        date: saleReturn.date,
        productId: item.productId,
        productName: item.name,
        type: item.restock ? 'entree' : 'casse',
        quantityDelta: item.restock ? item.qty : 0,
        reason: item.restock
          ? `Retour client ${saleReturn.returnNumber} (${saleReturn.receiptNumber})`
          : `Retour défectueux ${saleReturn.returnNumber} · non remis en stock`,
        user: saleReturn.cashier,
      }));
      const refundExpense: Expense | null =
        saleReturn.resolution === 'remboursement' && saleReturn.totalRefund > 0
          ? {
              id: nextId('exp'),
              date: saleReturn.date.slice(0, 10),
              label: `Remboursement client · ${saleReturn.clientName}`,
              category: 'Remboursement client',
              amount: saleReturn.totalRefund,
              paymentMethod: saleReturn.method,
              reference: saleReturn.returnNumber,
            }
          : null;
      return {
        ...prev,
        products: updatedProducts,
        returns: [saleReturn, ...(prev.returns ?? [])],
        stockMovements: [...newMovements, ...prev.stockMovements],
        expenses: refundExpense ? [refundExpense, ...prev.expenses] : prev.expenses,
      };
    });
    notify(`Retour ${saleReturn.returnNumber} enregistré (${formatDZD(saleReturn.totalRefund)}).`, 'ok');
  };

  const handleSaveProduct = (product: Product, isNew: boolean) => {
    const skuKey = product.sku.trim().toLowerCase();
    const barcodeKey = product.barcode.trim().toLowerCase();
    const skuConflict = skuKey
      ? state.products.find(
          (p) => p.id !== product.id && p.sku.trim().toLowerCase() === skuKey
        )
      : undefined;
    if (skuConflict) {
      notify(
        `Impossible d’enregistrer : la référence « ${product.sku} » est déjà utilisée par « ${skuConflict.name} ».`,
        'danger'
      );
      return;
    }
    const barcodeConflict = barcodeKey
      ? state.products.find(
          (p) => p.id !== product.id && p.barcode.trim().toLowerCase() === barcodeKey
        )
      : undefined;
    if (barcodeConflict) {
      notify(
        `Impossible d’enregistrer : le code-barres « ${product.barcode} » est déjà utilisé par « ${barcodeConflict.name} ».`,
        'danger'
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      products: isNew
        ? [product, ...prev.products]
        : prev.products.map((p) => (p.id === product.id ? product : p)),
    }));
    notify(
      isNew ? `Article « ${product.name} » ajouté.` : `Fiche « ${product.name} » mise à jour.`,
      'ok'
    );
  };

  const handleDeleteProduct = (productId: string) => {
    const target = state.products.find((p) => p.id === productId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
    notify(`Article « ${target.name} » supprimé.`, 'warn');
  };

  const getProductUsage = (productId: string) => ({
    sales: state.sales.filter((s) => s.items.some((i) => i.productId === productId)).length,
    returns: (state.returns ?? []).filter((r) =>
      r.items.some((i) => i.productId === productId)
    ).length,
    orders: state.orders.filter((o) => o.items.some((i) => i.productId === productId)).length,
    purchaseOrders: state.purchaseOrders.filter((po) =>
      po.items.some((i) => i.productId === productId)
    ).length,
  });

  const handleAdjustStock = (
    productId: string,
    type: StockMovement['type'],
    delta: number,
    reason: string
  ) => {
    setState((prev) => {
      const target = prev.products.find((p) => p.id === productId);
      if (!target) return prev;
      const nextStock = Math.max(0, target.stock + delta);
      const movement: StockMovement = {
        id: nextId('mv'),
        date: new Date().toISOString(),
        productId,
        productName: target.name,
        type,
        quantityDelta: nextStock - target.stock,
        reason,
        user: role === 'gerant' ? 'Gérant' : 'Vendeur',
      };
      return {
        ...prev,
        products: prev.products.map((p) => (p.id === productId ? { ...p, stock: nextStock } : p)),
        stockMovements: [movement, ...prev.stockMovements],
      };
    });
    notify('Mouvement de stock enregistré.', 'ok');
  };

  const handleSaveOrder = (order: CustomerOrder, isEditing: boolean) => {
    setState((prev) => ({
      ...prev,
      orders: isEditing
        ? prev.orders.map((o) => (o.id === order.id ? order : o))
        : [order, ...prev.orders],
    }));
    notify(
      isEditing
        ? `${order.reference} mis à jour.`
        : order.kind === 'commande'
          ? `Commande ${order.reference} enregistrée.`
          : `Devis ${order.reference} créé.`,
      'ok'
    );
  };

  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
    }));
    notify('Statut de commande mis à jour.', 'ok');
  };

  const handleAddOrderPayment = (
    orderId: string,
    payment: OrderPayment,
    markDelivered: boolean
  ) => {
    setState((prev) => {
      const target = prev.orders.find((o) => o.id === orderId);
      if (!target) return prev;
      const existingPayments =
        target.payments && target.payments.length > 0
          ? target.payments
          : target.depositPaid > 0
            ? [
                {
                  id: `legacy-${target.id}`,
                  date: target.date,
                  amount: target.depositPaid,
                  method: 'especes' as const,
                  note: 'Acompte initial',
                },
              ]
            : [];
      const nextPayments = [...existingPayments, payment];
      const nextDeposit = Math.min(
        target.total,
        nextPayments.reduce((a, p) => a + p.amount, 0)
      );
      const year = new Date().getFullYear();
      const seq = String(419 + prev.sales.length).padStart(4, '0');
      const sale: Sale = {
        id: nextId('sale'),
        receiptNumber: `TK-${year}-${seq}`,
        date: payment.date,
        clientId: target.clientId,
        clientName: target.clientName,
        items: target.items,
        subtotal: payment.amount,
        discountAmount: 0,
        total: payment.amount,
        paymentMethod: payment.method,
        amountReceived: payment.amount,
        changeDue: 0,
        cashier: role === 'gerant' ? 'Gérant' : 'Vendeur',
        note: `Versement ${target.reference}${payment.note ? ` · ${payment.note}` : ''}`,
      };
      return {
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                depositPaid: nextDeposit,
                payments: nextPayments,
                status: markDelivered ? 'livre' : o.status,
              }
            : o
        ),
        sales: [sale, ...prev.sales],
      };
    });
    notify(`Versement de ${formatDZD(payment.amount)} enregistré.`, 'ok');
  };

  const handleConvertQuoteToOrder = (orderId: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              kind: 'commande',
              reference: o.reference.replace('DEV-', 'CMD-'),
              status: 'en_attente',
            }
          : o
      ),
    }));
    notify('Devis converti en commande client.', 'ok');
  };

  const handleDeleteOrder = (orderId: string) => {
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) return;
    if (target.kind === 'commande' && target.depositPaid > 0) {
      notify(
        'Impossible de supprimer une commande ayant déjà des versements enregistrés. Utilisez le statut « Annulé ».',
        'danger'
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== orderId),
    }));
    notify(
      target.kind === 'devis'
        ? `Devis ${target.reference} supprimé.`
        : `Commande ${target.reference} supprimée.`,
      'warn'
    );
  };

  const handleSaveClient = (client: Client, isNew: boolean) => {
    setState((prev) => ({
      ...prev,
      clients: isNew
        ? [client, ...prev.clients]
        : prev.clients.map((c) => (c.id === client.id ? client : c)),
    }));
    notify(isNew ? `Client « ${client.name} » ajouté.` : `Fiche client mise à jour.`, 'ok');
  };

  const handleDeleteClient = (clientId: string) => {
    const target = state.clients.find((c) => c.id === clientId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== clientId),
    }));
    notify(`Client « ${target.name} » supprimé.`, 'warn');
  };

  const handleSaveSupplier = (supplier: Supplier) => {
    const isNew = !state.suppliers.some((s) => s.id === supplier.id);
    setState((prev) => ({
      ...prev,
      suppliers: isNew
        ? [supplier, ...prev.suppliers]
        : prev.suppliers.map((s) => (s.id === supplier.id ? supplier : s)),
      purchaseOrders: isNew
        ? prev.purchaseOrders
        : prev.purchaseOrders.map((po) =>
            po.supplierId === supplier.id ? { ...po, supplierName: supplier.name } : po
          ),
    }));
    notify(
      isNew
        ? `Fournisseur « ${supplier.name} » ajouté.`
        : `Fiche fournisseur « ${supplier.name} » mise à jour.`,
      'ok'
    );
  };

  const handleDeleteSupplier = (supplierId: string) => {
    const target = state.suppliers.find((s) => s.id === supplierId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.filter((s) => s.id !== supplierId),
      products: prev.products.map((p) =>
        p.supplierId === supplierId ? { ...p, supplierId: '' } : p
      ),
    }));
    notify(`Fournisseur « ${target.name} » supprimé.`, 'warn');
  };

  const applyPurchaseOrderToInventory = (
    prev: AppState,
    po: PurchaseOrder
  ): {
    products: Product[];
    movements: StockMovement[];
    updatedPo: PurchaseOrder;
    createdCount: number;
    expense?: Expense;
  } => {
    const workingProducts = [...prev.products];
    const takenSkus = workingProducts.map((p) => p.sku);
    const takenBarcodes = workingProducts.map((p) => p.barcode);
    const newMovements: StockMovement[] = [];
    let createdCount = 0;

    const updatedItems = po.items.map((item) => {
      const existingIdx = workingProducts.findIndex(
        (prod) =>
          (item.productId && prod.id === item.productId) ||
          (item.barcode && prod.barcode.toLowerCase() === item.barcode.toLowerCase()) ||
          (item.sku && prod.sku.toLowerCase() === item.sku.toLowerCase())
      );

      if (existingIdx >= 0) {
        const current = workingProducts[existingIdx];
        const nextStock = current.stock + item.qty;
        workingProducts[existingIdx] = {
          ...current,
          stock: nextStock,
          purchasePrice: item.unitCost > 0 ? item.unitCost : current.purchasePrice,
          salePrice: item.salePrice && item.salePrice > 0 ? item.salePrice : current.salePrice,
          supplierId: current.supplierId || po.supplierId,
        };
        newMovements.push({
          id: nextId('mv'),
          date: new Date().toISOString(),
          productId: current.id,
          productName: current.name,
          type: 'entree',
          quantityDelta: item.qty,
          reason: `Bon d’achat ${po.reference}`,
          user: 'Gérant',
        });
        return {
          ...item,
          productId: current.id,
          sku: item.sku || current.sku,
          barcode: item.barcode || current.barcode,
          isNewProduct: false,
        };
      }

      // Create new article directly from the supplier BL line
      const category = item.category || prev.productCategories[0] || 'Divers';
      const sku = item.sku.trim() || generateSku(category, takenSkus);
      const barcode =
        item.barcode && item.barcode.trim()
          ? item.barcode.trim()
          : generateBarcode(prev.settings.barcodePrefix, takenBarcodes);
      takenSkus.push(sku);
      takenBarcodes.push(barcode);

      const words = item.name.trim().split(/\s+/);
      const monogram =
        words.length >= 2
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : item.name.slice(0, 2).toUpperCase();

      const newProduct: Product = {
        id: nextId('p'),
        sku,
        barcode,
        name: item.name.trim(),
        variant: `${item.unit || 'PCS'} · ${po.supplierName}`,
        category,
        location: 'Boutique',
        purchasePrice: item.unitCost,
        salePrice: item.salePrice && item.salePrice > 0 ? item.salePrice : item.unitCost,
        stock: item.qty,
        minStock: 2,
        supplierId: po.supplierId,
        monogram,
        accentTone: '#7EC4AB',
        unit: item.unit || 'PCS',
      };
      workingProducts.unshift(newProduct);
      createdCount += 1;

      newMovements.push({
        id: nextId('mv'),
        date: new Date().toISOString(),
        productId: newProduct.id,
        productName: newProduct.name,
        type: 'entree',
        quantityDelta: item.qty,
        reason: `Nouvel article · ${po.reference}`,
        user: 'Gérant',
      });

      return {
        ...item,
        productId: newProduct.id,
        sku: newProduct.sku,
        barcode: newProduct.barcode,
        isNewProduct: true,
      };
    });

    const shouldCreateExpense =
      Boolean(po.recordedAsExpense) && po.paymentMethod !== 'credit' && po.totalCost > 0;
    const expense: Expense | undefined = shouldCreateExpense
      ? {
          id: nextId('exp'),
          date: po.expectedDate || new Date().toISOString().slice(0, 10),
          label: `Bon d’achat ${po.supplierName}`,
          category: prev.expenseCategories.includes('Achat fournisseur')
            ? 'Achat fournisseur'
            : prev.expenseCategories[0] || 'Achat fournisseur',
          amount: po.totalCost,
          paymentMethod: po.paymentMethod && po.paymentMethod !== 'credit' ? po.paymentMethod : 'especes',
          reference: po.reference,
        }
      : undefined;

    return {
      products: workingProducts,
      movements: newMovements,
      updatedPo: { ...po, items: updatedItems, status: 'recu' },
      createdCount,
      expense,
    };
  };

  const handleSavePurchaseOrder = (po: PurchaseOrder, receiveNow: boolean) => {
    if (!receiveNow) {
      setState((prev) => ({
        ...prev,
        purchaseOrders: [po, ...prev.purchaseOrders],
      }));
      notify(`Bon ${po.reference} enregistré en brouillon.`, 'ok');
      return;
    }

    const createdArticles = po.items.filter(
      (item) =>
        !state.products.some(
          (prod) =>
            (item.productId && prod.id === item.productId) ||
            (item.barcode && prod.barcode.toLowerCase() === item.barcode.toLowerCase()) ||
            (item.sku && prod.sku.toLowerCase() === item.sku.toLowerCase())
        )
    ).length;

    setState((prev) => {
      const result = applyPurchaseOrderToInventory(prev, po);
      return {
        ...prev,
        products: result.products,
        purchaseOrders: [result.updatedPo, ...prev.purchaseOrders],
        stockMovements: [...result.movements, ...prev.stockMovements],
        expenses: result.expense ? [result.expense, ...prev.expenses] : prev.expenses,
      };
    });
    notify(
      createdArticles > 0
        ? `Bon ${po.reference} saisi : ${createdArticles} nouvel(aux) article(s) créé(s) et stock mis à jour.`
        : `Bon ${po.reference} saisi : stock mis à jour.`,
      'ok'
    );
  };

  const handleReceivePurchaseOrder = (poId: string) => {
    setState((prev) => {
      const po = prev.purchaseOrders.find((p) => p.id === poId);
      if (!po || po.status === 'recu') return prev;
      const result = applyPurchaseOrderToInventory(prev, {
        ...po,
        recordedAsExpense: po.paymentMethod !== 'credit',
      });
      return {
        ...prev,
        products: result.products,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId ? result.updatedPo : p
        ),
        stockMovements: [...result.movements, ...prev.stockMovements],
        expenses: result.expense ? [result.expense, ...prev.expenses] : prev.expenses,
      };
    });
    notify('Marchandise entrée en stock et mouvements mis à jour.', 'ok');
  };

  const handleDeletePurchaseOrder = (poId: string) => {
    const target = state.purchaseOrders.find((p) => p.id === poId);
    if (!target) return;
    if (target.status === 'recu') {
      notify(
        'Impossible de supprimer un bon déjà entré en stock afin de préserver la cohérence de l’inventaire.',
        'danger'
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.filter((p) => p.id !== poId),
    }));
    notify(`Bon d’achat ${target.reference} supprimé.`, 'warn');
  };

  const handleAddExpense = (expense: Expense) => {
    setState((prev) => ({
      ...prev,
      expenses: [expense, ...prev.expenses],
    }));
    notify(`Dépense de ${formatDZD(expense.amount)} enregistrée.`, 'ok');
  };

  const handleDeleteExpense = (expenseId: string) => {
    const target = state.expenses.find((e) => e.id === expenseId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
    }));
    notify(`Dépense « ${target.label} » supprimée.`, 'warn');
  };

  const handleAddProductCategory = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => {
      if (prev.productCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      return { ...prev, productCategories: [...prev.productCategories, trimmed] };
    });
    notify(`Catégorie article « ${trimmed} » ajoutée.`, 'ok');
  };

  const handleRemoveProductCategory = (name: string) => {
    setState((prev) => {
      if (prev.productCategories.length <= 1) return prev;
      return { ...prev, productCategories: prev.productCategories.filter((c) => c !== name) };
    });
    notify(`Catégorie article « ${name} » retirée.`, 'warn');
  };

  const handleAddExpenseCategory = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => {
      if (prev.expenseCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      return { ...prev, expenseCategories: [...prev.expenseCategories, trimmed] };
    });
    notify(`Catégorie dépense « ${trimmed} » ajoutée.`, 'ok');
  };

  const handleRemoveExpenseCategory = (name: string) => {
    setState((prev) => {
      if (prev.expenseCategories.length <= 1) return prev;
      return { ...prev, expenseCategories: prev.expenseCategories.filter((c) => c !== name) };
    });
    notify(`Catégorie dépense « ${name} » retirée.`, 'warn');
  };

  const handleUpdateSettings = (settings: StoreSettings) => {
    setState((prev) => ({ ...prev, settings }));
  };

  const handleResetDemoData = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
    notify('Données de démonstration rechargées.', 'warn');
  };

  const handleClearAllData = () => {
    setState((prev) => ({
      ...prev,
      products: [],
      stockMovements: [],
      clients: [],
      sales: [],
      returns: [],
      orders: [],
      suppliers: [],
      purchaseOrders: [],
      expenses: [],
    }));
    notify('Données vidées : la boutique est prête à démarrer à zéro.', 'ok');
  };

  const handleExportBackup = () => {
    if (IS_DEMO_MODE) {
      notify('Sauvegarde JSON désactivée en mode démonstration.', 'warn');
      return;
    }
    try {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          version: 1,
          state,
        },
        null,
        2
      );
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `gestion-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify('Sauvegarde JSON téléchargée.', 'ok');
    } catch {
      notify('Impossible de créer la sauvegarde.', 'danger');
    }
  };

  const handleImportBackup = (file: File) => {
    if (IS_DEMO_MODE) {
      notify('Restauration JSON désactivée en mode démonstration.', 'warn');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as unknown;
        const candidate =
          parsed && typeof parsed === 'object' && 'state' in parsed
            ? (parsed as { state: unknown }).state
            : parsed;
        if (!isValidAppState(candidate)) {
          notify('Fichier de sauvegarde invalide.', 'danger');
          return;
        }
        setState(mergeWithInitialState(candidate));
        notify('Sauvegarde restaurée avec succès.', 'ok');
      } catch {
        notify('Impossible de lire ce fichier JSON.', 'danger');
      }
    };
    reader.readAsText(file);
  };

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.gerantOnly || role === 'gerant');
  const activeLabel = visibleNavItems.find((n) => n.id === activeNav)?.label ?? 'Tableau de bord';
  const lowStockCount = state.products.filter((p) => p.stock <= p.minStock).length;
  const overdueOrdersCount = state.orders.filter(
    (o) => getOrderDueAlert(o)?.level === 'overdue'
  ).length;
  const urgentOrdersCount = state.orders.filter((o) => {
    const level = getOrderDueAlert(o)?.level;
    return level === 'overdue' || level === 'today';
  }).length;

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-sidebar-line bg-sidebar text-[#E6E8EB]">
      <div className="flex h-16 items-center justify-between border-b border-sidebar-line px-5">
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="font-display text-2xl font-semibold tracking-wide text-[#E6E8EB] whitespace-nowrap shrink-0"
        >
          {state.settings.storeName}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fermer le menu"
          className="rounded p-1 text-[#A6ADB5] hover:bg-sidebar-hover hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="Navigation principale">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-accent text-white'
                  : 'text-[#A6ADB5] hover:bg-sidebar-hover hover:text-[#E6E8EB]'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'stock' && lowStockCount > 0 && (
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-white/90' : 'text-[#E0A958]'
                  }`}
                >
                  {lowStockCount}
                </span>
              )}
              {item.id === 'orders' && urgentOrdersCount > 0 && (
                <span
                  className={`font-mono text-[10px] font-semibold tabular-nums ${
                    active
                      ? 'text-white/90'
                      : overdueOrdersCount > 0
                        ? 'text-[#E27A7A]'
                        : 'text-[#E0A958]'
                  }`}
                >
                  {urgentOrdersCount}
                </span>
              )}
            </button>
          );
        })}

        <div className="my-3 border-t border-sidebar-line" />

        <button
          type="button"
          onClick={() => {
            if (state.products[0]) setLabelProduct(state.products[0]);
            setMobileMenuOpen(false);
          }}
          className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium text-[#A6ADB5] transition-colors hover:bg-sidebar-hover hover:text-[#E6E8EB] whitespace-nowrap"
        >
          <Tag className="h-4 w-4 shrink-0" />
          Imprimer étiquettes
        </button>
      </nav>

      {/* PWA Install + Role switcher */}
      <div className="space-y-3 border-t border-sidebar-line p-4">
        <PWAInstallButton />
        <div>
          <div className="mb-2 text-[11px] text-[#959DA6]">Aperçu des droits</div>
          <div className="grid grid-cols-2 gap-1 rounded-md bg-black/25 p-1">
            <button
              type="button"
              onClick={() => handleRequestRole('gerant')}
              className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                role === 'gerant'
                  ? 'bg-[#2D3237] text-[#E6E8EB]'
                  : 'text-[#959DA6] hover:text-[#E6E8EB]'
              }`}
            >
              {role === 'vendeur' && state.settings.managerPasswordHash && (
                <Lock className="h-3 w-3 shrink-0" />
              )}
              Gérant
            </button>
            <button
              type="button"
              onClick={() => handleRequestRole('vendeur')}
              className={`rounded px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                role === 'vendeur'
                  ? 'bg-[#2D3237] text-[#E6E8EB]'
                  : 'text-[#959DA6] hover:text-[#E6E8EB]'
              }`}
            >
              Vendeur
            </button>
          </div>
          <div className="mt-2.5 text-[11px] text-[#959DA6]">Devise : Dinar algérien (DA)</div>
        </div>
      </div>
    </div>
  );

  const handleLicenseActivated = useCallback(
    (nextState: LicenseState) => {
      setLicense(nextState);
      notify('Licence à vie activée avec succès. Merci !', 'ok');
    },
    [notify]
  );

  if (IS_WEB_MODE && !authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 text-xs text-ink-muted">
        Vérification de la session…
      </div>
    );
  }

  if (IS_WEB_MODE && !cloudUserId) {
    return (
      <>
        <WebAuthGate storeName={state.settings.storeName} onNotify={notify} />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-50 rounded-md border px-4 py-2.5 text-xs font-medium text-white no-print ${
              toast.tone === 'danger'
                ? 'border-[#B94A4A] bg-[#8F3535]'
                : toast.tone === 'warn'
                  ? 'border-[#A67834] bg-[#7D5822]'
                  : 'border-[#3B7A65] bg-[#243831]'
            }`}
          >
            {toast.message}
          </div>
        )}
      </>
    );
  }

  if (IS_DESKTOP_MODE && license && license.status === 'expired') {
    return (
      <>
        <ActivationScreen
          storeName={state.settings.storeName}
          license={license}
          onActivated={handleLicenseActivated}
          onExportBackup={handleExportBackup}
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-50 rounded-md border px-4 py-2.5 text-xs font-medium text-white no-print ${
              toast.tone === 'danger'
                ? 'border-[#B94A4A] bg-[#8F3535]'
                : toast.tone === 'warn'
                  ? 'border-[#A67834] bg-[#7D5822]'
                  : 'border-[#3B7A65] bg-[#243831]'
            }`}
          >
            {toast.message}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Offline status indicator */}
      <OfflineIndicator />

      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block no-print">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden no-print"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-64 max-w-[82vw]">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-surface px-5 lg:px-8 no-print">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="rounded-md p-2 text-ink hover:bg-surface-muted lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs text-ink-subtle">
              <span className="hidden sm:inline whitespace-nowrap">{state.settings.storeName}</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="truncate font-semibold text-ink">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden text-xs text-ink-muted sm:inline whitespace-nowrap">
              {role === 'gerant' ? 'Session Gérant' : 'Session Vendeur'}
            </span>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-line bg-canvas text-ink transition-colors hover:bg-surface-muted shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            {activeNav !== 'pos' && (
              <button
                type="button"
                onClick={() => navigate('pos')}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover whitespace-nowrap shrink-0"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                Caisse
              </button>
            )}
          </div>
        </header>

        {IS_DEMO_MODE && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warn/40 bg-warn/10 px-5 py-2 text-xs text-warn lg:px-8 no-print">
            <span>
              <strong className="font-semibold text-ink">Mode démonstration (bac à sable)</strong>{' '}
              — les données sont effacées au rechargement, sans export ni ticket valable.
            </span>
            <a
              href={DESKTOP_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-accent px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-accent-hover whitespace-nowrap"
            >
              Télécharger version Windows (.exe — essai 15 j)
            </a>
          </div>
        )}

        {IS_DESKTOP_MODE && license && license.status === 'trial' && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2 text-xs lg:px-8 no-print ${
              license.daysRemaining <= 3
                ? 'border-warn/40 bg-warn/10 text-warn'
                : 'border-line bg-surface-muted/60 text-ink-muted'
            }`}
          >
            <span>
              Période d’essai gratuit :{' '}
              <strong className="font-semibold text-ink">
                {license.daysRemaining <= 1
                  ? `${license.daysRemaining} jour restant`
                  : `${license.daysRemaining} jours restants`}
              </strong>{' '}
              sur {license.trialDays}.
              {license.clockTampered && (
                <span className="ml-2 text-danger">
                  Vérifiez la date et l’heure de l’ordinateur.
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setActivationModalOpen(true)}
              className="rounded-md border border-line-strong bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-surface-muted whitespace-nowrap"
            >
              Activer la licence
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-5 lg:p-8 no-print">
          {activeNav === 'dashboard' && (
            <DashboardView
              state={state}
              role={role}
              onNavigate={navigate}
              onPrintReceipt={setReceiptSale}
              onPrintLabel={setLabelProduct}
            />
          )}
          {activeNav === 'pos' && (
            <PosView
              products={state.products}
              clients={state.clients}
              salesCount={state.sales.length}
              settings={state.settings}
              role={role}
              onCompleteSale={handleCompleteSale}
              onRequestPrint={setReceiptSale}
              onNotify={notify}
            />
          )}
          {activeNav === 'sales' && (
            <SalesView
              sales={state.sales}
              returns={state.returns ?? []}
              role={role}
              onPrintReceipt={setReceiptSale}
              onPrintReturnReceipt={setReturnReceipt}
              onCreateReturn={handleCreateReturn}
              onCancelSale={handleCancelSale}
              onNavigate={navigate}
            />
          )}
          {activeNav === 'stock' && (
            <StockView
              products={state.products}
              productCategories={state.productCategories}
              suppliers={state.suppliers}
              movements={state.stockMovements}
              role={role}
              barcodePrefix={state.settings.barcodePrefix}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              getProductUsage={getProductUsage}
              onAddProductCategory={handleAddProductCategory}
              onAdjustStock={handleAdjustStock}
              onOpenLabel={setLabelProduct}
            />
          )}
          {activeNav === 'orders' && (
            <OrdersView
              orders={state.orders}
              clients={state.clients}
              products={state.products}
              role={role}
              onSaveOrder={handleSaveOrder}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onAddOrderPayment={handleAddOrderPayment}
              onConvertQuoteToOrder={handleConvertQuoteToOrder}
              onDeleteOrder={handleDeleteOrder}
              onPrintPaymentReceipt={setPaymentReceipt}
            />
          )}
          {activeNav === 'clients' && (
            <ClientsView
              clients={state.clients}
              sales={state.sales}
              orders={state.orders}
              role={role}
              onSaveClient={handleSaveClient}
              onDeleteClient={handleDeleteClient}
            />
          )}
          {activeNav === 'suppliers' && role === 'gerant' && (
            <SuppliersView
              suppliers={state.suppliers}
              purchaseOrders={state.purchaseOrders}
              products={state.products}
              productCategories={state.productCategories}
              onSaveSupplier={handleSaveSupplier}
              onDeleteSupplier={handleDeleteSupplier}
              onSavePurchaseOrder={handleSavePurchaseOrder}
              onReceivePurchaseOrder={handleReceivePurchaseOrder}
              onDeletePurchaseOrder={handleDeletePurchaseOrder}
              onOpenLabel={setLabelProduct}
            />
          )}
          {activeNav === 'accounting' && role === 'gerant' && (
            <AccountingView
              sales={state.sales}
              expenses={state.expenses}
              expenseCategories={state.expenseCategories}
              products={state.products}
              settings={state.settings}
              onAddExpense={handleAddExpense}
              onDeleteExpense={handleDeleteExpense}
              onAddExpenseCategory={handleAddExpenseCategory}
            />
          )}
          {activeNav === 'settings' && role === 'gerant' && (
            <SettingsView
              settings={state.settings}
              productCategories={state.productCategories}
              expenseCategories={state.expenseCategories}
              sampleProduct={state.products[0] ?? null}
              sampleSale={state.sales[0] ?? null}
              onUpdateSettings={handleUpdateSettings}
              onAddProductCategory={handleAddProductCategory}
              onRemoveProductCategory={handleRemoveProductCategory}
              onAddExpenseCategory={handleAddExpenseCategory}
              onRemoveExpenseCategory={handleRemoveExpenseCategory}
              onTestReceipt={setReceiptSale}
              onTestLabel={setLabelProduct}
              onResetDemoData={handleResetDemoData}
              onClearAllData={handleClearAllData}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              cloudUserEmail={cloudUserEmail}
              syncStatus={syncStatus}
              lastSyncedAt={lastSyncedAt}
              syncError={syncError}
              onSyncNow={() => handleSyncNow()}
              onPushCloud={handlePushCloud}
              onPullCloud={handlePullCloud}
              onNotify={notify}
              license={license}
              onLicenseActivated={handleLicenseActivated}
            />
          )}
        </main>
      </div>

      {/* Print Modals */}
      <PrintReceiptModal
        sale={receiptSale}
        settings={state.settings}
        onClose={() => setReceiptSale(null)}
      />
      <PrintLabelModal
        product={labelProduct}
        products={state.products}
        settings={state.settings}
        onSelectProduct={setLabelProduct}
        onClose={() => setLabelProduct(null)}
      />
      <PrintPaymentReceiptModal
        receipt={paymentReceipt}
        settings={state.settings}
        onClose={() => setPaymentReceipt(null)}
      />
      <PrintReturnReceiptModal
        saleReturn={returnReceipt}
        settings={state.settings}
        onClose={() => setReturnReceipt(null)}
      />

      {/* Manager Password Modal */}
      <Modal
        open={unlockModalOpen}
        onClose={() => {
          setUnlockModalOpen(false);
          setUnlockInput('');
          setUnlockError('');
        }}
        title="Accès Gérant"
        subtitle="Saisissez le mot de passe pour déverrouiller les fonctions de gestion."
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleUnlockGerant} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink">
              Mot de passe Gérant
            </label>
            <input
              type="password"
              autoFocus
              value={unlockInput}
              onChange={(e) => {
                setUnlockInput(e.target.value);
                setUnlockError('');
              }}
              placeholder="Entrez votre mot de passe"
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-subtle"
            />
            {unlockError && (
              <p className="mt-1.5 text-xs font-medium text-danger">{unlockError}</p>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setUnlockModalOpen(false);
                setUnlockInput('');
                setUnlockError('');
              }}
              className="rounded-md border border-line-strong bg-transparent px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={unlockBusy}
              className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              Déverrouiller
            </button>
          </div>
        </form>
      </Modal>

      {/* Activation Modal (pendant la période d'essai sur la version Windows .exe) */}
      {IS_DESKTOP_MODE && license && license.status !== 'activated' && (
        <ActivationModal
          open={activationModalOpen}
          onClose={() => setActivationModalOpen(false)}
          license={license}
          onActivated={handleLicenseActivated}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 rounded-md border px-4 py-2.5 text-xs font-medium text-white no-print ${
            toast.tone === 'danger'
              ? 'border-[#B94A4A] bg-[#8F3535]'
              : toast.tone === 'warn'
                ? 'border-[#A67834] bg-[#7D5822]'
                : 'border-[#3B7A65] bg-[#243831]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
