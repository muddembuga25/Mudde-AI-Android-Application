import type {
  CurrencyCode,
  Invoice,
  InvoiceStatus,
  LineItem,
  PaymentMethod,
  Receipt,
} from '../types/billing';

export interface LineItemTotals {
  gross: number;
  discountAmount: number;
  netBeforeTax: number;
  taxAmount: number;
  lineTotal: number;
}

export interface InvoiceTotals {
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
}

export interface ClientTransactionEntry {
  id: string;
  date: string;
  type: 'INVOICE' | 'RECEIPT';
  reference: string;
  description: string;
  currency: CurrencyCode;
  debit: number;
  credit: number;
  status: string;
}

export interface ClientLedgerSummary {
  totalsByCurrency: Record<
    CurrencyCode,
    { billed: number; paid: number; balanceDue: number }
  >;
  baseCurrencyBilled: number;
  baseCurrencyPaid: number;
  baseCurrencyBalanceDue: number;
  invoiceCount: number;
  receiptCount: number;
  transactions: ClientTransactionEntry[];
}

export function roundMoney(value: number, currency: CurrencyCode = 'USD'): number {
  if (!Number.isFinite(value)) return 0;
  if (currency === 'UGX') {
    return Math.round(value);
  }
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateLineItemTotals(
  item: LineItem,
  currency: CurrencyCode = 'USD'
): LineItemTotals {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const price = Math.max(0, Number(item.unitPrice) || 0);
  const discountPct = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
  const taxPct = Math.max(0, Number(item.taxPercent) || 0);

  const gross = roundMoney(qty * price, currency);
  const discountAmount = roundMoney(gross * (discountPct / 100), currency);
  const netBeforeTax = roundMoney(gross - discountAmount, currency);
  const taxAmount = roundMoney(netBeforeTax * (taxPct / 100), currency);
  const lineTotal = roundMoney(netBeforeTax + taxAmount, currency);

  return {
    gross,
    discountAmount,
    netBeforeTax,
    taxAmount,
    lineTotal,
  };
}

export function calculateInvoiceTotals(
  lineItems: LineItem[],
  amountPaid: number = 0,
  currency: CurrencyCode = 'USD'
): InvoiceTotals {
  let subtotal = 0;
  let totalDiscount = 0;
  let totalTax = 0;

  for (const item of lineItems) {
    const calc = calculateLineItemTotals(item, currency);
    subtotal += calc.gross;
    totalDiscount += calc.discountAmount;
    totalTax += calc.taxAmount;
  }

  subtotal = roundMoney(subtotal, currency);
  totalDiscount = roundMoney(totalDiscount, currency);
  totalTax = roundMoney(totalTax, currency);
  const grandTotal = roundMoney(subtotal - totalDiscount + totalTax, currency);
  const safePaid = roundMoney(Math.max(0, Number(amountPaid) || 0), currency);
  const balanceDue = roundMoney(Math.max(0, grandTotal - safePaid), currency);

  return {
    subtotal,
    totalDiscount,
    totalTax,
    grandTotal,
    amountPaid: safePaid,
    balanceDue,
  };
}

export function deriveInvoiceStatus(
  currentStatus: InvoiceStatus,
  grandTotal: number,
  amountPaid: number,
  dueDate: string,
  todayIso: string = new Date().toISOString().slice(0, 10)
): InvoiceStatus {
  const epsilon = 0.01;
  if (grandTotal > 0 && amountPaid >= grandTotal - epsilon) {
    return 'PAID';
  }
  if (amountPaid > epsilon) {
    return 'PARTIALLY_PAID';
  }
  if (currentStatus === 'DRAFT') {
    return 'DRAFT';
  }
  if (dueDate && dueDate < todayIso) {
    return 'OVERDUE';
  }
  return 'SENT';
}

export function reconcileAllInvoices(
  invoices: Invoice[],
  receipts: Receipt[],
  todayIso: string = new Date().toISOString().slice(0, 10),
  ratesPerUsd?: Record<CurrencyCode, number>
): Invoice[] {
  const invoiceMap = new Map(invoices.map((inv) => [inv.id, inv]));
  const paidByInvoiceId = new Map<string, number>();

  for (const r of receipts) {
    if (!r.invoiceId) continue;
    if (r.status === 'REFUNDED') continue;
    const targetInv = invoiceMap.get(r.invoiceId);
    const rawAmount = Math.max(0, Number(r.amount) || 0);
    const credited =
      targetInv && ratesPerUsd && r.currency !== targetInv.currency
        ? convertCurrency(rawAmount, r.currency, targetInv.currency, ratesPerUsd)
        : rawAmount;
    const prev = paidByInvoiceId.get(r.invoiceId) ?? 0;
    paidByInvoiceId.set(r.invoiceId, prev + credited);
  }

  return invoices.map((inv) => {
    const totals = calculateInvoiceTotals(inv.lineItems, 0, inv.currency);
    const linkedPaid = roundMoney(paidByInvoiceId.get(inv.id) ?? 0, inv.currency);
    const nextStatus = deriveInvoiceStatus(
      inv.status,
      totals.grandTotal,
      linkedPaid,
      inv.dueDate,
      todayIso
    );
    return {
      ...inv,
      amountPaid: linkedPaid,
      status: nextStatus,
    };
  });
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNegative = safe < 0;
  const abs = Math.abs(safe);

  if (currency === 'UGX') {
    const formatted = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(Math.round(abs));
    return `${isNegative ? '-' : ''}UGX ${formatted}`;
  }

  if (currency === 'ZAR') {
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(abs);
    return `${isNegative ? '-' : ''}ZAR ${formatted}`;
  }

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${isNegative ? '-' : ''}$${formatted}`;
}

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  ratesPerUsd: Record<CurrencyCode, number>
): number {
  if (from === to) return roundMoney(amount, to);
  const fromRate = ratesPerUsd[from] || 1;
  const toRate = ratesPerUsd[to] || 1;
  const inUsd = amount / fromRate;
  return roundMoney(inUsd * toRate, to);
}

export function formatReferenceNumber(
  prefix: string,
  year: number,
  sequence: number
): string {
  const padded = String(Math.max(1, Math.floor(sequence))).padStart(4, '0');
  return `${prefix}-${year}-${padded}`;
}

export function computeNextReferenceNumber(
  prefix: string,
  year: number,
  storedSequence: number,
  existingRefs: string[]
): string {
  const safePrefix = prefix.trim() || 'DOC';
  const escaped = safePrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}-${year}-(\\d+)$`, 'i');
  let maxExisting = 0;

  for (const ref of existingRefs) {
    const match = ref.trim().match(pattern);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxExisting) {
        maxExisting = parsed;
      }
    }
  }

  const nextSeq = Math.max(0, Math.floor(storedSequence) || 0, maxExisting) + 1;
  return formatReferenceNumber(safePrefix, year, nextSeq);
}

