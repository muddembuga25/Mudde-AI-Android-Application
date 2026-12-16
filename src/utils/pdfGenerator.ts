import { jsPDF } from 'jspdf';
import type {
  AppDatabase,
  Client,
  CompanyProfile,
  CurrencyCode,
  Invoice,
  PdfPreviewTarget,
  Receipt,
} from '../types/billing';
import {
  calculateInvoiceTotals,
  calculateLineItemTotals,
  computeClientLedger,
  computeDashboardSummary,
  formatCatalogCategoryLabel,
  formatCurrency,
  formatLineItemDetails,
  formatPaymentMethodLabel,
} from './billingMath';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 16;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FOOTER_Y = 282;

// Executive Light-Mode Ink & Mudde AI Brand Palette
const INK_DARK: [number, number, number] = [2, 16, 51]; // #021033
const INK_MUTED: [number, number, number] = [71, 85, 105]; // #475569
const INK_LIGHT: [number, number, number] = [100, 116, 139]; // #64748B
const LINE_HAIRLINE: [number, number, number] = [226, 232, 240]; // #E2E8F0
const SURFACE_SUBTLE: [number, number, number] = [248, 250, 252]; // #F8FAFC
const SURFACE_BLUE_TINT: [number, number, number] = [239, 246, 255]; // #EFF6FF
const BORDER_BLUE_TINT: [number, number, number] = [191, 219, 254]; // #BFDBFE
const SURFACE_EMERALD_TINT: [number, number, number] = [236, 253, 245]; // #ECFDF5
const SURFACE_AMBER_TINT: [number, number, number] = [255, 251, 235]; // #FFFBEB
const SURFACE_RED_TINT: [number, number, number] = [254, 242, 242]; // #FEF2F2
const ACCENT_CYAN: [number, number, number] = [0, 102, 204]; // #0066CC (Mudde AI Cobalt)
const ACCENT_SKY: [number, number, number] = [0, 153, 255]; // #0099FF
const ACCENT_CYAN_BRIGHT: [number, number, number] = [0, 180, 255]; // #00B4FF
const ACCENT_EMERALD: [number, number, number] = [5, 150, 105]; // #059669
const ACCENT_AMBER: [number, number, number] = [217, 119, 6]; // #D97706
const ACCENT_RED: [number, number, number] = [220, 38, 38]; // #DC2626

let cachedLogoDataUrl: string | null = null;
let logoPreloadPromise: Promise<void> | null = null;

export function preloadMuddeLogo(): Promise<void> {
  if (cachedLogoDataUrl) return Promise.resolve();
  if (logoPreloadPromise) return logoPreloadPromise;
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve();
  }

  logoPreloadPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 380;
        canvas.height = img.naturalHeight || 120;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          cachedLogoDataUrl = canvas.toDataURL('image/png');
        }
      } catch {
        // Fallback to geometric vector emblem if canvas export fails
      }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = '/assets/aistudio/1_cb1565a4.png';
  });

  return logoPreloadPromise;
}

function sanitizeFileSegment(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'Record'
  );
}

export function getPdfFilename(target: PdfPreviewTarget, db: AppDatabase): string {
  switch (target.type) {
    case 'invoice': {
      const inv = db.invoices.find((i) => i.id === target.invoiceId);
      const ref = inv ? sanitizeFileSegment(inv.invoiceNumber) : 'Draft';
      return `MuddeAI-Invoice-${ref}.pdf`;
    }
    case 'receipt': {
      const rct = db.receipts.find((r) => r.id === target.receiptId);
      const ref = rct ? sanitizeFileSegment(rct.receiptNumber) : 'Receipt';
      return `MuddeAI-Receipt-${ref}.pdf`;
    }
    case 'client-statement': {
      const client = db.clients.find((c) => c.id === target.clientId);
      const name = client ? sanitizeFileSegment(client.name) : 'Client';
      return `MuddeAI-Client-Statement-${name}.pdf`;
    }
    case 'company-data':
      return 'MuddeAI-Company-Data.pdf';
    case 'ledger-report':
      return 'MuddeAI-Ledger-Report.pdf';
  }
}

function getStatusColors(status: string): {
  text: [number, number, number];
  fill: [number, number, number];
} {
  switch (status) {
    case 'PAID':
      return { text: ACCENT_EMERALD, fill: SURFACE_EMERALD_TINT };
    case 'OVERDUE':
    case 'REFUNDED':
      return { text: ACCENT_RED, fill: SURFACE_RED_TINT };
    case 'PARTIALLY_PAID':
    case 'DEPOSIT':
      return { text: ACCENT_AMBER, fill: SURFACE_AMBER_TINT };
    case 'SENT':
      return { text: ACCENT_CYAN, fill: SURFACE_BLUE_TINT };
    default:
      return { text: INK_MUTED, fill: SURFACE_SUBTLE };
  }
}

function drawTopAccentBar(doc: jsPDF, height = 2.6): void {
  doc.setFillColor(...INK_DARK);
  doc.rect(0, 0, PAGE_W * 0.45, height, 'F');
  doc.setFillColor(...ACCENT_CYAN);
  doc.rect(PAGE_W * 0.45, 0, PAGE_W * 0.32, height, 'F');
  doc.setFillColor(...ACCENT_CYAN_BRIGHT);
  doc.rect(PAGE_W * 0.77, 0, PAGE_W * 0.23, height, 'F');
}

