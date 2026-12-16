import type { AppDatabase, CompanyProfile } from '../types/billing';

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  businessName: 'Mudde AI',
  tagline: 'Mac Computers, AI-Ready Laptops & Smart Computing',
  website: 'muddeai.com',
  phone: '+256 787 219 891',
  email: 'info@muddeai.com',
  location: 'Majestic Plaza, William Street, Central Kampala, Uganda',
  tinNumber: '',
  registrationNumber: '',
  defaultCurrency: 'UGX',
  exchangeRatesPerUsd: {
    USD: 1,
    UGX: 3700,
    ZAR: 18.2,
  },
  paymentOptions: [],
  paymentMethods: [
    'Bank Transfer / EFT',
    'Mobile Money (MTN)',
    'Mobile Money (Airtel)',
    'Cash',
    'Card / POS',
  ],
  invoicePrefix: 'INV',
  receiptPrefix: 'RCT',
  defaultTerms:
    'Payment due upon delivery or within 14 days of invoice issue. Hardware warranty applies per stated serial number and period.',
  footerNote:
    'Mudde AI · Majestic Plaza, William Street, Central Kampala, Uganda · muddeai.com · info@muddeai.com · +256 787 219 891',
};

export function createInitialDatabase(): AppDatabase {
  return {
    version: 3,
    company: {
      ...DEFAULT_COMPANY_PROFILE,
      paymentOptions: [],
      paymentMethods: [...DEFAULT_COMPANY_PROFILE.paymentMethods],
    },
    sequences: {
      invoice: 0,
      receipt: 0,
    },
    catalog: [],
    clients: [],
    invoices: [],
    receipts: [],
  };
}
