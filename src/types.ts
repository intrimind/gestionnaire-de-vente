export type NavSection =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'stock'
  | 'orders'
  | 'clients'
  | 'suppliers'
  | 'accounting'
  | 'settings';

export type UserRole = 'gerant' | 'vendeur';

export type ThemeMode = 'dark' | 'light';

export type PaymentMethod = 'especes' | 'carte' | 'virement' | 'cheque';

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  variant: string;
  category: string;
  location: 'Boutique' | 'Réserve' | 'Vitrine';
  purchasePrice: number; // DZD
  salePrice: number; // DZD
  stock: number;
  minStock: number;
  supplierId: string;
  image?: string;
  monogram: string;
  accentTone: string;
  unit: string;
}

export interface StockMovement {
  id: string;
  date: string; // ISO
  productId: string;
  productName: string;
  type: 'entree' | 'sortie' | 'casse' | 'inventaire' | 'vente';
  quantityDelta: number;
  reason: string;
  user: string;
}

export interface Client {
  id: string;
  name: string;
  type: 'particulier' | 'professionnel';
  company?: string;
  phone: string;
  email: string;
  wilaya: string;
  address: string;
  discountPercent: number;
  loyaltyPoints: number;
  notes: string;
  createdAt: string;
}

export interface LineItem {
  productId: string;
  name: string;
  sku: string;
  qty: number;
  unitPrice: number;
}

export interface Sale {
  id: string;
  receiptNumber: string;
  date: string; // ISO
  clientId?: string;
  clientName: string;
  items: LineItem[];
  subtotal: number;
  discountAmount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  changeDue: number;
  cashier: string;
  note?: string;
}

export type ReturnResolution = 'remboursement' | 'avoir' | 'echange';

export interface ReturnItem {
  productId: string;
  name: string;
  sku: string;
  qty: number;
  unitPrice: number;
  restock: boolean;
}

export interface SaleReturn {
  id: string;
  returnNumber: string;
  saleId: string;
  receiptNumber: string;
  date: string; // ISO
  clientId?: string;
  clientName: string;
  items: ReturnItem[];
  totalRefund: number;
  resolution: ReturnResolution;
  method: PaymentMethod;
  reason: string;
  cashier: string;
}

export type OrderStatus =
  | 'en_attente'
  | 'commande_fournisseur'
  | 'recu_boutique'
  | 'pret'
  | 'livre'
  | 'annule';

export interface OrderPayment {
  id: string;
  date: string; // ISO
  amount: number;
  method: PaymentMethod;
  note?: string;
}

export interface CustomerOrder {
  id: string;
  reference: string;
  kind: 'commande' | 'devis';
  date: string; // ISO
  dueDate: string; // YYYY-MM-DD
  clientId: string;
  clientName: string;
  clientPhone: string;
  items: LineItem[];
  subtotal?: number;
  discountPercent?: number;
  discountAmount?: number;
  total: number;
  depositPaid: number;
  payments?: OrderPayment[];
  deliveryMode: 'retrait' | 'livraison';
  deliveryAddress: string;
  status: OrderStatus;
  notes: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  city: string;
  country: string;
  specialty: string;
  leadTimeDays: number;
  notes: string;
}

export type PurchaseOrderStatus = 'brouillon' | 'envoye' | 'recu_partiel' | 'recu';

export interface PurchaseOrderItem {
  productId?: string;
  sku: string;
  barcode?: string;
  name: string;
  category?: string;
  unit?: string;
  qty: number;
  unitCost: number;
  salePrice?: number;
  isNewProduct?: boolean;
}

export interface PurchaseOrder {
  id: string;
  reference: string;
  date: string; // ISO
  expectedDate: string; // YYYY-MM-DD
  supplierId: string;
  supplierName: string;
  items: PurchaseOrderItem[];
  totalCost: number;
  paymentMethod?: PaymentMethod | 'credit';
  recordedAsExpense?: boolean;
  status: PurchaseOrderStatus;
  notes: string;
}

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  label: string;
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  reference?: string;
}

export type LabelFormat = '45x35' | '50x30' | '40x20' | '60x40';

export interface StoreSettings {
  storeName: string;
  tagline: string;
  address: string;
  wilaya: string;
  phone: string;
  email: string;
  rc: string;
  nif: string;
  nis: string;
  receiptWidth: '80mm' | '58mm';
  receiptFooter: string;
  defaultLabelFormat: LabelFormat;
  barcodePrefix: string;
  cashDrawerOpening: number;
  autoPrintReceipt: boolean;
  scannerEnterSubmit: boolean;
  managerPasswordHash?: string;
}

export interface AppState {
  products: Product[];
  stockMovements: StockMovement[];
  clients: Client[];
  sales: Sale[];
  returns?: SaleReturn[];
  orders: CustomerOrder[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  expenses: Expense[];
  productCategories: string[];
  expenseCategories: string[];
  settings: StoreSettings;
}
