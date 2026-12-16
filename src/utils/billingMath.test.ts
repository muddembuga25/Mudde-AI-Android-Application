import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInvoiceTotals,
  calculateLineItemTotals,
  computeClientLedger,
  computeDashboardSummary,
  convertCurrency,
  deriveInvoiceStatus,
  formatCurrency,
  formatReferenceNumber,
  reconcileAllInvoices,
} from './billingMath';
import type { Invoice, LineItem, Receipt } from '../types/billing';

test('calculateLineItemTotals applies discount before tax and rounds cleanly', () => {
  const item: LineItem = {
    id: 'li-1',
    description: 'AI RAG Deployment',
    specs: 'Enterprise Cluster',
    quantity: 2,
    unitPrice: 1000,
    discountPercent: 10,
    taxPercent: 18,
  };

  const res = calculateLineItemTotals(item, 'USD');
  assert.equal(res.gross, 2000);
  assert.equal(res.discountAmount, 200);
  assert.equal(res.netBeforeTax, 1800);
  assert.equal(res.taxAmount, 324);
  assert.equal(res.lineTotal, 2124);
});

test('calculateInvoiceTotals computes subtotal, tax, and remaining balance', () => {
  const items: LineItem[] = [
    {
      id: '1',
      description: 'Edge Gateway Hardware',
      specs: 'SN-8821',
      quantity: 1,
      unitPrice: 4000000,
      discountPercent: 0,
      taxPercent: 18,
    },
    {
      id: '2',
      description: 'Setup & Integration',
      specs: 'On-site Kampala',
      quantity: 1,
      unitPrice: 850000,
      discountPercent: 0,
      taxPercent: 0,
    },
  ];

  const totals = calculateInvoiceTotals(items, 2000000, 'UGX');
  assert.equal(totals.subtotal, 4850000);
  assert.equal(totals.totalTax, 720000);
  assert.equal(totals.grandTotal, 5570000);
  assert.equal(totals.amountPaid, 2000000);
  assert.equal(totals.balanceDue, 3570000);
});

test('deriveInvoiceStatus handles draft, partial, paid, and overdue transitions', () => {
  assert.equal(deriveInvoiceStatus('DRAFT', 1000, 0, '2026-01-01', '2026-11-19'), 'DRAFT');
  assert.equal(deriveInvoiceStatus('SENT', 1000, 0, '2026-10-01', '2026-11-19'), 'OVERDUE');
  assert.equal(deriveInvoiceStatus('SENT', 1000, 0, '2026-12-01', '2026-11-19'), 'SENT');
  assert.equal(deriveInvoiceStatus('SENT', 1000, 450, '2026-10-01', '2026-11-19'), 'PARTIALLY_PAID');
  assert.equal(deriveInvoiceStatus('PARTIALLY_PAID', 1000, 1000, '2026-10-01', '2026-11-19'), 'PAID');
});

test('reconcileAllInvoices updates paid amount and excludes refunded receipts', () => {
  const invoices: Invoice[] = [
    {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-0001',
      clientId: 'c-1',
      currency: 'USD',
      issueDate: '2026-11-01',
      dueDate: '2026-11-30',
      status: 'SENT',
      amountPaid: 0,
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
      lineItems: [
        {
          id: 'li-1',
          description: 'Consulting',
          specs: '',
          quantity: 1,
          unitPrice: 1500,
          discountPercent: 0,
          taxPercent: 0,
        },
      ],
    },
  ];

  const receipts: Receipt[] = [
    {
      id: 'rct-1',
      receiptNumber: 'RCT-2026-0001',
      clientId: 'c-1',
      invoiceId: 'inv-1',
      currency: 'USD',
      paymentDate: '2026-11-05',
      amount: 500,
      paymentMethod: 'BANK_TRANSFER',
      referenceId: 'EFT-9901',
      status: 'DEPOSIT',
      createdAt: '2026-11-05T10:00:00Z',
    },
    {
      id: 'rct-2',
      receiptNumber: 'RCT-2026-0002',
      clientId: 'c-1',
      invoiceId: 'inv-1',
      currency: 'USD',
      paymentDate: '2026-11-06',
      amount: 1000,
      paymentMethod: 'CARD_POS',
      referenceId: 'POS-1122',
      status: 'REFUNDED',
      createdAt: '2026-11-06T10:00:00Z',
    },
  ];

  const reconciled = reconcileAllInvoices(invoices, receipts, '2026-11-19');
  assert.equal(reconciled[0].amountPaid, 500);
  assert.equal(reconciled[0].status, 'PARTIALLY_PAID');
});

