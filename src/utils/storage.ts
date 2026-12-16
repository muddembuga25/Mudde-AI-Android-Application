import { createInitialDatabase, DEFAULT_COMPANY_PROFILE } from '../data/seedData';
import type { AppDatabase, CompanyProfile, PaymentOption } from '../types/billing';
import { reconcileAllInvoices } from './billingMath';

export const STORAGE_KEY = 'mudde_ai_ops_portal_v1';

const FAKE_DEFAULT_VALUES = new Set([
  'stanbic bank uganda ltd',
  'mudde ai systems ltd',
  '9030019482714',
  'kampala road corporate branch',
  'sbicugkx',
  '482910 (mudde ai merchant)',
  '119402 (mudde ai operations)',
]);

const FAKE_TIN_VALUES = new Set(['1019482751']);
const FAKE_REG_VALUES = new Set(['ursb-8002000394812']);

const DEMO_CLIENT_IDS = new Set(['cli-1', 'cli-2', 'cli-3', 'cli-4', 'cli-5']);
const DEMO_INVOICE_IDS = new Set(['inv-42', 'inv-43', 'inv-44', 'inv-45', 'inv-46']);
const DEMO_RECEIPT_IDS = new Set(['rct-89', 'rct-90', 'rct-91', 'rct-92', 'rct-93']);
const DEMO_CATALOG_IDS = new Set(['cat-1', 'cat-2', 'cat-3', 'cat-4', 'cat-5', 'cat-6']);

function isFakeDefault(val?: string): boolean {
  if (!val || !val.trim()) return true;
  return FAKE_DEFAULT_VALUES.has(val.trim().toLowerCase());
}

function cleanIdentifier(val: unknown, fakeSet: Set<string>, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed || fakeSet.has(trimmed.toLowerCase())) return '';
  return trimmed;
}

const LEGACY_DEFAULT_TAGLINES = new Set([
  'applied artificial intelligence, automation & edge hardware systems',
  'ai systems, automation & enterprise tech',
]);

function normalizeTagline(val: unknown): string {
  if (typeof val !== 'string' || !val.trim()) return DEFAULT_COMPANY_PROFILE.tagline;
  if (LEGACY_DEFAULT_TAGLINES.has(val.trim().toLowerCase())) {
    return DEFAULT_COMPANY_PROFILE.tagline;
  }
  return val;
}