function drawCompanyHeader(
  doc: jsPDF,
  company: CompanyProfile,
  docLabel: string,
  docRef: string,
  metaLines: Array<{ label: string; value: string }>
): number {
  drawTopAccentBar(doc, 2.8);

  const contactLine1 = `${company.location}`;
  const contactLine2 = `${company.website}  ·  ${company.email}  ·  ${company.phone}`;
  const contactLine3 = [
    company.tinNumber.trim() ? `TIN: ${company.tinNumber.trim()}` : '',
    company.registrationNumber.trim() ? `Reg: ${company.registrationNumber.trim()}` : '',
  ]
    .filter(Boolean)
    .join('  ·  ');

  let leftBottomY = 36;

  if (cachedLogoDataUrl) {
    // Official Mudde AI Horizontal Lockup (380x120 aspect ratio = 3.167:1)
    doc.addImage(cachedLogoDataUrl, 'PNG', MARGIN_X, 8.5, 45.6, 14.4);
    let infoY = 26.5;
    if (company.businessName.trim().toLowerCase() !== 'mudde ai') {
      doc.setTextColor(...INK_DARK);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(company.businessName, MARGIN_X, infoY);
      infoY += 4.3;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...INK_MUTED);
    const locLines = doc.splitTextToSize(contactLine1, CONTENT_W * 0.54);
    doc.text(locLines, MARGIN_X, infoY);
    infoY += locLines.length * 3.8 + 0.6;
    doc.text(contactLine2, MARGIN_X, infoY);
    infoY += 4;
    if (contactLine3) {
      doc.text(contactLine3, MARGIN_X, infoY);
      infoY += 4;
    }
    leftBottomY = infoY;
  } else {
    doc.setFillColor(...INK_DARK);
    doc.roundedRect(MARGIN_X, 11, 11, 11, 1.8, 1.8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('M', MARGIN_X + 5.5, 18.3, { align: 'center' });

    doc.setTextColor(...INK_DARK);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15.5);
    doc.text(company.businessName, MARGIN_X + 14.5, 16.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(...INK_MUTED);
    doc.text(contactLine1, MARGIN_X + 14.5, 21.5);
    doc.text(contactLine2, MARGIN_X + 14.5, 25.8);
    leftBottomY = 30;
    if (contactLine3) {
      doc.text(contactLine3, MARGIN_X + 14.5, 30.1);
      leftBottomY = 34.5;
    }
  }

  // Right Document Header Badge & Reference Block
  const badgeText = docLabel.toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  const badgeW = Math.min(72, Math.max(30, doc.getTextWidth(badgeText) + 9));
  doc.setFillColor(...SURFACE_BLUE_TINT);
  doc.setDrawColor(...BORDER_BLUE_TINT);
  doc.setLineWidth(0.3);
  doc.roundedRect(PAGE_W - MARGIN_X - badgeW, 9.5, badgeW, 6.2, 1.4, 1.4, 'FD');
  doc.setTextColor(...ACCENT_CYAN);
  doc.text(badgeText, PAGE_W - MARGIN_X - badgeW / 2, 13.7, { align: 'center' });

  doc.setTextColor(...INK_DARK);
  doc.setFont('courier', 'bold');
  doc.setFontSize(13.5);
  doc.text(docRef, PAGE_W - MARGIN_X, 22, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  let metaY = 27;
  for (const item of metaLines) {
    doc.setTextColor(...INK_LIGHT);
    doc.text(`${item.label}:`, PAGE_W - MARGIN_X - 31, metaY, { align: 'right' });
    doc.setTextColor(...INK_DARK);
    doc.setFont('courier', 'bold');
    doc.text(item.value, PAGE_W - MARGIN_X, metaY, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    metaY += 4.3;
  }

  const headerBottomY = Math.max(leftBottomY + 2, metaY + 2, 39.5);
  doc.setDrawColor(...LINE_HAIRLINE);
  doc.setLineWidth(0.35);
  doc.line(MARGIN_X, headerBottomY, PAGE_W - MARGIN_X, headerBottomY);

  return headerBottomY + 6.5;
}

function drawContinuationHeader(
  doc: jsPDF,
  company: CompanyProfile,
  title: string
): number {
  drawTopAccentBar(doc, 1.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...INK_DARK);
  doc.text(`${company.businessName} — ${title}`, MARGIN_X, 12.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...INK_LIGHT);
  doc.text(company.website, PAGE_W - MARGIN_X, 12.5, { align: 'right' });
  doc.setDrawColor(...LINE_HAIRLINE);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, 15.5, PAGE_W - MARGIN_X, 15.5);
  return 22;
}

function finalizeFooters(doc: jsPDF, company: CompanyProfile): void {
  const totalPages = doc.getNumberOfPages();
  const generatedDate = new Date().toISOString().slice(0, 10);
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE_HAIRLINE);
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X, FOOTER_Y - 4.5, PAGE_W - MARGIN_X, FOOTER_Y - 4.5);

    doc.setFillColor(...ACCENT_CYAN);
    doc.rect(MARGIN_X, FOOTER_Y - 4.7, 14, 0.6, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...INK_LIGHT);
    const footerStr =
      company.footerNote ||
      `${company.businessName} · ${company.website} · ${company.email} · ${company.phone}`;
    const trimmedFooter =
      footerStr.length > 96 ? `${footerStr.slice(0, 93)}...` : footerStr;
    doc.text(trimmedFooter, MARGIN_X, FOOTER_Y);
    doc.setFont('courier', 'normal');
    doc.text(
      `Generated ${generatedDate}  ·  Page ${i} of ${totalPages}`,
      PAGE_W - MARGIN_X,
      FOOTER_Y,
      {
        align: 'right',
      }
    );
  }
}

function ensureSpace(
  doc: jsPDF,
  currentY: number,
  neededHeight: number,
  company: CompanyProfile,
  continuationTitle: string
): number {
  if (currentY + neededHeight <= FOOTER_Y - 10) {
    return currentY;
  }
  doc.addPage();
  return drawContinuationHeader(doc, company, continuationTitle);
}

function drawSectionHeading(doc: jsPDF, y: number, title: string): number {
  doc.setFillColor(...ACCENT_CYAN);
  doc.rect(MARGIN_X, y - 3, 2, 3.6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK_DARK);
  doc.text(title.toUpperCase(), MARGIN_X + 4, y);
  return y + 4.8;
}

function drawTableHeaderRule(doc: jsPDF, bottomY: number): void {
  doc.setFillColor(...ACCENT_SKY);
  doc.rect(MARGIN_X, bottomY - 0.5, CONTENT_W, 0.5, 'F');
}