export function formatPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'MTN_MOMO':
      return 'Mobile Money (MTN)';
    case 'AIRTEL_MONEY':
      return 'Mobile Money (Airtel)';
    case 'BANK_TRANSFER':
      return 'Bank Transfer / EFT';
    case 'CASH':
      return 'Cash';
    case 'CARD_POS':
      return 'Card / POS';
    default:
      return method?.trim() || 'Other';
  }
}

export interface DashboardSummary {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  collectionRate: number;
  issuedInvoiceCount: number;
  draftInvoiceCount: number;
  standaloneReceiptCount: number;
  activeReceiptCount: number;
  overdueCount: number;
  openInvoicesCount: number;
}

export function computeDashboardSummary(
  invoices: Invoice[],
  receipts: Receipt[],
  displayCurrency: CurrencyCode,
  ratesPerUsd: Record<CurrencyCode, number>
): DashboardSummary {
  let totalBilled = 0;
  let totalOutstanding = 0;
  let issuedInvoiceCount = 0;
  let draftInvoiceCount = 0;
  let overdueCount = 0;
  let openInvoicesCount = 0;

  for (const inv of invoices) {
    if (inv.status === 'DRAFT') {
      draftInvoiceCount += 1;
      continue;
    }
    issuedInvoiceCount += 1;
    const t = calculateInvoiceTotals(inv.lineItems, inv.amountPaid, inv.currency);
    totalBilled += convertCurrency(t.grandTotal, inv.currency, displayCurrency, ratesPerUsd);
    totalOutstanding += convertCurrency(
      t.balanceDue,
      inv.currency,
      displayCurrency,
      ratesPerUsd
    );
    if (inv.status === 'OVERDUE') overdueCount += 1;
    if (inv.status !== 'PAID') openInvoicesCount += 1;
  }

  let totalCollected = 0;
  let standaloneReceiptCount = 0;
  let activeReceiptCount = 0;

  for (const rct of receipts) {
    if (rct.status === 'REFUNDED') continue;
    activeReceiptCount += 1;
    const val = convertCurrency(rct.amount, rct.currency, displayCurrency, ratesPerUsd);
    totalCollected += val;
    if (!rct.invoiceId) {
      // Standalone non-refunded receipts are settled direct sales (bill-at-payment)
      standaloneReceiptCount += 1;
      totalBilled += val;
    }
  }

  totalBilled = roundMoney(totalBilled, displayCurrency);
  totalCollected = roundMoney(totalCollected, displayCurrency);
  totalOutstanding = roundMoney(totalOutstanding, displayCurrency);

  const collectionRate =
    totalBilled > 0 ? Math.min(100, Math.round((totalCollected / totalBilled) * 100)) : 0;

  return {
    totalBilled,
    totalCollected,
    totalOutstanding,
    collectionRate,
    issuedInvoiceCount,
    draftInvoiceCount,
    standaloneReceiptCount,
    activeReceiptCount,
    overdueCount,
    openInvoicesCount,
  };
}

