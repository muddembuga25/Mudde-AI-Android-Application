import {
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  Printer,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AppDatabase,
  CurrencyCode,
  PdfPreviewTarget,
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
} from '../utils/billingMath';
import {
  findExistingDrivePdf,
  getCachedDriveAccessToken,
  getCachedDriveUser,
  initGoogleDriveAuth,
  MUDDE_DRIVE_FOLDER_NAME,
  signInWithGoogleDrive,
  uploadPdfToGoogleDrive,
  type DriveUploadResult,
} from '../utils/googleDrive';
import {
  downloadPdfFile,
  sharePdfFile,
  type PdfShareOutcome,
} from '../utils/pdfActions';
import {
  generatePdfBlobAsync,
  getPdfFilename,
  preloadMuddeLogo,
} from '../utils/pdfGenerator';
import { BrandLogo } from './BrandLogo';
import { GoogleSignInButton } from './GoogleSignInButton';

interface PdfPreviewModalProps {
  target: PdfPreviewTarget;
  db: AppDatabase;
  onClose: () => void;
  onDownloaded: (filename: string) => void;
  onShared?: (filename: string) => void;
  onSavedToDrive?: (filename: string) => void;
}

export function PdfPreviewModal({
  target,
  db,
  onClose,
  onDownloaded,
  onShared,
  onSavedToDrive,
}: PdfPreviewModalProps) {
  const [compactZoom, setCompactZoom] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareFallback, setShareFallback] = useState<PdfShareOutcome | null>(null);

  const [driveToken, setDriveToken] = useState<string | null>(() =>
    getCachedDriveAccessToken()
  );
  const [driveEmail, setDriveEmail] = useState<string | null>(
    () => getCachedDriveUser()?.email ?? null
  );
  const [showDriveConnectBar, setShowDriveConnectBar] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveResult, setDriveResult] = useState<DriveUploadResult | null>(null);
  const [pendingOverwriteId, setPendingOverwriteId] = useState<string | null>(null);

  const { company } = db;
  const filename = getPdfFilename(target, db);

  useEffect(() => {
    preloadMuddeLogo();
    const unsub = initGoogleDriveAuth(
      (user, token) => {
        setDriveToken(token);
        setDriveEmail(user.email ?? user.displayName ?? 'Google Account');
      },
      () => {
        setDriveToken(null);
      }
    );
    return unsub;
  }, []);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await downloadPdfFile(target, db);
      onDownloaded(res.locationLabel || res.filename);
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    setShareFallback(null);
    try {
      const outcome = await sharePdfFile(target, db);
      if (outcome.mode === 'whatsapp-fallback') {
        setShareFallback(outcome);
        onDownloaded(outcome.filename);
      } else {
        onShared?.(outcome.filename);
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const res = await downloadPdfFile(target, db);
        onDownloaded(res.filename);
      }
    } finally {
      setSharing(false);
    }
  };

  const executeDriveUpload = async (
    tokenToUse: string,
    overwriteFileId?: string
  ) => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const { blob, filename: pdfName } = await generatePdfBlobAsync(target, db);
      if (!overwriteFileId) {
        const existing = await findExistingDrivePdf(tokenToUse, pdfName);
        if (existing) {
          setPendingOverwriteId(existing.id);
          setDriveBusy(false);
          return;
        }
      }
      const result = await uploadPdfToGoogleDrive(blob, pdfName, tokenToUse, {
        overwriteFileId,
      });
      setPendingOverwriteId(null);
      setDriveResult(result);
      setShowDriveConnectBar(false);
      onSavedToDrive?.(result.name);
    } catch (err) {
      const msg = (err as Error)?.message || 'Failed to save PDF to Google Drive.';
      if (msg === 'AUTH_EXPIRED') {
        setDriveToken(null);
        setShowDriveConnectBar(true);
        setDriveError('Google Drive session expired. Please sign in again.');
      } else {
        setDriveError(msg);
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleSaveToDriveClick = async () => {
    setDriveError(null);
    setDriveResult(null);
    const activeToken = driveToken || getCachedDriveAccessToken();
    if (!activeToken) {
      setShowDriveConnectBar(true);
      return;
    }
    await executeDriveUpload(activeToken);
  };

  const handleGoogleAuthorizeAndUpload = async () => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const { user, accessToken } = await signInWithGoogleDrive();
      setDriveToken(accessToken);
      setDriveEmail(user.email ?? user.displayName ?? 'Google Account');
      await executeDriveUpload(accessToken);
    } catch (err) {
      setDriveBusy(false);
      setDriveError(
        (err as Error)?.message ||
          'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.'
      );
    }
  };

  const getStatusBadgeClasses = (status: string) => {
    switch (status) {
      case 'PAID':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'OVERDUE':
      case 'REFUNDED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'PARTIALLY_PAID':
      case 'DEPOSIT':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'SENT':
        return 'bg-sky-50 text-[#0052CC] border-sky-200';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  const renderPaperHeader = (
    docLabel: string,
    docRef: string,
    meta: Array<{ label: string; value: string }>
  ) => (
    <div className="pb-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div className="space-y-2">
        <BrandLogo
          variant="horizontal"
          surface="light"
          alt={company.businessName}
          className="h-12 w-auto"
        />
        <div>
          {company.businessName.trim().toLowerCase() !== 'mudde ai' && (
            <h3 className="text-lg font-bold tracking-tight text-[#021033]">
              {company.businessName}
            </h3>
          )}
          <p className="text-xs text-slate-600">{company.location}</p>
          <p className="text-xs text-slate-600 mt-0.5">
            {company.website} · {company.email} · {company.phone}
          </p>
          {(company.tinNumber.trim() || company.registrationNumber.trim()) && (
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              {[
                company.tinNumber.trim() ? `TIN: ${company.tinNumber.trim()}` : '',
                company.registrationNumber.trim()
                  ? `Reg: ${company.registrationNumber.trim()}`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>
      </div>

      <div className="sm:text-right shrink-0">
        <span className="inline-block rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-[#0052CC]">
          {docLabel}
        </span>
        <div className="mt-1.5 font-mono text-lg font-bold text-[#021033]">{docRef}</div>
        <div className="mt-2 space-y-0.5 text-xs">
          {meta.map((m) => (
            <div key={m.label} className="flex sm:justify-end gap-2">
              <span className="text-slate-500">{m.label}:</span>
              <span className="font-mono font-semibold text-[#021033]">{m.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderPaperContent = () => {
    if (target.type === 'invoice') {
      const invoice = db.invoices.find((i) => i.id === target.invoiceId);
      if (!invoice) return <p className="text-sm text-slate-600">Invoice not found.</p>;
      const client = db.clients.find((c) => c.id === invoice.clientId);
      const totals = calculateInvoiceTotals(
        invoice.lineItems,
        invoice.amountPaid,
        invoice.currency
      );

      return (
        <div className="space-y-6">
          {renderPaperHeader('Invoice', invoice.invoiceNumber, [
            { label: 'Issue Date', value: invoice.issueDate },
            { label: 'Due Date', value: invoice.dueDate },
            { label: 'Status', value: invoice.status.replace('_', ' ') },
          ])}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-md border border-slate-200 border-l-4 border-l-[#0066CC] bg-slate-50 p-4 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC]">
                Bill To
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">
                {client?.name ?? 'Client Account'}
              </div>
              {client && (
                <div className="mt-1 space-y-0.5 text-slate-600">
                  <div>
                    Attn: {client.contactPerson} · {client.phone}
                  </div>
                  <div>{client.email}</div>
                  <div>
                    {client.billingAddress}
                    {client.tin ? ` · TIN: ${client.tin}` : ''}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5 sm:border-l sm:border-slate-200 sm:pl-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC]">
                  Document Summary
                </span>
                <span
                  className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getStatusBadgeClasses(
                    invoice.status
                  )}`}
                >
                  {invoice.status.replace('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Currency</span>
                <span className="font-mono font-semibold text-slate-900">
                  {invoice.currency}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Invoice Total</span>
                <span className="font-mono text-slate-900 tabular-nums">
                  {formatCurrency(totals.grandTotal, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Payments Credited</span>
                <span className="font-mono text-emerald-700 tabular-nums">
                  {formatCurrency(totals.amountPaid, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 font-bold">
                <span className="text-slate-900">Balance Due</span>
                <span
                  className={`font-mono tabular-nums ${
                    totals.balanceDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {formatCurrency(totals.balanceDue, invoice.currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#021033] text-white text-[10px] uppercase tracking-wider border-b-2 border-[#0099FF]">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Hardware / Item Description</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Unit Price</th>
                  <th className="py-2.5 px-3 text-right">Disc / Tax</th>
                  <th className="py-2.5 px-3 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invoice.lineItems.map((item, idx) => {
                  const calc = calculateLineItemTotals(item, invoice.currency);
                  const details = formatLineItemDetails(item);
                  return (
                    <tr key={item.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                      <td className="py-2.5 px-3 font-mono text-slate-500">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{item.description}</div>
                        {details && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{details}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatCurrency(item.unitPrice, invoice.currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {item.discountPercent}% / {item.taxPercent}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(calc.lineTotal, invoice.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 text-xs">
            <div className="rounded-md border border-slate-200 border-l-4 border-l-[#0066CC] bg-slate-50 p-4 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC] mb-1.5">
                Payment Instructions
              </div>
              {company.paymentOptions.filter((o) => o.enabled).length === 0 ? (
                <div className="text-slate-600">
                  No payment instructions configured yet. Contact {company.email} or{' '}
                  {company.phone}.
                </div>
              ) : (
                company.paymentOptions
                  .filter((o) => o.enabled)
                  .map((opt) => (
                    <div key={opt.id} className="text-slate-700 leading-snug">
                      {opt.label && (
                        <span className="font-semibold text-slate-900">{opt.label}: </span>
                      )}
                      <span className="font-mono text-slate-800">{opt.details}</span>
                    </div>
                  ))
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.subtotal, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discounts</span>
                <span className="font-mono tabular-nums">
                  -{formatCurrency(totals.totalDiscount, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax / VAT</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.totalTax, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900 text-sm">
                <span>Invoice Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.grandTotal, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Payments Credited</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.amountPaid, invoice.currency)}
                </span>
              </div>
              <div
                className={`mt-2 flex justify-between rounded border px-3 py-2 font-bold text-sm ${
                  totals.balanceDue > 0
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                }`}
              >
                <span className="text-slate-900">Balance Due</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.balanceDue, invoice.currency)}
                </span>
              </div>
            </div>
          </div>

          {(invoice.notes || invoice.terms) && (
            <div className="border-t border-slate-200 pt-4 space-y-2 text-xs text-slate-600">
              {invoice.notes && (
                <div>
                  <span className="font-bold text-[#0066CC] uppercase text-[10px]">Notes: </span>
                  {invoice.notes}
                </div>
              )}
              {invoice.terms && (
                <div>
                  <span className="font-bold text-[#0066CC] uppercase text-[10px]">
                    Terms & Conditions:{' '}
                  </span>
                  {invoice.terms}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    if (target.type === 'receipt') {
      const receipt = db.receipts.find((r) => r.id === target.receiptId);
      if (!receipt) return <p className="text-sm text-slate-600">Receipt not found.</p>;
      const client = db.clients.find((c) => c.id === receipt.clientId);
      const linkedInv = receipt.invoiceId
        ? db.invoices.find((i) => i.id === receipt.invoiceId)
        : undefined;
      const invTotals = linkedInv
        ? calculateInvoiceTotals(
            linkedInv.lineItems,
            linkedInv.amountPaid,
            linkedInv.currency
          )
        : null;

      const stampStyle =
        receipt.status === 'REFUNDED'
          ? 'border-rose-600 bg-rose-50 text-rose-700'
          : receipt.status === 'DEPOSIT'
            ? 'border-amber-600 bg-amber-50 text-amber-700'
            : 'border-emerald-600 bg-emerald-50 text-emerald-700';

      const stripeBorder =
        receipt.status === 'REFUNDED'
          ? 'border-l-rose-600'
          : receipt.status === 'DEPOSIT'
            ? 'border-l-amber-600'
            : 'border-l-emerald-600';

      const stampLabel =
        receipt.status === 'REFUNDED'
          ? 'PAYMENT REFUNDED'
          : receipt.status === 'DEPOSIT'
            ? 'OFFICIAL RECEIPT — PARTIAL DEPOSIT RECORDED'
            : 'OFFICIAL RECEIPT — PAYMENT CONFIRMED';

      const receiptItems = receipt.lineItems ?? [];
      const receiptItemTotals =
        receiptItems.length > 0
          ? calculateInvoiceTotals(receiptItems, receipt.amount, receipt.currency)
          : null;

      return (
        <div className="space-y-6">
          {renderPaperHeader('Official Receipt', receipt.receiptNumber, [
            { label: 'Payment Date', value: receipt.paymentDate },
            { label: 'Method', value: formatPaymentMethodLabel(receipt.paymentMethod) },
            { label: 'Status', value: receipt.status },
          ])}

          <div
            className={`rounded-md border-2 px-4 py-3 text-center text-xs font-bold tracking-wider uppercase ${stampStyle}`}
          >
            {stampLabel}
          </div>

          <div
            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-md border border-slate-200 border-l-4 ${stripeBorder} bg-slate-50 p-5`}
          >
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Amount Received
              </div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(receipt.amount, receipt.currency)}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Transaction Reference
              </div>
              <div className="mt-1 font-mono text-base font-bold text-[#0066CC]">
                {receipt.referenceId || receipt.receiptNumber}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {formatPaymentMethodLabel(receipt.paymentMethod)} · {receipt.paymentDate}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC] mb-2">
              Payer & Allocation Details
            </div>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md text-xs">
              {[
                ['Received From', client?.name ?? 'Client'],
                ['Contact Person', client ? `${client.contactPerson} (${client.phone})` : '—'],
                ['Billing Address', client?.billingAddress || '—'],
                [
                  'Applied To Invoice',
                  linkedInv
                    ? linkedInv.invoiceNumber
                    : receiptItems.length > 0
                      ? 'Direct Sale Receipt (Itemized)'
                      : 'Standalone Account Receipt',
                ],
                ...(invTotals && linkedInv
                  ? [
                      [
                        'Invoice Grand Total',
                        formatCurrency(invTotals.grandTotal, linkedInv.currency),
                      ],
                      [
                        'Total Credited to Date',
                        formatCurrency(invTotals.amountPaid, linkedInv.currency),
                      ],
                      [
                        'Remaining Balance Due',
                        formatCurrency(invTotals.balanceDue, linkedInv.currency),
                      ],
                    ]
                  : []),
              ].map(([k, v], idx) => (
                <div
                  key={k}
                  className={`flex justify-between gap-4 px-4 py-2.5 ${
                    idx % 2 === 0 ? 'bg-slate-50/70' : ''
                  }`}
                >
                  <span className="font-semibold text-slate-600 shrink-0">{k}</span>
                  <span className="font-mono text-slate-900 text-right break-words">{v}</span>
                </div>
              ))}
            </div>
          </div>

          {receiptItems.length > 0 && receiptItemTotals && (
            <div className="space-y-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC]">
                Products &amp; Hardware Delivered ({receiptItems.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-[#021033] text-white text-[10px] uppercase tracking-wider border-b-2 border-[#0099FF]">
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Product / Specs / Serial</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Unit Price</th>
                      <th className="py-2 px-3 text-right">Disc / Tax</th>
                      <th className="py-2 px-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {receiptItems.map((item, idx) => {
                      const calc = calculateLineItemTotals(item, receipt.currency);
                      const details = formatLineItemDetails(item);
                      return (
                        <tr key={item.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                          <td className="py-2 px-3 font-mono text-slate-500">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{item.description}</div>
                            {details && (
                              <div className="text-[11px] text-slate-500 mt-0.5">{details}</div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                            {item.quantity}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {formatCurrency(item.unitPrice, receipt.currency)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {item.discountPercent}% / {item.taxPercent}%
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                            {formatCurrency(calc.lineTotal, receipt.currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <div className="w-full sm:w-72 rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(receiptItemTotals.subtotal, receipt.currency)}
                    </span>
                  </div>
                  {receiptItemTotals.totalDiscount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Discounts</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(receiptItemTotals.totalDiscount, receipt.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Tax / VAT</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(receiptItemTotals.totalTax, receipt.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900">
                    <span>Items Total</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(receiptItemTotals.grandTotal, receipt.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Amount Paid</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(receipt.amount, receipt.currency)}
                    </span>
                  </div>
                  {receiptItemTotals.balanceDue > 0.01 && (
                    <div className="flex justify-between border-t border-amber-200 pt-1 text-amber-700 font-bold">
                      <span>Remaining Balance</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(receiptItemTotals.balanceDue, receipt.currency)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {receipt.notes && (
            <div className="text-xs text-slate-600 border-t border-slate-200 pt-3">
              <span className="font-bold text-[#0066CC] uppercase text-[10px]">Remarks: </span>
              {receipt.notes}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 font-mono text-[10px] font-bold text-[#0052CC]">
              VERIFIED · MUDDE AI KAMPALA
            </span>
          </div>

          <div className="grid grid-cols-2 gap-12 pt-4 text-[11px] text-slate-500">
            <div className="border-t border-slate-300 pt-2">
              Issued by {company.businessName} Billing Desk
            </div>
            <div className="border-t border-slate-300 pt-2 text-right">
              Authorized Digital Verification
            </div>
          </div>
        </div>
      );
    }

    if (target.type === 'client-statement') {
      const client = db.clients.find((c) => c.id === target.clientId);
      if (!client) return <p className="text-sm text-slate-600">Client not found.</p>;
      const ledger = computeClientLedger(
        client.id,
        db.invoices,
        db.receipts,
        company.defaultCurrency,
        company.exchangeRatesPerUsd
      );
      const today = new Date().toISOString().slice(0, 10);

      return (
        <div className="space-y-6">
          {renderPaperHeader('Client Account Statement', `STMT-${today}`, [
            { label: 'Client', value: client.name },
            { label: 'Statement Date', value: today },
            { label: 'Base Currency', value: company.defaultCurrency },
          ])}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-md border border-slate-200 border-l-4 border-l-[#0066CC] bg-slate-50 p-4 text-xs">
            <div>
              <div className="font-bold text-sm text-slate-900">{client.name}</div>
              <div className="text-slate-600 mt-1">
                Contact: {client.contactPerson} · {client.phone}
              </div>
              <div className="text-slate-600">{client.email}</div>
              <div className="text-slate-600">
                {client.billingAddress}
                {client.tin ? ` · TIN: ${client.tin}` : ''}
              </div>
            </div>
            <div className="space-y-1 sm:text-right">
              <div className="flex sm:justify-end gap-4">
                <span className="text-slate-500">Total Billed ({company.defaultCurrency}):</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatCurrency(ledger.baseCurrencyBilled, company.defaultCurrency)}
                </span>
              </div>
              <div className="flex sm:justify-end gap-4">
                <span className="text-slate-500">Total Paid ({company.defaultCurrency}):</span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  {formatCurrency(ledger.baseCurrencyPaid, company.defaultCurrency)}
                </span>
              </div>
              <div className="flex sm:justify-end gap-4 pt-1 border-t border-slate-200">
                <span className="font-bold text-slate-900">Net Balance Due:</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    ledger.baseCurrencyBalanceDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {formatCurrency(ledger.baseCurrencyBalanceDue, company.defaultCurrency)}
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#021033] text-white text-[10px] uppercase tracking-wider border-b-2 border-[#0099FF]">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3 text-right">Billed</th>
                  <th className="py-2.5 px-3 text-right">Credited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {ledger.transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 px-3 text-center text-slate-500">
                      No finalized invoices or receipts recorded for this account yet.
                    </td>
                  </tr>
                ) : (
                  ledger.transactions.map((tx, idx) => (
                    <tr key={`${tx.type}-${tx.id}`} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                      <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td
                        className={`py-2 px-3 font-bold ${
                          tx.type === 'INVOICE' ? 'text-slate-900' : 'text-emerald-700'
                        }`}
                      >
                        {tx.type}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-900 whitespace-nowrap">
                        {tx.reference}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{tx.description}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {tx.debit > 0 ? formatCurrency(tx.debit, tx.currency) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {tx.credit > 0 ? formatCurrency(tx.credit, tx.currency) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (target.type === 'company-data') {
      const today = new Date().toISOString().slice(0, 10);
      return (
        <div className="space-y-6">
          {renderPaperHeader('Company Data Sheet', `CORP-${today}`, [
            { label: 'Prepared', value: today },
            { label: 'Default Currency', value: company.defaultCurrency },
            { label: 'Active Clients', value: String(db.clients.length) },
          ])}

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded border border-slate-200 border-t-4 border-t-[#0066CC] bg-slate-50 p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">Catalog Models</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#0052CC]">
                {db.catalog.length}
              </div>
            </div>
            <div className="rounded border border-slate-200 border-t-4 border-t-[#021033] bg-slate-50 p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">Client Accounts</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#021033]">
                {db.clients.length}
              </div>
            </div>
            <div className="rounded border border-slate-200 border-t-4 border-t-emerald-600 bg-slate-50 p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Docs Issued (Inv / Rct)
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-700">
                {db.invoices.length} / {db.receipts.length}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC] mb-2">
              Official Corporate Identity & Contact Records
            </div>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md text-xs">
              {[
                ['Business Name', company.businessName],
                ['Operating Focus', company.tagline],
                ['Website', company.website],
                ['Phone / WhatsApp', company.phone],
                ['Email', company.email],
                ['Headquarters', company.location],
                ...(company.tinNumber.trim()
                  ? [['Tax Identification (TIN)', company.tinNumber.trim()]]
                  : []),
                ...(company.registrationNumber.trim()
                  ? [['Registration No.', company.registrationNumber.trim()]]
                  : []),
              ].map(([k, v], i) => (
                <div
                  key={k}
                  className={`flex justify-between gap-4 px-4 py-2 ${
                    i % 2 === 0 ? 'bg-slate-50/70' : ''
                  }`}
                >
                  <span className="font-semibold text-slate-600 shrink-0">{k}</span>
                  <span className="text-slate-900 text-right break-words">{v}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC] mb-2">
              Payment &amp; Settlement Options
            </div>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md text-xs">
              {company.paymentOptions.length === 0 ? (
                <div className="px-4 py-2.5 text-slate-500">
                  No payment options configured yet.
                </div>
              ) : (
                company.paymentOptions.map((opt, i) => (
                  <div
                    key={opt.id}
                    className={`flex justify-between gap-4 px-4 py-2 ${
                      i % 2 === 0 ? 'bg-slate-50/70' : ''
                    }`}
                  >
                    <span className="font-semibold text-slate-600 shrink-0">
                      {opt.label || 'Payment Option'}
                      {!opt.enabled ? ' (Hidden)' : ''}
                    </span>
                    <span className="font-mono text-slate-900 text-right break-words">
                      {opt.details}
                    </span>
                  </div>
                ))
              )}
              <div className="flex justify-between gap-4 px-4 py-2 bg-slate-50/70">
                <span className="font-semibold text-slate-600 shrink-0">
                  Accepted Payment Methods
                </span>
                <span className="text-slate-900 text-right">
                  {company.paymentMethods.length > 0 ? company.paymentMethods.join(', ') : '—'}
                </span>
              </div>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC] mb-2">
              Mac Computers, AI-Ready Laptops &amp; Services Catalog ({db.catalog.length} Items)
            </div>
            {db.catalog.length === 0 ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                No rate card items configured yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-[#021033] text-white text-[10px] uppercase border-b-2 border-[#0099FF]">
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3">Hardware / Service</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3 text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {db.catalog.map((cat, idx) => (
                      <tr key={cat.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                        <td className="py-2 px-3 font-mono text-slate-500">{cat.sku}</td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-slate-900">{cat.name}</div>
                          {cat.specs && (
                            <div className="text-[10px] text-slate-500">{cat.specs}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {formatCatalogCategoryLabel(cat.category)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(cat.unitPrice, cat.defaultCurrency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      );
    }

    // Ledger Report
    const baseCurr: CurrencyCode =
      target.currencyFilter && target.currencyFilter !== 'ALL'
        ? target.currencyFilter
        : company.defaultCurrency;
    const clientMap = new Map(db.clients.map((c) => [c.id, c.name]));
    const filteredInvs = db.invoices.filter((inv) => {
      if (target.currencyFilter && target.currencyFilter !== 'ALL' && inv.currency !== target.currencyFilter)
        return false;
      if (target.startDate && inv.issueDate < target.startDate) return false;
      if (target.endDate && inv.issueDate > target.endDate) return false;
      return true;
    });
    const filteredRcts = db.receipts.filter((rct) => {
      if (target.currencyFilter && target.currencyFilter !== 'ALL' && rct.currency !== target.currencyFilter)
        return false;
      if (target.startDate && rct.paymentDate < target.startDate) return false;
      if (target.endDate && rct.paymentDate > target.endDate) return false;
      return true;
    });

    const ledgerSummary = computeDashboardSummary(
      filteredInvs,
      filteredRcts,
      baseCurr,
      company.exchangeRatesPerUsd
    );
    const collectionRatio =
      ledgerSummary.totalBilled > 0
        ? Math.min(100, Math.round((ledgerSummary.totalCollected / ledgerSummary.totalBilled) * 100))
        : 0;

    return (
      <div className="space-y-6">
        {renderPaperHeader(
          'Financial Ledger Report',
          `LDG-${new Date().toISOString().slice(0, 10)}`,
          [
            {
              label: 'Scope',
              value:
                target.startDate || target.endDate
                  ? `${target.startDate || 'Start'} to ${target.endDate || 'Present'}`
                  : 'All Dates',
            },
            { label: 'Currency', value: baseCurr },
            { label: 'Records', value: `${filteredInvs.length} Inv / ${filteredRcts.length} Rct` },
          ]
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded border border-slate-200 border-t-4 border-t-[#0066CC] bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Total Billed ({baseCurr})
            </div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
              {formatCurrency(ledgerSummary.totalBilled, baseCurr)}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              {filteredInvs.length} invoice{filteredInvs.length === 1 ? '' : 's'}
            </div>
          </div>
          <div className="rounded border border-slate-200 border-t-4 border-t-emerald-600 bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Collected ({baseCurr})
            </div>
            <div className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums">
              {formatCurrency(ledgerSummary.totalCollected, baseCurr)}
            </div>
            <div className="mt-0.5 text-[10px] text-emerald-700 font-medium">
              {collectionRatio}% collection rate
            </div>
          </div>
          <div className="rounded border border-slate-200 border-t-4 border-t-amber-600 bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Outstanding ({baseCurr})
            </div>
            <div className="mt-1 font-mono text-base font-bold text-amber-700 tabular-nums">
              {formatCurrency(ledgerSummary.totalOutstanding, baseCurr)}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              {filteredRcts.length} receipt{filteredRcts.length === 1 ? '' : 's'} recorded
            </div>
          </div>
        </div>

        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC] mb-2">
            Invoices Register ({filteredInvs.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#021033] text-white text-[10px] uppercase border-b-2 border-[#0099FF]">
                  <th className="py-2 px-3">Invoice #</th>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Client</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Total</th>
                  <th className="py-2 px-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredInvs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 px-3 text-center text-slate-400">
                      No invoices recorded in the selected scope.
                    </td>
                  </tr>
                ) : (
                  filteredInvs.map((inv, i) => {
                    const t = calculateInvoiceTotals(inv.lineItems, inv.amountPaid, inv.currency);
                    return (
                      <tr key={inv.id} className={i % 2 === 1 ? 'bg-slate-50/70' : ''}>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">{inv.issueDate}</td>
                        <td className="py-2 px-3 text-slate-800">{clientMap.get(inv.clientId) ?? 'Client'}</td>
                        <td className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                          {inv.status.replace('_', ' ')}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(t.grandTotal, inv.currency)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(t.balanceDue, inv.currency)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0066CC] mb-2">
            Official Receipts Register ({filteredRcts.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#021033] text-white text-[10px] uppercase border-b-2 border-[#0099FF]">
                  <th className="py-2 px-3">Receipt #</th>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Client</th>
                  <th className="py-2 px-3">Method & Ref</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRcts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 px-3 text-center text-slate-400">
                      No payment receipts recorded in the selected scope.
                    </td>
                  </tr>
                ) : (
                  filteredRcts.map((rct, i) => (
                    <tr key={rct.id} className={i % 2 === 1 ? 'bg-slate-50/70' : ''}>
                      <td className="py-2 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {rct.receiptNumber}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">{rct.paymentDate}</td>
                      <td className="py-2 px-3 text-slate-800">{clientMap.get(rct.clientId) ?? 'Client'}</td>
                      <td className="py-2 px-3 text-slate-600">
                        {formatPaymentMethodLabel(rct.paymentMethod)}
                        {rct.referenceId ? ` · ${rct.referenceId}` : ''}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-emerald-700 whitespace-nowrap">
                        {formatCurrency(rct.amount, rct.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4">
      <div
        className="fixed inset-0 bg-black/85 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-preview-title"
        className="relative z-10 flex max-h-[94vh] w-full max-w-4xl flex-col rounded-lg border border-[#152852] bg-[#050D21] shadow-2xl overflow-hidden"
      >
        {/* Top Modal Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-[#152852] bg-[#060F24] px-3.5 sm:px-5 py-3">
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <h2 id="pdf-preview-title" className="text-sm font-semibold text-slate-100">
                PDF Document Preview
              </h2>
              <p className="truncate font-mono text-[11px] text-[#4CC9FF]">{filename}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF preview"
              className="sm:hidden rounded-md border border-[#152852] p-1.5 text-slate-400 hover:border-[#0099FF]/50 hover:text-white shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompactZoom((z) => !z)}
              aria-label={compactZoom ? 'Zoom in preview' : 'Zoom out preview'}
              className="inline-flex items-center gap-1 rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-[#0099FF]/50 hover:text-white"
            >
              {compactZoom ? (
                <>
                  <ZoomIn className="h-3.5 w-3.5" />
                  <span>100%</span>
                </>
              ) : (
                <>
                  <ZoomOut className="h-3.5 w-3.5" />
                  <span>Fit</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#152852] bg-[#040C1E] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              disabled={sharing}
              aria-label="Share PDF to WhatsApp or Apps"
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/45 bg-[#040C1E] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-50"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{sharing ? 'Sharing...' : 'Share / WhatsApp'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveToDriveClick}
              disabled={driveBusy}
              aria-label="Save PDF to Google Drive"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#0099FF]/45 bg-[#040C1E] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#4CC9FF] hover:bg-[#0A1633] disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>{driveBusy ? 'Saving...' : 'Save to Drive'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white hover:from-[#0088FF] hover:to-[#005CE6] shadow-sm shadow-[#0066FF]/20 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloading ? 'Preparing...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF preview desktop"
              className="hidden sm:inline-flex rounded-md border border-[#152852] p-1.5 text-slate-400 hover:border-[#0099FF]/50 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Share / WhatsApp Fallback Action Bar (when browser doesn't support file share natively) */}
        {shareFallback && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs">
            <div className="text-emerald-200">
              <strong className="font-semibold">{shareFallback.filename}</strong> downloaded. Send
              with WhatsApp &amp; attach the downloaded PDF:
            </div>
            <div className="flex items-center gap-2">
              <a
                href={shareFallback.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1 font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <span>Open WhatsApp</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => setShareFallback(null)}
                aria-label="Dismiss WhatsApp notice"
                className="rounded p-1 text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Google Drive Connect / Overwrite Confirmation / Result Banner */}
        {(showDriveConnectBar || pendingOverwriteId || driveResult || driveError) && (
          <div className="border-b border-[#152852] bg-[#0A1633] px-4 py-2.5 text-xs space-y-2">
            {showDriveConnectBar && !driveToken && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-slate-300">
                  Connect Google Drive to upload PDFs directly into your{' '}
                  <span className="font-mono text-[#4CC9FF]">{MUDDE_DRIVE_FOLDER_NAME}</span>{' '}
                  folder with your permission.
                </div>
                <div className="flex items-center gap-2">
                  <GoogleSignInButton
                    onClick={handleGoogleAuthorizeAndUpload}
                    disabled={driveBusy}
                    label={driveBusy ? 'Connecting...' : 'Sign in with Google'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowDriveConnectBar(false)}
                    className="rounded border border-[#152852] px-2.5 py-1.5 text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {pendingOverwriteId && driveToken && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2">
                <div className="text-amber-200">
                  Replace existing <span className="font-mono font-semibold">{filename}</span> in
                  Google Drive folder &quot;{MUDDE_DRIVE_FOLDER_NAME}&quot;?
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={driveBusy}
                    onClick={() => executeDriveUpload(driveToken, pendingOverwriteId)}
                    className="rounded bg-amber-500 px-3 py-1 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                  >
                    {driveBusy ? 'Replacing...' : 'Confirm Replace'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingOverwriteId(null)}
                    className="rounded border border-[#152852] bg-[#050D21] px-2.5 py-1 text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {driveResult && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-300">
                <div className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>
                    Saved <strong className="font-mono">{driveResult.name}</strong> to Google Drive (
                    {driveResult.folderName}
                    {driveEmail ? ` · ${driveEmail}` : ''})
                  </span>
                </div>
                <a
                  href={driveResult.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-200 hover:bg-emerald-500/20"
                >
                  <span>Open in Drive</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {driveError && (
              <div className="text-rose-300 flex items-center justify-between gap-2">
                <span>{driveError}</span>
                <button
                  type="button"
                  onClick={() => setDriveError(null)}
                  aria-label="Dismiss Drive error"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Scrollable White Executive A4 Sheet Viewport */}
        <div className="flex-1 overflow-y-auto bg-[#030917] p-4 sm:p-8 flex items-start justify-center">
          <div
            id="pdf-print-sheet"
            className={`w-full h-fit max-w-[794px] bg-white text-slate-900 rounded shadow-2xl overflow-hidden transition-transform origin-top ${
              compactZoom ? 'scale-[0.86]' : 'scale-100'
            }`}
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#021033] via-[#0066CC] to-[#00B4FF]" />
            <div className="p-4 sm:p-10">
              {renderPaperContent()}

              {/* Institutional Footer */}
              <div className="mt-10 border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                <span>{company.footerNote}</span>
                <span className="font-mono">A4 Executive Format</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