function renderInvoicePdf(doc: jsPDF, db: AppDatabase, invoice: Invoice): void {
  const { company } = db;
  const client = db.clients.find((c) => c.id === invoice.clientId);
  const totals = calculateInvoiceTotals(
    invoice.lineItems,
    invoice.amountPaid,
    invoice.currency
  );
  const statusStyle = getStatusColors(invoice.status);

  let y = drawCompanyHeader(doc, company, 'Invoice', invoice.invoiceNumber, [
    { label: 'Issue Date', value: invoice.issueDate },
    { label: 'Due Date', value: invoice.dueDate },
    { label: 'Status', value: invoice.status.replace('_', ' ') },
  ]);

  // Bill To & Summary Card with Cobalt left stripe
  const addrLines = client
    ? doc.splitTextToSize(
        `${client.billingAddress}${client.tin ? ` · TIN: ${client.tin}` : ''}`,
        CONTENT_W * 0.48
      )
    : [];
  const boxH = Math.max(32, 22 + addrLines.length * 4 + 3);

  doc.setFillColor(...SURFACE_SUBTLE);
  doc.setDrawColor(...LINE_HAIRLINE);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 1.5, 1.5, 'FD');

  doc.setFillColor(...ACCENT_CYAN);
  doc.rect(MARGIN_X, y, 1.4, boxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...ACCENT_CYAN);
  doc.text('BILL TO', MARGIN_X + 5, y + 6);
  doc.text('DOCUMENT SUMMARY', MARGIN_X + CONTENT_W * 0.56, y + 6);

  // Status Pill in top-right of summary box
  const statusLabel = invoice.status.replace('_', ' ');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  const pillW = Math.max(18, doc.getTextWidth(statusLabel) + 6);
  doc.setFillColor(...statusStyle.fill);
  doc.roundedRect(PAGE_W - MARGIN_X - pillW - 4, y + 2.6, pillW, 4.8, 1, 1, 'F');
  doc.setTextColor(...statusStyle.text);
  doc.text(statusLabel, PAGE_W - MARGIN_X - 4 - pillW / 2, y + 5.9, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK_DARK);
  doc.text(client?.name ?? 'Client Record', MARGIN_X + 5, y + 12.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  doc.setTextColor(...INK_MUTED);
  if (client) {
    doc.text(
      `Attn: ${client.contactPerson}  ·  ${client.phone}`,
      MARGIN_X + 5,
      y + 17.2
    );
    doc.text(`${client.email}`, MARGIN_X + 5, y + 21.5);
    if (addrLines.length > 0) {
      doc.text(addrLines, MARGIN_X + 5, y + 25.8);
    }
  }

  // Right side of summary box
  const summaryX = MARGIN_X + CONTENT_W * 0.56;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK_MUTED);
  doc.text('Currency:', summaryX, y + 12.2);
  doc.text('Invoice Total:', summaryX, y + 17.5);
  doc.text('Amount Paid:', summaryX, y + 22.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...INK_DARK);
  doc.text('Balance Due:', summaryX, y + 28);

  doc.setFont('courier', 'bold');
  doc.text(invoice.currency, PAGE_W - MARGIN_X - 4, y + 12.2, { align: 'right' });
  doc.setFont('courier', 'normal');
  doc.text(
    formatCurrency(totals.grandTotal, invoice.currency),
    PAGE_W - MARGIN_X - 4,
    y + 17.5,
    { align: 'right' }
  );
  doc.setTextColor(...ACCENT_EMERALD);
  doc.text(
    formatCurrency(totals.amountPaid, invoice.currency),
    PAGE_W - MARGIN_X - 4,
    y + 22.5,
    { align: 'right' }
  );
  doc.setFont('courier', 'bold');
  doc.setTextColor(
    ...(totals.balanceDue > 0 ? ACCENT_AMBER : ACCENT_EMERALD)
  );
  doc.text(
    formatCurrency(totals.balanceDue, invoice.currency),
    PAGE_W - MARGIN_X - 4,
    y + 28,
    { align: 'right' }
  );

  y += boxH + 6.5;

  // Line Items Table Header
  const drawTableHeader = (currY: number): number => {
    doc.setFillColor(...INK_DARK);
    doc.rect(MARGIN_X, currY, CONTENT_W, 8.2, 'F');
    drawTableHeaderRule(doc, currY + 8.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('#', MARGIN_X + 3, currY + 5.3);
    doc.text('HARDWARE / ITEM DESCRIPTION', MARGIN_X + 10, currY + 5.3);
    doc.text('QTY', MARGIN_X + 106, currY + 5.3, { align: 'right' });
    doc.text('UNIT PRICE', MARGIN_X + 132, currY + 5.3, { align: 'right' });
    doc.text('DISC / TAX', MARGIN_X + 153, currY + 5.3, { align: 'right' });
    doc.text('LINE TOTAL', PAGE_W - MARGIN_X - 3, currY + 5.3, { align: 'right' });
    return currY + 8.2;
  };

  y = drawTableHeader(y);

  invoice.lineItems.forEach((item, idx) => {
    const calc = calculateLineItemTotals(item, invoice.currency);
    const descLines = doc.splitTextToSize(item.description || 'Hardware Item', 84);
    const detailsText = formatLineItemDetails(item);
    const specLines = detailsText ? doc.splitTextToSize(detailsText, 84) : [];
    const rowHeight = Math.max(10.5, descLines.length * 4.2 + specLines.length * 3.8 + 5.2);

    if (y + rowHeight > FOOTER_Y - 12) {
      doc.addPage();
      y = drawContinuationHeader(doc, company, `Invoice ${invoice.invoiceNumber}`);
      y = drawTableHeader(y);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(...SURFACE_SUBTLE);
      doc.rect(MARGIN_X, y, CONTENT_W, rowHeight, 'F');
    }

    doc.setDrawColor(...LINE_HAIRLINE);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, y + rowHeight, PAGE_W - MARGIN_X, y + rowHeight);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK_LIGHT);
    doc.text(String(idx + 1).padStart(2, '0'), MARGIN_X + 3, y + 5.6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...INK_DARK);
    doc.text(descLines, MARGIN_X + 10, y + 5.4);

    if (specLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...INK_MUTED);
      doc.text(specLines, MARGIN_X + 10, y + 5.4 + descLines.length * 4.2);
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK_DARK);
    doc.text(String(item.quantity), MARGIN_X + 106, y + 5.6, { align: 'right' });
    doc.text(
      formatCurrency(item.unitPrice, invoice.currency),
      MARGIN_X + 132,
      y + 5.6,
      { align: 'right' }
    );
    doc.setFontSize(7.5);
    doc.setTextColor(...INK_MUTED);
    doc.text(
      `${item.discountPercent}% / ${item.taxPercent}%`,
      MARGIN_X + 153,
      y + 5.6,
      { align: 'right' }
    );
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK_DARK);
    doc.text(
      formatCurrency(calc.lineTotal, invoice.currency),
      PAGE_W - MARGIN_X - 3,
      y + 5.6,
      { align: 'right' }
    );

    y += rowHeight;
  });

  y += 7;

  // Totals Breakdown Box (right-aligned) + Payment Instructions (left)
  const leftW = CONTENT_W * 0.51;
  const rightX = MARGIN_X + leftW + 8;
  const rightW = CONTENT_W - leftW - 8;

  const activePayOptions = company.paymentOptions.filter((o) => o.enabled);
  const payBlocks: Array<{ wrapped: string[] }> = [];
  let payContentH = 11;

  if (activePayOptions.length === 0) {
    const wrapped = doc.splitTextToSize(
      `No payment instructions configured yet. Contact ${company.email} or ${company.phone}.`,
      leftW - 9
    );
    payBlocks.push({ wrapped });
    payContentH += wrapped.length * 4 + 2;
  } else {
    for (const opt of activePayOptions) {
      const text = opt.label ? `${opt.label}: ${opt.details}` : opt.details;
      const wrapped = doc.splitTextToSize(text, leftW - 9);
      payBlocks.push({ wrapped });
      payContentH += wrapped.length * 4 + 1.8;
    }
    payContentH += 2;
  }

  const payBoxH = Math.max(41, payContentH);
  y = ensureSpace(
    doc,
    y,
    Math.max(payBoxH, 45) + 6,
    company,
    `Invoice ${invoice.invoiceNumber}`
  );

  // Payment Instructions Card
  doc.setFillColor(...SURFACE_SUBTLE);
  doc.setDrawColor(...LINE_HAIRLINE);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, leftW, payBoxH, 1.5, 1.5, 'FD');
  doc.setFillColor(...ACCENT_CYAN);
  doc.rect(MARGIN_X, y, 1.2, payBoxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...ACCENT_CYAN);
  doc.text('PAYMENT INSTRUCTIONS', MARGIN_X + 5, y + 6);

  let py = y + 11.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK_MUTED);
  for (const block of payBlocks) {
    doc.text(block.wrapped, MARGIN_X + 5, py);
    py += block.wrapped.length * 4 + 1.8;
  }

  // Totals Summary Table with Highlighted Balance Due Pill
  const rows: Array<{
    label: string;
    value: string;
    bold?: boolean;
    accent?: [number, number, number];
  }> = [
    { label: 'Subtotal', value: formatCurrency(totals.subtotal, invoice.currency) },
    {
      label: 'Discounts',
      value: `-${formatCurrency(totals.totalDiscount, invoice.currency)}`,
    },
    { label: 'Tax / VAT', value: formatCurrency(totals.totalTax, invoice.currency) },
    {
      label: 'Invoice Total',
      value: formatCurrency(totals.grandTotal, invoice.currency),
      bold: true,
    },
    {
      label: 'Payments Credited',
      value: formatCurrency(totals.amountPaid, invoice.currency),
      accent: ACCENT_EMERALD,
    },
  ];

  let ty = y + 2;
  rows.forEach((row, i) => {
    if (i === 3) {
      doc.setDrawColor(...LINE_HAIRLINE);
      doc.line(rightX, ty - 2.3, rightX + rightW, ty - 2.3);
    }
    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    doc.setFontSize(row.bold ? 8.8 : 8.1);
    doc.setTextColor(...(row.bold ? INK_DARK : INK_MUTED));
    doc.text(row.label, rightX + 1, ty + 1.5);

    doc.setFont('courier', row.bold ? 'bold' : 'normal');
    doc.setTextColor(...(row.accent ?? INK_DARK));
    doc.text(row.value, rightX + rightW - 1, ty + 1.5, { align: 'right' });
    ty += 6;
  });

  // Highlighted Balance Due pill
  const dueColor = totals.balanceDue > 0 ? ACCENT_AMBER : ACCENT_EMERALD;
  const dueFill = totals.balanceDue > 0 ? SURFACE_AMBER_TINT : SURFACE_EMERALD_TINT;
  doc.setFillColor(...dueFill);
  doc.setDrawColor(...dueColor);
  doc.setLineWidth(0.35);
  doc.roundedRect(rightX, ty - 1, rightW, 9, 1.3, 1.3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...INK_DARK);
  doc.text('Balance Due', rightX + 3, ty + 4.8);
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...dueColor);
  doc.text(
    formatCurrency(totals.balanceDue, invoice.currency),
    rightX + rightW - 3,
    ty + 4.8,
    { align: 'right' }
  );

  y += Math.max(payBoxH, 42) + 7;

  if (invoice.notes || invoice.terms) {
    y = ensureSpace(doc, y, 26, company, `Invoice ${invoice.invoiceNumber}`);
    if (invoice.notes) {
      y = drawSectionHeading(doc, y, 'Notes');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...INK_MUTED);
      const noteLines = doc.splitTextToSize(invoice.notes, CONTENT_W);
      doc.text(noteLines, MARGIN_X, y);
      y += noteLines.length * 4 + 4.5;
    }
    if (invoice.terms) {
      y = ensureSpace(doc, y, 16, company, `Invoice ${invoice.invoiceNumber}`);
      y = drawSectionHeading(doc, y, 'Terms & Conditions');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...INK_MUTED);
      const termLines = doc.splitTextToSize(invoice.terms, CONTENT_W);
      doc.text(termLines, MARGIN_X, y);
    }
  }
}

