import type { NavSection } from '../types/billing';

export interface AndroidBackState {
  hasPdfPreview: boolean;
  receiptModalOpen: boolean;
  invoiceModalOpen: boolean;
  clientModalOpen: boolean;
  mobileMenuOpen: boolean;
  activeSection: NavSection;
}

export type AndroidBackAction =
  | { type: 'CLOSE_PDF_PREVIEW' }
  | { type: 'CLOSE_RECEIPT_MODAL' }
  | { type: 'CLOSE_INVOICE_MODAL' }
  | { type: 'CLOSE_CLIENT_MODAL' }
  | { type: 'CLOSE_MOBILE_MENU' }
  | { type: 'NAVIGATE_OVERVIEW' }
  | { type: 'EXIT_APP' };

export const SHARED_ANDROID_APP_URL =
  'https://ais-pre-gcsie6hcjtg7ncuapqr3eu-96857273731.europe-west2.run.app';

export function resolveAndroidBackAction(state: AndroidBackState): AndroidBackAction {
  if (state.hasPdfPreview) return { type: 'CLOSE_PDF_PREVIEW' };
  if (state.receiptModalOpen) return { type: 'CLOSE_RECEIPT_MODAL' };
  if (state.invoiceModalOpen) return { type: 'CLOSE_INVOICE_MODAL' };
  if (state.clientModalOpen) return { type: 'CLOSE_CLIENT_MODAL' };
  if (state.mobileMenuOpen) return { type: 'CLOSE_MOBILE_MENU' };
  if (state.activeSection !== 'overview') return { type: 'NAVIGATE_OVERVIEW' };
  return { type: 'EXIT_APP' };
}

export function resolveInstallShareUrl(origin?: string): string {
  const trimmed = (origin || '').trim();
  if (
    trimmed.startsWith('https://') &&
    !trimmed.includes('localhost') &&
    !trimmed.includes('127.0.0.1')
  ) {
    return trimmed;
  }
  return SHARED_ANDROID_APP_URL;
}
