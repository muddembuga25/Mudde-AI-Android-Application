import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppDatabase } from '../types/billing';
import {
  buildPdfShareSummary,
  buildWhatsAppShareUrl,
  uint8ArrayToBase64,
} from './pdfActions';

const sampleDb: AppDatabase = {
  version: 3,
  company: {
    businessName: 'Mudde AI',
    tagline: 'Mac Computers, AI-Ready Laptops & Smart Computing',
    website: 'muddeai.com',
    phone: '+256 787 219 891',
    email: 'info@muddeai.com',
    location: 'Kampala, Uganda',
    tinNumber: '',
    registrationNumber: '',
    defaultCurrency: 'UGX',
    invoicePrefix: 'INV',
    receiptPrefix: 'RCT',
    defaultTerms: 'Due on delivery',
    footerNote: 'Mudde AI',
    paymentOptions: [],
    paymentMethods: ['Bank Transfer / EFT'],
    exchangeRatesPerUsd: { USD: 1, UGX: 3700, ZAR: 18.2 },
  },
  clients: [
    {
      id: 'cli-1',
      name: 'Kampala Innovation Hub',
      contactPerson: 'Sarah N.',
      email: 'ops@hub.ug',
      phone: '+256700111222',
      billingAddress: 'Plot 12 Kampala Road',
      preferredCurrency: 'UGX',
      createdAt: '2026-12-01T00:00:00Z',
    },
  ],
  catalog: [],
  invoices: [
    {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-0001',
      clientId: 'cli-1',
      currency: 'USD',
      issueDate: '2026-12-10',
      dueDate: '2026-12-24',
      status: 'SENT',
      lineItems: [
        {
          id: 'li-1',
          description: 'MacBook Pro 14" M4',
          specs: 'M4 Pro · 24GB · 512GB',
          quantity: 1,
          unitPrice: 2000,
          discountPercent: 0,
          taxPercent: 0,
        },
      ],
      amountPaid: 500,
      notes: '',
      terms: '',
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    },
  ],
  receipts: [
    {
      id: 'rct-1',
      receiptNumber: 'RCT-2026-0001',
      clientId: 'cli-1',
      invoiceId: 'inv-1',
      currency: 'USD',
      paymentDate: '2026-12-11',
      amount: 500,
      paymentMethod: 'Mobile Money (MTN)',
      referenceId: 'MTN-9911',
      status: 'DEPOSIT',
      notes: '',
      createdAt: '2026-12-11T00:00:00Z',
    },
  ],
  sequences: { invoice: 1, receipt: 1 },
};

test('uint8ArrayToBase64 encodes binary PDF chunks deterministically', () => {
  const bytes = new TextEncoder().encode('%PDF-1.4 Mudde AI');
  assert.equal(
    Buffer.from(uint8ArrayToBase64(bytes), 'base64').toString('utf8'),
    '%PDF-1.4 Mudde AI'
  );
});

test('buildPdfShareSummary and buildWhatsAppShareUrl format invoice and receipt context', () => {
  const invSummary = buildPdfShareSummary(
    { type: 'invoice', invoiceId: 'inv-1' },
    sampleDb,
    'MuddeAI-Invoice-INV-2026-0001.pdf'
  );
  assert.match(invSummary, /INV-2026-0001/);
  assert.match(invSummary, /Kampala Innovation Hub/);
  assert.match(invSummary, /Balance Due/);

  const rctSummary = buildPdfShareSummary(
    { type: 'receipt', receiptId: 'rct-1' },
    sampleDb,
    'MuddeAI-Receipt-RCT-2026-0001.pdf'
  );
  assert.match(rctSummary, /RCT-2026-0001/);
  assert.match(rctSummary, /Mobile Money \(MTN\)/);

  const waUrl = buildWhatsAppShareUrl(invSummary);
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(waUrl).includes('INV-2026-0001'));
});