export function computeClientLedger(
  clientId: string,
  invoices: Invoice[],
  receipts: Receipt[],
  baseCurrency: CurrencyCode,
  ratesPerUsd: Record<CurrencyCode, number>
): ClientLedgerSummary {
  const totalsByCurrency: Record<
    CurrencyCode,
    { billed: number; paid: number; balanceDue: number }
  > = {
    UGX: { billed: 0, paid: 0, balanceDue: 0 },
    USD: { billed: 0, paid: 0, balanceDue: 0 },
    ZAR: { billed: 0, paid: 0, balanceDue: 0 },
  };

  const clientInvoices = invoices.filter((inv) => inv.clientId === clientId);
  const clientReceipts = receipts.filter((rct) => rct.clientId === clientId);

  const transactions: ClientTransactionEntry[] = [];

  for (const inv of clientInvoices) {
    if (inv.status === 'DRAFT') continue;
    const invTotals = calculateInvoiceTotals(inv.lineItems, inv.amountPaid, inv.currency);
    totalsByCurrency[inv.currency].billed = roundMoney(
      totalsByCurrency[inv.currency].billed + invTotals.grandTotal,
      inv.currency
    );

    transactions.push({
      id: inv.id,
      date: inv.issueDate,
      type: 'INVOICE',
      reference: inv.invoiceNumber,
      description:
        inv.lineItems[0]?.description
          ? `${inv.lineItems[0].description}${
              inv.lineItems.length > 1 ? ` (+${inv.lineItems.length - 1} items)` : ''
            }`
          : 'Invoice issued',
      currency: inv.currency,
      debit: invTotals.grandTotal,
      credit: 0,
      status: inv.status,
    });
  }

  for (const rct of clientReceipts) {
    const effectiveCredit = rct.status === 'REFUNDED' ? 0 : rct.amount;
    totalsByCurrency[rct.currency].paid = roundMoney(
      totalsByCurrency[rct.currency].paid + effectiveCredit,
      rct.currency
    );

    // Standalone non-refunded receipts represent settled direct charges and must NOT
    // falsely reduce unrelated unpaid invoice balances.
    if (!rct.invoiceId && effectiveCredit > 0) {
      totalsByCurrency[rct.currency].billed = roundMoney(
        totalsByCurrency[rct.currency].billed + effectiveCredit,
        rct.currency
      );
    }

    const itemSummary = formatReceiptItemsSummary(rct, 1);
    const channelText = `${formatPaymentMethodLabel(rct.paymentMethod)}${
      rct.referenceId ? ` · Ref ${rct.referenceId}` : ''
    }`;
    const descParts = [
      itemSummary || '',
      channelText,
      !rct.invoiceId ? '(Direct Sale)' : '',
    ].filter(Boolean);

    transactions.push({
      id: rct.id,
      date: rct.paymentDate,
      type: 'RECEIPT',
      reference: rct.receiptNumber,
      description: descParts.join(' · '),
      currency: rct.currency,
      debit: 0,
      credit: effectiveCredit,
      status: rct.status,
    });
  }

  let baseCurrencyBilled = 0;
  let baseCurrencyPaid = 0;

  (['UGX', 'USD', 'ZAR'] as CurrencyCode[]).forEach((curr) => {
    const bucket = totalsByCurrency[curr];
    bucket.balanceDue = roundMoney(Math.max(0, bucket.billed - bucket.paid), curr);
    baseCurrencyBilled += convertCurrency(bucket.billed, curr, baseCurrency, ratesPerUsd);
    baseCurrencyPaid += convertCurrency(bucket.paid, curr, baseCurrency, ratesPerUsd);
  });

  baseCurrencyBilled = roundMoney(baseCurrencyBilled, baseCurrency);
  baseCurrencyPaid = roundMoney(baseCurrencyPaid, baseCurrency);
  const baseCurrencyBalanceDue = roundMoney(
    Math.max(0, baseCurrencyBilled - baseCurrencyPaid),
    baseCurrency
  );

  transactions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return {
    totalsByCurrency,
    baseCurrencyBilled,
    baseCurrencyPaid,
    baseCurrencyBalanceDue,
    invoiceCount: clientInvoices.length,
    receiptCount: clientReceipts.length,
    transactions,
  };
}

