import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAndroidBackAction,
  resolveInstallShareUrl,
  SHARED_ANDROID_APP_URL,
} from './androidApp';

test('resolveAndroidBackAction closes top-most modal before navigating or exiting', () => {
  assert.deepEqual(
    resolveAndroidBackAction({
      hasPdfPreview: true,
      receiptModalOpen: true,
      invoiceModalOpen: true,
      clientModalOpen: true,
      mobileMenuOpen: true,
      activeSection: 'invoices',
    }),
    { type: 'CLOSE_PDF_PREVIEW' }
  );

  assert.deepEqual(
    resolveAndroidBackAction({
      hasPdfPreview: false,
      receiptModalOpen: true,
      invoiceModalOpen: false,
      clientModalOpen: false,
      mobileMenuOpen: false,
      activeSection: 'receipts',
    }),
    { type: 'CLOSE_RECEIPT_MODAL' }
  );

  assert.deepEqual(
    resolveAndroidBackAction({
      hasPdfPreview: false,
      receiptModalOpen: false,
      invoiceModalOpen: false,
      clientModalOpen: false,
      mobileMenuOpen: true,
      activeSection: 'catalog',
    }),
    { type: 'CLOSE_MOBILE_MENU' }
  );
});

test('resolveAndroidBackAction returns to overview from secondary tab and exits at root', () => {
  assert.deepEqual(
    resolveAndroidBackAction({
      hasPdfPreview: false,
      receiptModalOpen: false,
      invoiceModalOpen: false,
      clientModalOpen: false,
      mobileMenuOpen: false,
      activeSection: 'invoices',
    }),
    { type: 'NAVIGATE_OVERVIEW' }
  );

  assert.deepEqual(
    resolveAndroidBackAction({
      hasPdfPreview: false,
      receiptModalOpen: false,
      invoiceModalOpen: false,
      clientModalOpen: false,
      mobileMenuOpen: false,
      activeSection: 'overview',
    }),
    { type: 'EXIT_APP' }
  );
});

test('resolveInstallShareUrl keeps public HTTPS origin and falls back on localhost/capacitor', () => {
  assert.equal(
    resolveInstallShareUrl('https://muddeai.com'),
    'https://muddeai.com'
  );
  assert.equal(resolveInstallShareUrl('http://localhost:3000'), SHARED_ANDROID_APP_URL);
  assert.equal(resolveInstallShareUrl('capacitor://localhost'), SHARED_ANDROID_APP_URL);
  assert.equal(resolveInstallShareUrl('https://localhost'), SHARED_ANDROID_APP_URL);
});