function renderReceiptPdf(doc: jsPDF, db: AppDatabase, receipt: Receipt): void {
  const { company } = db;
  const client = db.clients.find((c) => c.id === receipt.clientId);
  const linkedInvoice = receipt.invoiceId
    ? db.invoices.find((i) => i.id === receipt.invoiceId)
    : undefined;

  let y = drawCompanyHeader(doc, company, 'Official Receipt', receipt.receiptNumber, [
    { label: 'Payment Date', value: receipt.paymentDate },
    { label: 'Method', value: formatPaymentMethodLabel(receipt.paymentMethod) },
    { label: 'Status', value: receipt.status },
  ]);

  // Official Receipt Stamp Banner
  const isRefunded = receipt.status === 'REFUNDED';
  const stampColor = isRefunded
    ? ACCENT_RED
    : receipt.status === 'DEPOSIT'
      ? ACCENT_AMBER
      : ACCENT_EMERALD;
  const stampFill = isRefunded
    ? SURFACE_RED_TINT
    : receipt.status === 'DEPOSIT'
      ? SURFACE_AMBER_TINT
      : SURFACE_EMERALD_TINT;
  const stampText = isRefunded
    ? 'PAYMENT REFUNDED'
    : receipt.status === 'DEPOSIT'
      ? 'OFFICIAL RECEIPT — PARTIAL DEPOSIT RECORDED'
      : 'OFFICIAL RECEIPT — PAYMENT CONFIRMED';

  doc.setDrawColor(...stampColor);
  doc.setFillColor(...stampFill);
  doc.setLineWidth(0.55);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 13, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...stampColor);
  doc.text(stampText, PAGE_W / 2, y + 8.1, { align: 'center' });

  y += 18.5;

  // Amount Highlight Card with Accent Stripe
  doc.setFillColor(...SURFACE_SUBTLE);
  doc.setDrawColor(...LINE_HAIRLINE);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 31, 1.5, 1.5, 'FD');
  doc.setFillColor(...stampColor);
  doc.rect(MARGIN_X, y, 1.5, 31, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK_LIGHT);
  doc.text('AMOUNT RECEIVED', MARGIN_X + 6.5, y + 8);
  doc.text('TRANSACTION REFERENCE', PAGE_W - MARGIN_X - 6, y + 8, { align: 'right' });

  const amtStr = formatCurrency(receipt.amount, receipt.currency);
  doc.setFont('courier', 'bold');
  doc.setFontSize(amtStr.length > 15 ? 16 : 20);
  doc.setTextColor(...INK_DARK);
  doc.text(amtStr, MARGIN_X + 6.5, y + 20);

  doc.setFontSize(11);
  doc.setTextColor(...ACCENT_CYAN);
  doc.text(
    receipt.referenceId || receipt.receiptNumber,
    PAGE_W - MARGIN_X - 6,
    y + 16.5,
    {
      align: 'right',
    }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK_MUTED);
  doc.text(
    `${formatPaymentMethodLabel(receipt.paymentMethod)} · ${receipt.paymentDate}`,
    PAGE_W - MARGIN_X - 6,
    y + 23.2,
    { align: 'right' }
  );

  y += 38;

  // Received From & Invoice Allocation Details (with wrapping)
  const receiptItems = receipt.lineItems ?? [];

  y = drawSectionHeading(doc, y, 'Payer & Allocation Details');
  const details: Array<[string, string]> = [
    ['Received From', client?.name ?? 'Client'],
    ['Contact Person', client ? `${client.contactPerson} (${client.phone})` : '—'],
    ['Client Email', client?.email || '—'],
    ['Billing Address', client?.billingAddress || '—'],
    ['Payment Channel', formatPaymentMethodLabel(receipt.paymentMethod)],
    ['Transaction / Reference ID', receipt.referenceId || '—'],
    [
      'Applied To Invoice',
      linkedInvoice
        ? linkedInvoice.invoiceNumber
        : receiptItems.length > 0
          ? 'Direct Sale Receipt (Itemized)'
          : 'Standalone Receipt (General Account)',
    ],
  ];

  if (linkedInvoice) {
    const invTotals = calculateInvoiceTotals(
      linkedInvoice.lineItems,
      linkedInvoice.amountPaid,
      linkedInvoice.currency
    );
    details.push([
      'Invoice Total',
      formatCurrency(invTotals.grandTotal, linkedInvoice.currency),
    ]);
    details.push([
      'Cumulative Paid on Invoice',
      formatCurrency(invTotals.amountPaid, linkedInvoice.currency),
    ]);
    details.push([
      'Remaining Balance Due',
      formatCurrency(invTotals.balanceDue, linkedInvoice.currency),
    ]);
  }

  details.forEach(([label, val], idx) => {
    const valLines = doc.splitTextToSize(String(val), CONTENT_W - 68);
    const rowH = Math.max(8.2, valLines.length * 4.2 + 3.6);
    y = ensureSpace(doc, y, rowH, company, `Receipt ${receipt.receiptNumber}`);
    if (idx % 2 === 0) {
      doc.setFillColor(...SURFACE_SUBTLE);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(...LINE_HAIRLINE);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.1);
    doc.setTextColor(...INK_MUTED);
    doc.text(label, MARGIN_X + 4, y + 5.4);

    const isMono =
      label.includes('Balance') ||
      label.includes('Invoice') ||
      label.includes('Reference');
    doc.setFont(
      isMono ? 'courier' : 'helvetica',
      label.includes('Remaining') ? 'bold' : 'normal'
    );
    doc.setTextColor(
      ...(label.includes('Remaining')
        ? val.includes('0') && !/[1-9]/.test(val)
          ? ACCENT_EMERALD
          : ACCENT_AMBER
        : INK_DARK)
    );
    doc.text(valLines, PAGE_W - MARGIN_X - 4, y + 5.4, { align: 'right' });
    y += rowH;
  });

  if (receiptItems.length > 0) {
    const receiptTotals = calculateInvoiceTotals(
      receiptItems,
      receipt.amount,
      receipt.currency
    );
    y += 8;
    y = ensureSpace(doc, y, 28, company, `Receipt ${receipt.receiptNumber}`);
    y = drawSectionHeading(
      doc,
      y,
      `Products & Hardware Delivered (${receiptItems.length})`
    );

    const drawReceiptItemsHeader = (currY: number): number => {
      doc.setFillColor(...INK_DARK);
      doc.rect(MARGIN_X, currY, CONTENT_W, 8, 'F');
      drawTableHeaderRule(doc, currY + 8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(255, 255, 255);
      doc.text('#', MARGIN_X + 3, currY + 5.2);
      doc.text('PRODUCT / SPECS / SERIAL', MARGIN_X + 10, currY + 5.2);
      doc.text('QTY', MARGIN_X + 106, currY + 5.2, { align: 'right' });
      doc.text('UNIT PRICE', MARGIN_X + 132, currY + 5.2, { align: 'right' });
      doc.text('DISC / TAX', MARGIN_X + 153, currY + 5.2, { align: 'right' });
      doc.text('LINE TOTAL', PAGE_W - MARGIN_X - 3, currY + 5.2, { align: 'right' });
      return currY + 8;
    };

    y = drawReceiptItemsHeader(y);

    receiptItems.forEach((item, idx) => {
      const calc = calculateLineItemTotals(item, receipt.currency);
      const descLines = doc.splitTextToSize(item.description || 'Product Item', 84);
      const detailsText = formatLineItemDetails(item);
      const specLines = detailsText ? doc.splitTextToSize(detailsText, 84) : [];
      const rowHeight = Math.max(
        10.2,
        descLines.length * 4.1 + specLines.length * 3.7 + 5
      );

      if (y + rowHeight > FOOTER_Y - 12) {
        doc.addPage();
        y = drawContinuationHeader(
          doc,
          company,
          `Receipt ${receipt.receiptNumber}`
        );
        y = drawReceiptItemsHeader(y);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(...SURFACE_SUBTLE);
        doc.rect(MARGIN_X, y, CONTENT_W, rowHeight, 'F');
      }
      doc.setDrawColor(...LINE_HAIRLINE);
      doc.setLineWidth(0.25);
      doc.line(MARGIN_X, y + rowHeight, PAGE_W - MARGIN_X, y + rowHeight);

      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...INK_LIGHT);
      doc.text(String(idx + 1).padStart(2, '0'), MARGIN_X + 3, y + 5.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...INK_DARK);
      doc.text(descLines, MARGIN_X + 10, y + 5.2);

      if (specLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(...INK_MUTED);
        doc.text(specLines, MARGIN_X + 10, y + 5.2 + descLines.length * 4.1);
      }

      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...INK_DARK);
      doc.text(String(item.quantity), MARGIN_X + 106, y + 5.4, { align: 'right' });
      doc.text(
        formatCurrency(item.unitPrice, receipt.currency),
        MARGIN_X + 132,
        y + 5.4,
        { align: 'right' }
      );
      doc.setFontSize(7.4);
      doc.setTextColor(...INK_MUTED);
      doc.text(
        `${item.discountPercent}% / ${item.taxPercent}%`,
        MARGIN_X + 153,
        y + 5.4,
        { align: 'right' }
      );
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...INK_DARK);
      doc.text(
        formatCurrency(calc.lineTotal, receipt.currency),
        PAGE_W - MARGIN_X - 3,
        y + 5.4,
        { align: 'right' }
      );
      y += rowHeight;
    });

    y += 5;
    const summaryW = 76;
    const summaryX = PAGE_W - MARGIN_X - summaryW;
    const summaryRows: Array<{
      label: string;
      val: string;
      bold?: boolean;
      color?: [number, number, number];
    }> = [
      { label: 'Subtotal', val: formatCurrency(receiptTotals.subtotal, receipt.currency) },
      ...(receiptTotals.totalDiscount > 0
        ? [
            {
              label: 'Discounts',
              val: `-${formatCurrency(receiptTotals.totalDiscount, receipt.currency)}`,
            },
          ]
        : []),
      { label: 'Tax / VAT', val: formatCurrency(receiptTotals.totalTax, receipt.currency) },
      {
        label: 'Items Total',
        val: formatCurrency(receiptTotals.grandTotal, receipt.currency),
        bold: true,
      },
      {
        label: 'Amount Paid',
        val: formatCurrency(receipt.amount, receipt.currency),
        bold: true,
        color: ACCENT_EMERALD,
      },
      ...(receiptTotals.balanceDue > 0.01
        ? [
            {
              label: 'Remaining Balance',
              val: formatCurrency(receiptTotals.balanceDue, receipt.currency),
              bold: true,
              color: ACCENT_AMBER,
            },
          ]
        : []),
    ];

    const boxH = summaryRows.length * 5.6 + 6;
    y = ensureSpace(doc, y, boxH + 6, company, `Receipt ${receipt.receiptNumber}`);
    doc.setFillColor(...SURFACE_SUBTLE);
    doc.setDrawColor(...LINE_HAIRLINE);
    doc.roundedRect(summaryX, y, summaryW, boxH, 1.4, 1.4, 'FD');

    let sy = y + 5.2;
    summaryRows.forEach((row) => {
      doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
      doc.setFontSize(row.bold ? 8.2 : 7.8);
      doc.setTextColor(...(row.color ?? (row.bold ? INK_DARK : INK_MUTED)));
      doc.text(row.label, summaryX + 3.5, sy);
      doc.setFont('courier', row.bold ? 'bold' : 'normal');
      doc.text(row.val, summaryX + summaryW - 3.5, sy, { align: 'right' });
      sy += 5.6;
    });
    y += boxH;
  }

  if (receipt.notes) {
    y += 8;
    y = ensureSpace(doc, y, 22, company, `Receipt ${receipt.receiptNumber}`);
    y = drawSectionHeading(doc, y, 'Payment Remarks');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...INK_MUTED);
    const lines = doc.splitTextToSize(receipt.notes, CONTENT_W);
    doc.text(lines, MARGIN_X, y);
    y += lines.length * 4.4;
  }

  // Authorized Signatory & Verification Box
  y = Math.max(y + 16, 226);
  y = ensureSpace(doc, y, 28, company, `Receipt ${receipt.receiptNumber}`);

  doc.setDrawColor(...BORDER_BLUE_TINT);
  doc.setFillColor(...SURFACE_BLUE_TINT);
  doc.roundedRect(PAGE_W - MARGIN_X - 66, y - 10, 66, 9, 1.2, 1.2, 'FD');
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(...ACCENT_CYAN);
  doc.text('VERIFIED · MUDDE AI KAMPALA', PAGE_W - MARGIN_X - 33, y - 4.3, {
    align: 'center',
  });

  doc.setDrawColor(...LINE_HAIRLINE);
  doc.line(MARGIN_X, y + 4, MARGIN_X + 68, y + 4);
  doc.line(PAGE_W - MARGIN_X - 68, y + 4, PAGE_W - MARGIN_X, y + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK_LIGHT);
  doc.text(`Issued by ${company.businessName} Billing Desk`, MARGIN_X, y + 8.5);
  doc.text('Authorized Digital Verification', PAGE_W - MARGIN_X, y + 8.5, {
    align: 'right',
  });
}