export function formatCatalogCategoryLabel(category: string): string {
  switch (category) {
    case 'MAC_COMPUTERS':
      return 'Mac Computers';
    case 'AI_LAPTOPS':
      return 'AI-Ready Laptops';
    case 'WORKSTATIONS':
      return 'Workstations';
    case 'ACCESSORIES':
      return 'Accessories & Upgrades';
    case 'SERVICES':
    case 'CONSULTING':
    case 'MAINTENANCE':
      return 'Setup & Support';
    case 'AI_SYSTEMS':
      return 'AI Systems';
    case 'HARDWARE':
      return 'Hardware';
    default:
      return category;
  }
}

export function formatLineItemDetails(
  item: Pick<LineItem, 'specs' | 'serialNumber' | 'warranty'>
): string {
  const parts: string[] = [];
  if (item.specs?.trim()) parts.push(item.specs.trim());
  if (item.serialNumber?.trim()) parts.push(`S/N: ${item.serialNumber.trim()}`);
  if (item.warranty?.trim()) parts.push(`Warranty: ${item.warranty.trim()}`);
  return parts.join(' · ');
}

export function formatReceiptItemsSummary(
  receipt: Pick<Receipt, 'lineItems'>,
  maxVisible: number = 2
): string {
  const items = (receipt.lineItems ?? []).filter((li) => li.description.trim().length > 0);
  if (items.length === 0) return '';
  const shown = items.slice(0, Math.max(1, maxVisible)).map((li) => {
    const qtyLabel = li.quantity !== 1 ? ` ×${li.quantity}` : '';
    const sn = li.serialNumber?.trim() ? ` [S/N: ${li.serialNumber.trim()}]` : '';
    return `${li.description.trim()}${qtyLabel}${sn}`;
  });
  const extra = items.length - shown.length;
  return extra > 0 ? `${shown.join(', ')} (+${extra} more)` : shown.join(', ');
}