function normalizeCompanyProfile(rawCompany: unknown): CompanyProfile {
  const legacy = (rawCompany && typeof rawCompany === 'object' ? rawCompany : {}) as Record<
    string,
    unknown
  >;

  let paymentOptions: PaymentOption[] = [];
  if (Array.isArray(legacy.paymentOptions)) {
    paymentOptions = legacy.paymentOptions
      .filter((item): item is PaymentOption => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : `pay-opt-${idx}`,
        label: typeof item.label === 'string' ? item.label : '',
        details: typeof item.details === 'string' ? item.details : '',
        enabled: item.enabled !== false,
      }))
      .filter((item) => item.label.trim() || item.details.trim());
  } else {
    const bankName = typeof legacy.bankName === 'string' ? legacy.bankName : '';
    const bankAccountName =
      typeof legacy.bankAccountName === 'string' ? legacy.bankAccountName : '';
    const bankAccountNumber =
      typeof legacy.bankAccountNumber === 'string' ? legacy.bankAccountNumber : '';
    const bankBranch = typeof legacy.bankBranch === 'string' ? legacy.bankBranch : '';
    const swiftCode = typeof legacy.swiftCode === 'string' ? legacy.swiftCode : '';
    const mtnMomoCode = typeof legacy.mtnMomoCode === 'string' ? legacy.mtnMomoCode : '';
    const airtelMoneyCode =
      typeof legacy.airtelMoneyCode === 'string' ? legacy.airtelMoneyCode : '';

    if (
      !isFakeDefault(bankName) ||
      !isFakeDefault(bankAccountNumber) ||
      !isFakeDefault(bankAccountName)
    ) {
      const parts = [
        bankName,
        bankBranch ? `(${bankBranch})` : '',
        bankAccountName,
        bankAccountNumber ? `Acct: ${bankAccountNumber}` : '',
        swiftCode && !isFakeDefault(swiftCode) ? `SWIFT: ${swiftCode}` : '',
      ].filter(Boolean);
      if (parts.length > 0) {
        paymentOptions.push({
          id: 'pay-migrated-bank',
          label: 'Bank Transfer',
          details: parts.join(' · '),
          enabled: true,
        });
      }
    }
    if (!isFakeDefault(mtnMomoCode)) {
      paymentOptions.push({
        id: 'pay-migrated-mtn',
        label: 'MTN MoMo',
        details: mtnMomoCode,
        enabled: true,
      });
    }
    if (!isFakeDefault(airtelMoneyCode)) {
      paymentOptions.push({
        id: 'pay-migrated-airtel',
        label: 'Airtel Money',
        details: airtelMoneyCode,
        enabled: true,
      });
    }
  }

  const paymentMethods =
    Array.isArray(legacy.paymentMethods) && legacy.paymentMethods.length > 0
      ? legacy.paymentMethods.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
      : [...DEFAULT_COMPANY_PROFILE.paymentMethods];

  const rawRates =
    legacy.exchangeRatesPerUsd && typeof legacy.exchangeRatesPerUsd === 'object'
      ? (legacy.exchangeRatesPerUsd as Record<string, number>)
      : {};

  return {
    businessName:
      typeof legacy.businessName === 'string' && legacy.businessName.trim()
        ? legacy.businessName
        : DEFAULT_COMPANY_PROFILE.businessName,
    tagline: normalizeTagline(legacy.tagline),
    website:
      typeof legacy.website === 'string'
        ? legacy.website
        : DEFAULT_COMPANY_PROFILE.website,
    phone:
      typeof legacy.phone === 'string' ? legacy.phone : DEFAULT_COMPANY_PROFILE.phone,
    email:
      typeof legacy.email === 'string' ? legacy.email : DEFAULT_COMPANY_PROFILE.email,
    location:
      typeof legacy.location === 'string'
        ? legacy.location
        : DEFAULT_COMPANY_PROFILE.location,
    tinNumber: cleanIdentifier(legacy.tinNumber, FAKE_TIN_VALUES, DEFAULT_COMPANY_PROFILE.tinNumber),
    registrationNumber: cleanIdentifier(
      legacy.registrationNumber,
      FAKE_REG_VALUES,
      DEFAULT_COMPANY_PROFILE.registrationNumber
    ),
    defaultCurrency:
      legacy.defaultCurrency === 'USD' ||
      legacy.defaultCurrency === 'ZAR' ||
      legacy.defaultCurrency === 'UGX'
        ? legacy.defaultCurrency
        : DEFAULT_COMPANY_PROFILE.defaultCurrency,
    exchangeRatesPerUsd: {
      USD: Number(rawRates.USD) || DEFAULT_COMPANY_PROFILE.exchangeRatesPerUsd.USD,
      UGX: Number(rawRates.UGX) || DEFAULT_COMPANY_PROFILE.exchangeRatesPerUsd.UGX,
      ZAR: Number(rawRates.ZAR) || DEFAULT_COMPANY_PROFILE.exchangeRatesPerUsd.ZAR,
    },
    paymentOptions,
    paymentMethods,
    invoicePrefix:
      typeof legacy.invoicePrefix === 'string' && legacy.invoicePrefix.trim()
        ? legacy.invoicePrefix
        : DEFAULT_COMPANY_PROFILE.invoicePrefix,
    receiptPrefix:
      typeof legacy.receiptPrefix === 'string' && legacy.receiptPrefix.trim()
        ? legacy.receiptPrefix
        : DEFAULT_COMPANY_PROFILE.receiptPrefix,
    defaultTerms:
      typeof legacy.defaultTerms === 'string'
        ? legacy.defaultTerms
        : DEFAULT_COMPANY_PROFILE.defaultTerms,
    footerNote:
      typeof legacy.footerNote === 'string'
        ? legacy.footerNote
        : DEFAULT_COMPANY_PROFILE.footerNote,
  };
}