function renderClientStatementPdf(
  doc: jsPDF,
  db: AppDatabase,
  client: Client
): void {
  const { company, invoices, receipts } = db;
  const ledger = computeClientLedger(
    client.id,
    invoices,
    receipts,
    company.defaultCurrency,
    company.exchangeRatesPerUsd
  );
  const today = new Date().toISOString().slice(0, 10);

  let y = drawCompanyHeader(
    doc,
    company,
    'Client Account Statement',
    `STMT-${today}`,
    [
      { label: 'Client Account', value: client.name },
      { label: 'Statement Date', value: today },
      { label: 'Base Currency', value: company.defaultCurrency },
    ]
  );

  // Client Details + Balance Summary
  doc.setFillColor(...SURFACE_SUBTLE);
  doc.setDrawColor(...LINE_HAIRLINE);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 29, 1.5, 1.5, 'FD');
  doc.setFillColor(...ACCENT_CYAN);
  doc.rect(MARGIN_X, y, 1.4, 29, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK_DARK);
  doc.text(client.name, MARGIN_X + 5, y + 7.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK_MUTED);
  doc.text(
    `Contact: ${client.contactPerson} · ${client.phone}`,
    MARGIN_X + 5,
    y + 12.8
  );
  doc.text(`Email: ${client.email}`, MARGIN_X + 5, y + 17.8);
  const addr = doc.splitTextToSize(
    `${client.billingAddress}${client.tin ? ` · TIN: ${client.tin}` : ''}`,
    CONTENT_W * 0.48
  );
  doc.text(addr[0] ?? '', MARGIN_X + 5, y + 22.8);

  // Totals right
  const rx = PAGE_W - MARGIN_X - 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...INK_LIGHT);
  doc.text(`Total Billed (${company.defaultCurrency}):`, rx - 46, y + 8, {
    align: 'right',
  });
  doc.text(`Total Paid (${company.defaultCurrency}):`, rx - 46, y + 14.5, {
    align: 'right',
  });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...INK_DARK);
  doc.text(`Net Balance (${company.defaultCurrency}):`, rx - 46, y + 22.2, {
    align: 'right',
  });

  doc.setFont('courier', 'bold');
  doc.text(
    formatCurrency(ledger.baseCurrencyBilled, company.defaultCurrency),
    rx,
    y + 8,
    { align: 'right' }
  );
  doc.setTextColor(...ACCENT_EMERALD);
  doc.text(
    formatCurrency(ledger.baseCurrencyPaid, company.defaultCurrency),
    rx,
    y + 14.5,
    { align: 'right' }
  );
  doc.setTextColor(
    ...(ledger.baseCurrencyBalanceDue > 0 ? ACCENT_AMBER : ACCENT_EMERALD)
  );
  doc.text(
    formatCurrency(ledger.baseCurrencyBalanceDue, company.defaultCurrency),
    rx,
    y + 22.2,
    { align: 'right' }
  );

  y += 36;
  y = drawSectionHeading(doc, y, 'Chronological Account Activity');

  const drawStmtHeader = (currY: number): number => {
    doc.setFillColor(...INK_DARK);
    doc.rect(MARGIN_X, currY, CONTENT_W, 8, 'F');
    drawTableHeaderRule(doc, currY + 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('DATE', MARGIN_X + 3, currY + 5.2);
    doc.text('TYPE', MARGIN_X + 26, currY + 5.2);
    doc.text('REFERENCE', MARGIN_X + 46, currY + 5.2);
    doc.text('DESCRIPTION', MARGIN_X + 78, currY + 5.2);
    doc.text('BILLED', MARGIN_X + 148, currY + 5.2, { align: 'right' });
    doc.text('CREDITED', PAGE_W - MARGIN_X - 3, currY + 5.2, { align: 'right' });
    return currY + 8;
  };

  y = drawStmtHeader(y);

  if (ledger.transactions.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK_MUTED);
    doc.text(
      'No finalized invoices or receipts recorded for this account yet.',
      MARGIN_X + 3,
      y + 8
    );
    return;
  }

  ledger.transactions.forEach((tx, idx) => {
    const descLines = doc.splitTextToSize(tx.description, 52);
    const rowH = Math.max(8.8, descLines.length * 4 + 4.2);

    if (y + rowH > FOOTER_Y - 12) {
      doc.addPage();
      y = drawContinuationHeader(
        doc,
        company,
        `Client Statement — ${client.name}`
      );
      y = drawStmtHeader(y);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(...SURFACE_SUBTLE);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(...LINE_HAIRLINE);
    doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...INK_MUTED);
    doc.text(tx.date, MARGIN_X + 3, y + 5.4);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(tx.type === 'INVOICE' ? INK_DARK : ACCENT_EMERALD));
    doc.text(tx.type, MARGIN_X + 26, y + 5.4);

    doc.setFont('courier', 'normal');
    doc.setTextColor(...INK_DARK);
    doc.text(tx.reference, MARGIN_X + 46, y + 5.4);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...INK_MUTED);
    doc.text(descLines, MARGIN_X + 78, y + 5.4);

    doc.setFont('courier', 'bold');
    doc.setTextColor(...INK_DARK);
    doc.text(
      tx.debit > 0 ? formatCurrency(tx.debit, tx.currency) : '—',
      MARGIN_X + 148,
      y + 5.4,
      { align: 'right' }
    );
    doc.setTextColor(...(tx.credit > 0 ? ACCENT_EMERALD : INK_LIGHT));
    doc.text(
      tx.credit > 0 ? formatCurrency(tx.credit, tx.currency) : '—',
      PAGE_W - MARGIN_X - 3,
      y + 5.4,
      { align: 'right' }
    );

    y += rowH;
  });
}