test('formatCurrency & formatReferenceNumber & convertCurrency behave deterministically', () => {
  assert.equal(formatCurrency(4850000, 'UGX'), 'UGX 4,850,000');
  assert.equal(formatCurrency(1299, 'USD'), '$1,299.00');
  assert.equal(formatCurrency(18450.5, 'ZAR'), 'ZAR 18,450.50');
  assert.equal(formatReferenceNumber('INV', 2026, 42), 'INV-2026-0042');
  assert.equal(
    convertCurrency(3700000, 'UGX', 'USD', { USD: 1, UGX: 3700, ZAR: 18 }),
    1000
  );
});

test('computeClientLedger summarizes billed, paid, and balance across invoices and receipts', () => {
  const invoices: Invoice[] = [
    {
      id: 'inv-a',
      invoiceNumber: 'INV-2026-0010',
      clientId: 'client-1',
      currency: 'UGX',
      issueDate: '2026-11-01',
      dueDate: '2026-11-15',
      status: 'PARTIALLY_PAID',
      amountPaid: 1000000,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
      lineItems: [
        {
          id: 'l1',
          description: 'AI Assistant',
          specs: '',
          quantity: 1,
          unitPrice: 2500000,
          discountPercent: 0,
          taxPercent: 0,
        },
      ],
    },
    {
      id: 'inv-draft',
      invoiceNumber: 'INV-2026-0011',
      clientId: 'client-1',
      currency: 'UGX',
      issueDate: '2026-11-10',
      dueDate: '2026-11-25',
      status: 'DRAFT',
      amountPaid: 0,
      createdAt: '2026-11-10T00:00:00Z',
      updatedAt: '2026-11-10T00:00:00Z',
      lineItems: [
        {
          id: 'l2',
          description: 'Draft Item',
          specs: '',
          quantity: 1,
          unitPrice: 999999,
          discountPercent: 0,
          taxPercent: 0,
        },
      ],
    },
  ];
  const receipts: Receipt[] = [
    {
      id: 'r1',
      receiptNumber: 'RCT-2026-0010',
      clientId: 'client-1',
      invoiceId: 'inv-a',
      currency: 'UGX',
      paymentDate: '2026-11-03',
      amount: 1000000,
      paymentMethod: 'MTN_MOMO',
      referenceId: 'MOMO-88412',
      status: 'DEPOSIT',
      createdAt: '2026-11-03T00:00:00Z',
    },
  ];

  const ledger = computeClientLedger('client-1', invoices, receipts, 'UGX', {
    USD: 1,
    UGX: 3700,
    ZAR: 18,
  });

  assert.equal(ledger.totalsByCurrency.UGX.billed, 2500000);
  assert.equal(ledger.totalsByCurrency.UGX.paid, 1000000);
  assert.equal(ledger.totalsByCurrency.UGX.balanceDue, 1500000);
  assert.equal(ledger.transactions.length, 2);
});

