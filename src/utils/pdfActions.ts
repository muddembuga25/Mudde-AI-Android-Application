import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { AppDatabase, PdfPreviewTarget } from '../types/billing';
import {
  calculateInvoiceTotals,
  formatCurrency,
  formatPaymentMethodLabel,
  formatReceiptItemsSummary,
} from './billingMath';
import { generatePdfBlobAsync } from './pdfGenerator';

export interface PdfShareOutcome {
  mode: 'native-share' | 'web-share' | 'whatsapp-fallback';
  filename: string;
  shareText: string;
  whatsappUrl: string;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  return uint8ArrayToBase64(new Uint8Array(buf));
}

export function buildPdfShareSummary(
  target: PdfPreviewTarget,
  db: AppDatabase,
  filename: string
): string {
  const brand = db.company.businessName || 'Mudde AI';
  switch (target.type) {
    case 'invoice': {
      const inv = db.invoices.find((i) => i.id === target.invoiceId);
      if (!inv) return `${brand} Invoice PDF (${filename})`;
      const client = db.clients.find((c) => c.id === inv.clientId);
      const totals = calculateInvoiceTotals(inv.lineItems, inv.amountPaid, inv.currency);
      return `${brand} Invoice ${inv.invoiceNumber}${
        client ? ` for ${client.name}` : ''
      } — Total: ${formatCurrency(totals.grandTotal, inv.currency)}, Balance Due: ${formatCurrency(
        totals.balanceDue,
        inv.currency
      )}. (${filename})`;
    }
    case 'receipt': {
      const rct = db.receipts.find((r) => r.id === target.receiptId);
      if (!rct) return `${brand} Official Receipt PDF (${filename})`;
      const client = db.clients.find((c) => c.id === rct.clientId);
      const itemSummary = formatReceiptItemsSummary(rct, 3);
      return `${brand} Official Receipt ${rct.receiptNumber}${
        client ? ` from ${client.name}` : ''
      }${itemSummary ? ` — Items: ${itemSummary}` : ''} — Amount Received: ${formatCurrency(
        rct.amount,
        rct.currency
      )} via ${formatPaymentMethodLabel(rct.paymentMethod)}. (${filename})`;
    }
    case 'client-statement': {
      const client = db.clients.find((c) => c.id === target.clientId);
      return `${brand} Account Statement${client ? ` — ${client.name}` : ''} (${filename})`;
    }
    case 'company-data':
      return `${brand} Company Data & Hardware Rate Card (${filename})`;
    case 'ledger-report':
      return `${brand} Financial Ledger Report (${filename})`;
  }
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function triggerBrowserBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadPdfFile(
  target: PdfPreviewTarget,
  db: AppDatabase
): Promise<{ filename: string; locationLabel: string }> {
  const { blob, filename } = await generatePdfBlobAsync(target, db);

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(blob);
    try {
      await Filesystem.writeFile({
        path: `MuddeAI/${filename}`,
        data: base64,
        directory: Directory.Documents,
        recursive: true,
      });
      return { filename, locationLabel: `Documents/MuddeAI/${filename}` };
    } catch {
      const cached = await Filesystem.writeFile({
        path: filename,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });
      await Share.share({
        title: filename,
        url: cached.uri,
        dialogTitle: 'Save Mudde AI PDF',
      });
      return { filename, locationLabel: filename };
    }
  }

  triggerBrowserBlobDownload(blob, filename);
  return { filename, locationLabel: filename };
}

export async function sharePdfFile(
  target: PdfPreviewTarget,
  db: AppDatabase
): Promise<PdfShareOutcome> {
  const { blob, filename } = await generatePdfBlobAsync(target, db);
  const shareText = buildPdfShareSummary(target, db, filename);
  const whatsappUrl = buildWhatsAppShareUrl(shareText);

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(blob);
    const saved = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({
      title: filename,
      text: shareText,
      url: saved.uri,
      dialogTitle: 'Share PDF via WhatsApp or Apps',
    });
    return {
      mode: 'native-share',
      filename,
      shareText,
      whatsappUrl,
    };
  }

  const file = new File([blob], filename, { type: 'application/pdf' });
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    await nav.share({
      title: filename,
      text: shareText,
      files: [file],
    });
    return {
      mode: 'web-share',
      filename,
      shareText,
      whatsappUrl,
    };
  }

  // Desktop browsers without navigator.canShare({ files }) download the PDF first
  // so the user can attach it immediately inside WhatsApp Web / Desktop.
  triggerBrowserBlobDownload(blob, filename);
  return {
    mode: 'whatsapp-fallback',
    filename,
    shareText,
    whatsappUrl,
  };
}