function renderCompanyDataPdf(doc: jsPDF, db: AppDatabase): void {
  const { company, catalog, clients, invoices, receipts } = db;
  const today = new Date().toISOString().slice(0, 10);

  let y = drawCompanyHeader(doc, company, 'Company Data Sheet', `CORP-${today}`, [
    { label: 'Prepared', value: today },
    { label: 'Default Currency', value: company.defaultCurrency },
    { label: 'Active Clients', value: String(clients.length) },
  ]);

  // 3 Executive KPI Cards
  const cardW = (CONTENT_W - 8) / 3;
  const compKpis = [
    { label: 'CATALOG MODELS', val: String(catalog.length), color: ACCENT_CYAN },
    { label: 'CLIENT ACCOUNTS', val: String(clients.length), color: INK_DARK },
    {
      label: 'DOCS ISSUED (INV / RCT)',
      val: `${invoices.length} / ${receipts.length}`,
      color: ACCENT_EMERALD,
    },
  ];
  compKpis.forEach((k, idx) => {
    const cx = MARGIN_X + idx * (cardW + 4);
    doc.setFillColor(...SURFACE_SUBTLE);
    doc.setDrawColor(...LINE_HAIRLINE);
    doc.roundedRect(cx, y, cardW, 17.5, 1.4, 1.4, 'FD');
    doc.setFillColor(...k.color);
    doc.rect(cx, y, cardW, 1.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...INK_LIGHT);
    doc.text(k.label, cx + 4, y + 6);
    doc.setFont('courier', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...k.color);
    doc.text(k.val, cx + 4, y + 13.5);
  });

  y += 24;
  y = drawSectionHeading(
    doc,
    y,
    'Official Corporate Identity & Contact Records'
  );
  const identityRows: Array<[string, string]> = [
    ['Legal / Brand Name', company.businessName],
    ['Operating Focus', company.tagline],
    ['Official Website', company.website],
    ['Phone / WhatsApp', company.phone],
    ['Email Address', company.email],
    ['Headquarters Location', company.location],
    ...(company.tinNumber.trim()
      ? [
          [
            'Tax Identification (TIN)',
            company.tinNumber.trim(),
          ] as [string, string],
        ]
      : []),
    ...(company.registrationNumber.trim()
      ? [
          [
            'Registration Number',
            company.registrationNumber.trim(),
          ] as [string, string],
        ]
      : []),
  ];

  identityRows.forEach(([k, v], i) => {
    const valLines = doc.splitTextToSize(v || '—', CONTENT_W - 62);
    const rowH = Math.max(7.8, valLines.length * 4 + 3.6);
    y = ensureSpace(doc, y, rowH, company, 'Company Data Sheet');
    if (i % 2 === 0) {
      doc.setFillColor(...SURFACE_SUBTLE);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(...LINE_HAIRLINE);
    doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...INK_MUTED);
    doc.text(k, MARGIN_X + 3, y + 5.2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...INK_DARK);
    doc.text(valLines, MARGIN_X + 58, y + 5.2);
    y += rowH;
  });

  y += 8;
  y = ensureSpace(doc, y, 28, company, 'Company Data Sheet');
  y = drawSectionHeading(doc, y, 'Payment & Settlement Channels');
  const paymentRows: Array<[string, string]> = [
    ...(company.paymentOptions.length === 0
      ? [
          [
            'Settlement Options',
            'No payment options configured yet',
          ] as [string, string],
        ]
      : company.paymentOptions.map((opt): [string, string] => [
          `${opt.label || 'Payment Option'}${!opt.enabled ? ' (Hidden)' : ''}`,
          opt.details || '—',
        ])),
    [
      'Accepted Payment Methods',
      company.paymentMethods.length > 0 ? company.paymentMethods.join(', ') : '—',
    ],
    [
      'FX Reference (per 1 USD)',
      `1 USD = ${company.exchangeRatesPerUsd.UGX} UGX  ·  ${company.exchangeRatesPerUsd.ZAR} ZAR`,
    ],
  ];

  paymentRows.forEach(([k, v], i) => {
    const valLines = doc.splitTextToSize(v, CONTENT_W - 62);
    const rowH = Math.max(7.8, valLines.length * 4.1 + 3.6);
    y = ensureSpace(doc, y, rowH, company, 'Company Data Sheet');
    if (i % 2 === 0) {
      doc.setFillColor(...SURFACE_SUBTLE);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(...LINE_HAIRLINE);
    doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...INK_MUTED);
    doc.text(k, MARGIN_X + 3, y + 5.2);
    doc.setFont('courier', 'normal');
    doc.setTextColor(...INK_DARK);
    doc.text(valLines, MARGIN_X + 58, y + 5.2);
    y += rowH;
  });

  y += 9;
  y = ensureSpace(doc, y, 30, company, 'Company Data Sheet');
  y = drawSectionHeading(
    doc,
    y,
    'Mac Computers, AI-Ready Laptops & Services Catalog'
  );

  if (catalog.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK_MUTED);
    doc.text('No rate card items configured yet.', MARGIN_X, y + 4);
    y += 10;
  } else {
    const drawCatalogHeader = (currY: number): number => {
      doc.setFillColor(...INK_DARK);
      doc.rect(MARGIN_X, currY, CONTENT_W, 7.8, 'F');
      drawTableHeaderRule(doc, currY + 7.8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(255, 255, 255);
      doc.text('SKU', MARGIN_X + 3, currY + 5.1);
      doc.text('HARDWARE / SERVICE ITEM', MARGIN_X + 26, currY + 5.1);
      doc.text('CATEGORY', MARGIN_X + 114, currY + 5.1);
      doc.text('RATE', PAGE_W - MARGIN_X - 3, currY + 5.1, { align: 'right' });
      return currY + 7.8;
    };

    y = drawCatalogHeader(y);

    catalog.forEach((cat, idx) => {
      const nameLines = doc.splitTextToSize(cat.name || 'Hardware Model', 83);
      const specParts = [
        cat.specs?.trim() || '',
        cat.warranty?.trim() ? `Warranty: ${cat.warranty.trim()}` : '',
      ].filter(Boolean);
      const specLines = specParts.length
        ? doc.splitTextToSize(specParts.join(' · '), 83)
        : [];
      const rowH = Math.max(
        9.2,
        nameLines.length * 4 + specLines.length * 3.6 + 4.8
      );

      if (y + rowH > FOOTER_Y - 12) {
        doc.addPage();
        y = drawContinuationHeader(doc, company, 'Company Data — Rate Card');
        y = drawCatalogHeader(y);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(...SURFACE_SUBTLE);
        doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
      }
      doc.setDrawColor(...LINE_HAIRLINE);
      doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);

      doc.setFont('courier', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...INK_LIGHT);
      doc.text(cat.sku, MARGIN_X + 3, y + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...INK_DARK);
      doc.text(nameLines, MARGIN_X + 26, y + 5.2);

      if (specLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.3);
        doc.setTextColor(...INK_MUTED);
        doc.text(specLines, MARGIN_X + 26, y + 5.2 + nameLines.length * 4);
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...INK_MUTED);
      doc.text(formatCatalogCategoryLabel(cat.category), MARGIN_X + 114, y + 5.5);

      doc.setFont('courier', 'bold');
      doc.setFontSize(8.1);
      doc.setTextColor(...INK_DARK);
      doc.text(
        formatCurrency(cat.unitPrice, cat.defaultCurrency),
        PAGE_W - MARGIN_X - 3,
        y + 5.5,
        { align: 'right' }
      );
      y += rowH;
    });
  }
}