test('standalone receipts do not falsely reduce unrelated unpaid invoice balances', () => {
  const invoices: Invoice[] = [
    {
      id: 'inv-unpaid',
      invoiceNumber: 'INV-2026-0044',
      clientId: 'cli-3',
      currency: 'UGX',
      issueDate: '2026-10-15',
      dueDate: '2026-10-30',
      status: 'OVERDUE',
      amountPaid: 0,
      createdAt: '2026-10-15T00:00:00Z',
      updatedAt: '2026-10-15T00:00:00Z',
      lineItems: [
        {
          id: 'l1',
          description: 'Diagnostic Workstation',
          specs: '',
          quantity: 1,
          unitPrice: 4147700,
          discountPercent: 0,
          taxPercent: 0,
        },
      ],
    },
  ];
  const receipts: Receipt[] = [
    {
      id: 'rct-standalone',
      receiptNumber: 'RCT-2026-0092',
      clientId: 'cli-3',
      currency: 'UGX',
      paymentDate: '2026-11-05',
      amount: 950000,
      paymentMethod: 'MTN_MOMO',
      referenceId: 'MOMO-92',
      status: 'PAID',
      createdAt: '2026-11-05T00:00:00Z',
    },
    {
      id: 'rct-refunded',
      receiptNumber: 'RCT-2026-0099',
      clientId: 'cli-3',
      currency: 'UGX',
      paymentDate: '2026-11-06',
      amount: 500000,
      paymentMethod: 'CASH',
      referenceId: 'CASH-99',
      status: 'REFUNDED',
      createdAt: '2026-11-06T00:00:00Z',
    },
  ];

  const rates = { USD: 1, UGX: 3700, ZAR: 18 };
  const ledger = computeClientLedger('cli-3', invoices, receipts, 'UGX', rates);
  assert.equal(ledger.baseCurrencyBilled, 5097700);
  assert.equal(ledger.baseCurrencyPaid, 950000);
  assert.equal(ledger.baseCurrencyBalanceDue, 4147700);

  const summary = computeDashboardSummary(invoices, receipts, 'UGX', rates);
  assert.equal(summary.totalBilled, 5097700);
  assert.equal(summary.totalCollected, 950000);
  assert.equal(summary.totalOutstanding, 4147700);
  assert.equal(summary.standaloneReceiptCount, 1);
  assert.equal(summary.overdueCount, 1);
});

test('formatPaymentMethodLabel formats legacy codes and custom payment method strings', async () => {
  const { formatPaymentMethodLabel } = await import('./billingMath');
  assert.equal(formatPaymentMethodLabel('MTN_MOMO'), 'Mobile Money (MTN)');
  assert.equal(formatPaymentMethodLabel('BANK_TRANSFER'), 'Bank Transfer / EFT');
  assert.equal(formatPaymentMethodLabel('PayPal Business'), 'PayPal Business');
});

test('formatCatalogCategoryLabel and formatLineItemDetails format Mac & AI laptop metadata', async () => {
  const { formatCatalogCategoryLabel, formatLineItemDetails } = await import('./billingMath');
  assert.equal(formatCatalogCategoryLabel('MAC_COMPUTERS'), 'Mac Computers');
  assert.equal(formatCatalogCategoryLabel('AI_LAPTOPS'), 'AI-Ready Laptops');
  assert.equal(formatCatalogCategoryLabel('CONSULTING'), 'Setup & Support');

  assert.equal(
    formatLineItemDetails({
      specs: 'M4 Pro · 24GB RAM · 1TB SSD',
      serialNumber: 'C02YM123',
      warranty: '12 Months',
    }),
    'M4 Pro · 24GB RAM · 1TB SSD · S/N: C02YM123 · Warranty: 12 Months'
  );
  assert.equal(
    formatLineItemDetails({ specs: 'RTX 4070 8GB', serialNumber: '', warranty: undefined }),
    'RTX 4070 8GB'
  );
});

test('computeNextReferenceNumber prevents collisions with existing higher numbers and respects year', async () => {
  const { computeNextReferenceNumber } = await import('./billingMath');
  assert.equal(
    computeNextReferenceNumber('INV', 2026, 2, ['INV-2026-0001', 'INV-2026-0005', 'INV-2025-0099']),
    'INV-2026-0006'
  );
  assert.equal(
    computeNextReferenceNumber('RCT', 2026, 10, ['RCT-2026-0003']),
    'RCT-2026-0011'
  );
});