export function loadDatabase(): AppDatabase {
  if (typeof window === 'undefined') {
    return createInitialDatabase();
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDatabase();
      saveDatabase(initial);
      return initial;
    }

    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.clients)) {
      const initial = createInitialDatabase();
      saveDatabase(initial);
      return initial;
    }

    const isLegacyVersion = (parsed.version ?? 1) < 3;
    let clients = Array.isArray(parsed.clients) ? parsed.clients : [];
    let invoices = Array.isArray(parsed.invoices) ? parsed.invoices : [];
    let receipts = Array.isArray(parsed.receipts) ? parsed.receipts : [];
    let catalog = Array.isArray(parsed.catalog) ? parsed.catalog : [];
    let invoiceSeq = parsed.sequences?.invoice ?? invoices.length;
    let receiptSeq = parsed.sequences?.receipt ?? receipts.length;

    if (isLegacyVersion) {
      clients = clients.filter((c) => !DEMO_CLIENT_IDS.has(c.id));
      invoices = invoices.filter((i) => !DEMO_INVOICE_IDS.has(i.id));
      receipts = receipts.filter((r) => !DEMO_RECEIPT_IDS.has(r.id));
      catalog = catalog.filter((cat) => !DEMO_CATALOG_IDS.has(cat.id));
      if (invoices.length === 0 && invoiceSeq === 46) {
        invoiceSeq = 0;
      }
      if (receipts.length === 0 && receiptSeq === 93) {
        receiptSeq = 0;
      }
    }

    const normalizedCompany = normalizeCompanyProfile(parsed.company);
    const merged: AppDatabase = {
      version: 3,
      company: normalizedCompany,
      clients,
      invoices: reconcileAllInvoices(
        invoices,
        receipts,
        undefined,
        normalizedCompany.exchangeRatesPerUsd
      ),
      receipts,
      catalog,
      sequences: {
        invoice: invoiceSeq,
        receipt: receiptSeq,
      },
    };

    if (isLegacyVersion) {
      saveDatabase(merged);
    }
    return merged;
  } catch {
    const initial = createInitialDatabase();
    saveDatabase(initial);
    return initial;
  }
}

export function saveDatabase(db: AppDatabase): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.error('Failed to persist Mudde AI database to localStorage:', err);
  }
}

export function parseAndValidateBackupJson(jsonText: string): {
  ok: true;
  data: AppDatabase;
} | {
  ok: false;
  error: string;
} {
  try {
    const parsed = JSON.parse(jsonText) as Partial<AppDatabase>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.company ||
      !Array.isArray(parsed.clients) ||
      !Array.isArray(parsed.invoices) ||
      !Array.isArray(parsed.receipts)
    ) {
      return {
        ok: false,
        error: 'Invalid backup file structure: missing company, clients, invoices, or receipts.',
      };
    }

    const normalizedCompany = normalizeCompanyProfile(parsed.company);
    const restored: AppDatabase = {
      version: 3,
      company: normalizedCompany,
      clients: parsed.clients,
      invoices: reconcileAllInvoices(
        parsed.invoices,
        parsed.receipts,
        undefined,
        normalizedCompany.exchangeRatesPerUsd
      ),
      receipts: parsed.receipts,
      catalog: Array.isArray(parsed.catalog) ? parsed.catalog : [],
      sequences: {
        invoice: parsed.sequences?.invoice ?? parsed.invoices.length,
        receipt: parsed.sequences?.receipt ?? parsed.receipts.length,
      },
    };

    return { ok: true, data: restored };
  } catch {
    return {
      ok: false,
      error: 'Could not parse JSON file. Ensure you selected a valid Mudde AI backup export.',
    };
  }
}