function renderLedgerReportPdf(
  doc: jsPDF,
  db: AppDatabase,
  options: {
    startDate?: string;
    endDate?: string;
    currencyFilter?: CurrencyCode | 'ALL';
  }
): void {
  const { company, clients, invoices, receipts } = db;
  const baseCurr =
    options.currencyFilter && options.currencyFilter !== 'ALL'
      ? options.currencyFilter
      : company.defaultCurrency;

  const clientMap = new Map(clients.map((c) => [c.id, c.name]));

  const filteredInvoices = invoices.filter((inv) => {
    if (
      options.currencyFilter &&
      options.currencyFilter !== 'ALL' &&
      inv.currency !== options.currencyFilter
    ) {
      return false;
    }
    if (options.startDate && inv.issueDate < options.startDate) return false;
    if (options.endDate && inv.issueDate > options.endDate) return false;
    return true;
  });

  const filteredReceipts = receipts.filter((rct) => {
    if (
      options.currencyFilter &&
      options.currencyFilter !== 'ALL' &&
      rct.currency !== options.currencyFilter
    ) {
      return false;
    }
    if (options.startDate && rct.paymentDate < options.startDate) return false;
    if (options.endDate && rct.paymentDate > options.endDate) return false;
    return true;
  });

  const ledgerSummary = computeDashboardSummary(
    filteredInvoices,
    filteredReceipts,
    baseCurr,
    company.exchangeRatesPerUsd
  );
  const totalBilledBase = ledgerSummary.totalBilled;
  const totalCollectedBase = ledgerSummary.totalCollected;
  const totalOutstandingBase = ledgerSummary.totalOutstanding;
  const collectionRatio =
    totalBilledBase > 0
      ? Math.min(100, Math.round((totalCollectedBase / totalBilledBase) * 100))
      : 0;

  const periodLabel =
    options.startDate || options.endDate
      ? `${options.startDate || 'Start'} to ${options.endDate || 'Present'}`
      : 'All Recorded Periods';

  let y = drawCompanyHeader(
    doc,
    company,
    'Financial Ledger Report',
    `LDG-${new Date().toISOString().slice(0, 10)}`,
    [
      { label: 'Scope', value: periodLabel },
      { label: 'Reporting Currency', value: baseCurr },
      {
        label: 'Records',
        value: `${filteredInvoices.length} Inv / ${filteredReceipts.length} Rct`,
      },
    ]
  );

  // 3 KPI Summary Boxes with top accent bars
  const cardW = (CONTENT_W - 8) / 3;
  const kpis = [
    {
      label: `TOTAL BILLED (${baseCurr})`,
      val: formatCurrency(totalBilledBase, baseCurr),
      sub: `${filteredInvoices.length} invoice${filteredInvoices.length === 1 ? '' : 's'}`,
      color: ACCENT_CYAN,
      valColor: INK_DARK,
    },
    {
      label: `COLLECTED (${baseCurr})`,
      val: formatCurrency(totalCollectedBase, baseCurr),
      sub: `${collectionRatio}% collection rate`,
      color: ACCENT_EMERALD,
      valColor: ACCENT_EMERALD,
    },
    {
      label: `OUTSTANDING (${baseCurr})`,
      val: formatCurrency(totalOutstandingBase, baseCurr),
      sub: `${filteredReceipts.length} receipt${filteredReceipts.length === 1 ? '' : 's'} recorded`,
      color: ACCENT_AMBER,
      valColor: ACCENT_AMBER,
    },
  ];

  kpis.forEach((k, idx) => {
    const cx = MARGIN_X + idx * (cardW + 4);
    doc.setFillColor(...SURFACE_SUBTLE);
    doc.setDrawColor(...LINE_HAIRLINE);
    doc.roundedRect(cx, y, cardW, 22, 1.5, 1.5, 'FD');
    doc.setFillColor(...k.color);
    doc.rect(cx, y, cardW, 1.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...INK_LIGHT);
    doc.text(k.label, cx + 4, y + 6.5);
    doc.setFont('courier', 'bold');
    const valFontSize =
      k.val.length > 15 ? 8.3 : k.val.length > 12 ? 9.5 : 10.8;
    doc.setFontSize(valFontSize);
    doc.setTextColor(...k.valColor);
    doc.text(k.val, cx + 4, y + 13.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...INK_MUTED);
    doc.text(k.sub, cx + 4, y + 19.2);
  });

  y += 28.5;
  y = drawSectionHeading(doc, y, 'Invoices Register');

  const drawInvRegisterHeader = (currY: number): number => {
    doc.setFillColor(...INK_DARK);
    doc.rect(MARGIN_X, currY, CONTENT_W, 7.8, 'F');
    drawTableHeaderRule(doc, currY + 7.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(255, 255, 255);
    doc.text('INVOICE #', MARGIN_X + 3, currY + 5.1);
    doc.text('DATE', MARGIN_X + 34, currY + 5.1);
    doc.text('CLIENT', MARGIN_X + 58, currY + 5.1);
    doc.text('STATUS', MARGIN_X + 114, currY + 5.1);
    doc.text('TOTAL', MARGIN_X + 148, currY + 5.1, { align: 'right' });
    doc.text('BALANCE', PAGE_W - MARGIN_X - 3, currY + 5.1, { align: 'right' });
    return currY + 7.8;
  };

  y = drawInvRegisterHeader(y);

  if (filteredInvoices.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK_MUTED);
    doc.text('No invoices recorded in the selected scope.', MARGIN_X + 3, y + 6);
    y += 10;
  } else {
    filteredInvoices.forEach((inv, idx) => {
      if (y + 8.2 > FOOTER_Y - 12) {
        doc.addPage();
        y = drawContinuationHeader(
          doc,
          company,
          'Financial Ledger Report — Invoices'
        );
        y = drawInvRegisterHeader(y);
      }
      const t = calculateInvoiceTotals(inv.lineItems, inv.amountPaid, inv.currency);
      const st = getStatusColors(inv.status);
      if (idx % 2 === 1) {
        doc.setFillColor(...SURFACE_SUBTLE);
        doc.rect(MARGIN_X, y, CONTENT_W, 8.2, 'F');
      }
      doc.setDrawColor(...LINE_HAIRLINE);
      doc.line(MARGIN_X, y + 8.2, PAGE_W - MARGIN_X, y + 8.2);

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...INK_DARK);
      doc.text(inv.invoiceNumber, MARGIN_X + 3, y + 5.3);

      doc.setFont('courier', 'normal');
      doc.setTextColor(...INK_MUTED);
      doc.text(inv.issueDate, MARGIN_X + 34, y + 5.3);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...INK_DARK);
      const cName = (clientMap.get(inv.clientId) ?? 'Client').slice(0, 28);
      doc.text(cName, MARGIN_X + 58, y + 5.3);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...st.text);
      doc.text(inv.status.replace('_', ' '), MARGIN_X + 114, y + 5.3);

      doc.setFont('courier', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...INK_DARK);
      doc.text(formatCurrency(t.grandTotal, inv.currency), MARGIN_X + 148, y + 5.3, {
        align: 'right',
      });
      doc.setFont('courier', 'bold');
      doc.setTextColor(...(t.balanceDue > 0 ? ACCENT_AMBER : ACCENT_EMERALD));
      doc.text(
        formatCurrency(t.balanceDue, inv.currency),
        PAGE_W - MARGIN_X - 3,
        y + 5.3,
        { align: 'right' }
      );
      y += 8.2;
    });
  }

  y += 9;
  y = ensureSpace(doc, y, 25, company, 'Financial Ledger Report — Receipts');
  y = drawSectionHeading(doc, y, 'Official Receipts Register');

  const drawRctRegisterHeader = (currY: number): number => {
    doc.setFillColor(...INK_DARK);
    doc.rect(MARGIN_X, currY, CONTENT_W, 7.8, 'F');
    drawTableHeaderRule(doc, currY + 7.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(255, 255, 255);
    doc.text('RECEIPT #', MARGIN_X + 3, currY + 5.1);
    doc.text('DATE', MARGIN_X + 34, currY + 5.1);
    doc.text('CLIENT', MARGIN_X + 58, currY + 5.1);
    doc.text('METHOD / REF', MARGIN_X + 108, currY + 5.1);
    doc.text('AMOUNT', PAGE_W - MARGIN_X - 3, currY + 5.1, { align: 'right' });
    return currY + 7.8;
  };

  y = drawRctRegisterHeader(y);

  if (filteredReceipts.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK_MUTED);
    doc.text(
      'No payment receipts recorded in the selected scope.',
      MARGIN_X + 3,
      y + 6
    );
    y += 10;
  } else {
    filteredReceipts.forEach((rct, idx) => {
      if (y + 8.2 > FOOTER_Y - 12) {
        doc.addPage();
        y = drawContinuationHeader(
          doc,
          company,
          'Financial Ledger Report — Receipts'
        );
        y = drawRctRegisterHeader(y);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(...SURFACE_SUBTLE);
        doc.rect(MARGIN_X, y, CONTENT_W, 8.2, 'F');
      }
      doc.setDrawColor(...LINE_HAIRLINE);
      doc.line(MARGIN_X, y + 8.2, PAGE_W - MARGIN_X, y + 8.2);

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...INK_DARK);
      doc.text(rct.receiptNumber, MARGIN_X + 3, y + 5.3);

      doc.setFont('courier', 'normal');
      doc.setTextColor(...INK_MUTED);
      doc.text(rct.paymentDate, MARGIN_X + 34, y + 5.3);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...INK_DARK);
      doc.text(
        (clientMap.get(rct.clientId) ?? 'Client').slice(0, 24),
        MARGIN_X + 58,
        y + 5.3
      );

      doc.setFontSize(7.4);
      doc.setTextColor(...INK_MUTED);
      doc.text(
        `${formatPaymentMethodLabel(rct.paymentMethod)}${
          rct.referenceId ? ` · ${rct.referenceId}` : ''
        }`.slice(0, 32),
        MARGIN_X + 108,
        y + 5.3
      );

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(
        ...(rct.status === 'REFUNDED' ? ACCENT_RED : ACCENT_EMERALD)
      );
      doc.text(
        formatCurrency(rct.amount, rct.currency),
        PAGE_W - MARGIN_X - 3,
        y + 5.3,
        {
          align: 'right',
        }
      );
      y += 8.2;
    });
  }
}

