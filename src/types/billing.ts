export type CurrencyCode = 'UGX' | 'USD' | 'ZAR';

export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';

export type ReceiptStatus = 'PAID' | 'DEPOSIT' | 'REFUNDED';

export type PaymentMethod = string;

export interface PaymentOption {
  id: string;
  label: string;
  details: string;
  enabled: boolean;
}

export type NavSection = 'overview' | 'invoices' | 'receipts' | 'clients' | 'catalog' | 'company';

export interface LineItem {
  id: string;
  description: string;
  specs: string;
  serialNumber?: string;
  warranty?: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxPercent: number;
}

export interface Client {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  billingAddress: string;
  tin?: string;
  notes?: string;
  preferredCurrency: CurrencyCode;
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  currency: CurrencyCode;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  lineItems: LineItem[];
  amountPaid: number;
  notes?: string;
  terms?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Receipt {
  id: string;
  receiptNumber: string;
  clientId: string;
  invoiceId?: string;
  currency: CurrencyCode;
  paymentDate: string;
  amount: number;
  paymentMethod: PaymentMethod;
  referenceId: string;
  status: ReceiptStatus;
  lineItems?: LineItem[];
  notes?: string;
  createdAt: string;
}

export type CatalogCategory =
  | 'MAC_COMPUTERS'
  | 'AI_LAPTOPS'
  | 'WORKSTATIONS'
  | 'ACCESSORIES'
  | 'SERVICES'
  | 'AI_SYSTEMS'
  | 'HARDWARE'
  | 'CONSULTING'
  | 'MAINTENANCE';

export type HardwareCondition = 'Brand New' | 'Certified Refurbished' | 'Open Box';

export interface CatalogItem {
  id: string;
  sku: string;
  name: string;
  specs: string;
  category: CatalogCategory;
  condition?: HardwareCondition;
  warranty?: string;
  stockQty?: number;
  defaultCurrency: CurrencyCode;
  unitPrice: number;
  defaultTaxPercent: number;
  unit: string;
}

export interface CompanyProfile {
  businessName: string;
  tagline: string;
  website: string;
  phone: string;
  email: string;
  location: string;
  tinNumber: string;
  registrationNumber: string;
  defaultCurrency: CurrencyCode;
  /** Value of 1 USD in each currency for cross-currency overview reporting */
  exchangeRatesPerUsd: Record<CurrencyCode, number>;
  paymentOptions: PaymentOption[];
  paymentMethods: string[];
  invoicePrefix: string;
  receiptPrefix: string;
  defaultTerms: string;
  footerNote: string;
}

export interface SequenceCounters {
  invoice: number;
  receipt: number;
}

export interface AppDatabase {
  version: number;
  company: CompanyProfile;
  clients: Client[];
  invoices: Invoice[];
  receipts: Receipt[];
  catalog: CatalogItem[];
  sequences: SequenceCounters;
}

export type PdfPreviewTarget =
  | { type: 'invoice'; invoiceId: string }
  | { type: 'receipt'; receiptId: string }
  | { type: 'client-statement'; clientId: string }
  | { type: 'company-data' }
  | { type: 'ledger-report'; startDate?: string; endDate?: string; currencyFilter?: CurrencyCode | 'ALL' };

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}