test('reconcileAllInvoices converts cross-currency receipts when exchange rates are provided', () => {
  const invoices: Invoice[] = [
    {
      id: 'inv-fx',
      invoiceNumber: 'INV-2026-0020',
      clientId: 'c-1',
      currency: 'USD',
      issueDate: '2026-11-01',
      dueDate: '2026-11-30',
      status: 'SENT',
      amountPaid: 0,
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-11-01T10:00:00Z',
      lineItems: [
        {
          id: 'li-1',
          description: 'MacBook Pro 14 M4 Pro',
          specs: '',
          quantity: 1,
          unitPrice: 2000,
          discountPercent: 0,
          taxPercent: 0,
        },
      ],
    },
  ];
  const receipts: Receipt[] = [
    {
      id: 'rct-ugx',
      receiptNumber: 'RCT-2026-0020',
      clientId: 'c-1',
      invoiceId: 'inv-fx',
      currency: 'UGX',
      paymentDate: '2026-11-05',
      amount: 3700000,
      paymentMethod: 'MTN_MOMO',
      referenceId: 'MM-1',
      status: 'DEPOSIT',
      createdAt: '2026-11-05T10:00:00Z',
    },
  ];

  const reconciled = reconcileAllInvoices(invoices, receipts, '2026-11-19', {
    USD: 1,
    UGX: 3700,
    ZAR: 18,
  });
  assert.equal(reconciled[0].amountPaid, 1000);
  assert.equal(reconciled[0].status, 'PARTIALLY_PAID');
});

test('formatReceiptItemsSummary and computeClientLedger include product details on standalone receipts', async () => {
  const { formatReceiptItemsSummary } = await import('./billingMath');
  const receiptWithItems: Receipt = {
    id: 'rct-pos-1',
    receiptNumber: 'RCT-2026-0101',
    clientId: 'cli-pos',
    currency: 'USD',
    paymentDate: '2026-12-01',
    amount: 2596,
    paymentMethod: 'CARD_POS',
    referenceId: 'POS-9910',
    status: 'PAID',
    createdAt: '2026-12-01T10:00:00Z',
    lineItems: [
      {
        id: 'li-r1',
        description: 'MacBook Pro 14" M4 Pro',
        specs: '24GB RAM · 1TB SSD',
        serialNumber: 'C02M4PRO99',
        warranty: '12 Months',
        quantity: 1,
        unitPrice: 2200,
        discountPercent: 0,
        taxPercent: 18,
      },
      {
        id: 'li-r2',
        description: 'USB-C NVMe Dock',
        specs: 'Thunderbolt 4',
        quantity: 2,
        unitPrice: 120,
        discountPercent: 0,
        taxPercent: 18,
      },
    ],
  };

  assert.equal(
    formatReceiptItemsSummary(receiptWithItems, 2),
    'MacBook Pro 14" M4 Pro [S/N: C02M4PRO99], USB-C NVMe Dock ×2'
  );
  assert.equal(
    formatReceiptItemsSummary(receiptWithItems, 1),
    'MacBook Pro 14" M4 Pro [S/N: C02M4PRO99] (+1 more)'
  );
  assert.equal(formatReceiptItemsSummary({ lineItems: undefined }), '');

  const ledger = computeClientLedger('cli-pos', [], [receiptWithItems], 'USD', {
    USD: 1,
    UGX: 3700,
    ZAR: 18,
  });
  assert.equal(ledger.baseCurrencyBilled, 2596);
  assert.equal(ledger.baseCurrencyPaid, 2596);
  assert.equal(ledger.baseCurrencyBalanceDue, 0);
  assert.match(ledger.transactions[0].description, /MacBook Pro 14" M4 Pro/);
  assert.match(ledger.transactions[0].description, /\(Direct Sale\)/);
});