function buildPdfDocument(
  target: PdfPreviewTarget,
  db: AppDatabase
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  switch (target.type) {
    case 'invoice': {
      const invoice = db.invoices.find((i) => i.id === target.invoiceId);
      if (invoice) renderInvoicePdf(doc, db, invoice);
      break;
    }
    case 'receipt': {
      const receipt = db.receipts.find((r) => r.id === target.receiptId);
      if (receipt) renderReceiptPdf(doc, db, receipt);
      break;
    }
    case 'client-statement': {
      const client = db.clients.find((c) => c.id === target.clientId);
      if (client) renderClientStatementPdf(doc, db, client);
      break;
    }
    case 'company-data': {
      renderCompanyDataPdf(doc, db);
      break;
    }
    case 'ledger-report': {
      renderLedgerReportPdf(doc, db, {
        startDate: target.startDate,
        endDate: target.endDate,
        currencyFilter: target.currencyFilter,
      });
      break;
    }
  }

  finalizeFooters(doc, db.company);
  const filename = getPdfFilename(target, db);
  return { doc, filename };
}

export function generatePdfBlob(
  target: PdfPreviewTarget,
  db: AppDatabase
): { blob: Blob; filename: string } {
  const { doc, filename } = buildPdfDocument(target, db);
  const blob = doc.output('blob');
  return { blob, filename };
}

export async function generatePdfBlobAsync(
  target: PdfPreviewTarget,
  db: AppDatabase
): Promise<{ blob: Blob; filename: string }> {
  await preloadMuddeLogo();
  return generatePdfBlob(target, db);
}

export function generateAndDownloadPdf(
  target: PdfPreviewTarget,
  db: AppDatabase
): string {
  const { doc, filename } = buildPdfDocument(target, db);
  doc.save(filename);
  return filename;
}

export async function generateAndDownloadPdfAsync(
  target: PdfPreviewTarget,
  db: AppDatabase
): Promise<string> {
  await preloadMuddeLogo();
  return generateAndDownloadPdf(target, db);
}
