import { FileDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type {
  AppDatabase,
  PaymentMethod,
  PdfPreviewTarget,
  Receipt,
  ReceiptStatus,
} from '../types/billing';
import {
  formatCurrency,
  formatPaymentMethodLabel,
  formatReceiptItemsSummary,
} from '../utils/billingMath';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusBadge } from './StatusBadge';

interface ReceiptsViewProps {
  db: AppDatabase;
  globalSearch: string;
  onIssueReceipt: () => void;
  onEditReceipt: (receipt: Receipt) => void;
  onDeleteReceipt: (receiptId: string) => void;
  onOpenPdfPreview: (target: PdfPreviewTarget) => void;
}

const STATUS_TABS: Array<{ value: ReceiptStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'PAID', label: 'Paid' },
  { value: 'DEPOSIT', label: 'Deposit / Partial' },
  { value: 'REFUNDED', label: 'Refunded' },
];

export function ReceiptsView({
  db,
  globalSearch,
  onIssueReceipt,
  onEditReceipt,
  onDeleteReceipt,
  onOpenPdfPreview,
}: ReceiptsViewProps) {
  const [statusFilter, setStatusFilter] = useState<ReceiptStatus | 'ALL'>('ALL');
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | 'ALL'>('ALL');
  const [localSearch, setLocalSearch] = useState('');
  const [pendingDeleteReceipt, setPendingDeleteReceipt] = useState<Receipt | null>(null);

  const clientMap = new Map(db.clients.map((c) => [c.id, c]));
  const invoiceMap = new Map(db.invoices.map((i) => [i.id, i]));
  const query = (localSearch || globalSearch).trim().toLowerCase();

  const availableMethods = Array.from(
    new Set([
      ...db.company.paymentMethods.map((m) => formatPaymentMethodLabel(m)),
      ...db.receipts.map((r) => formatPaymentMethodLabel(r.paymentMethod)),
    ])
  ).filter(Boolean);

  const filtered = db.receipts
    .filter((rct) => {
      if (statusFilter !== 'ALL' && rct.status !== statusFilter) return false;
      if (
        methodFilter !== 'ALL' &&
        formatPaymentMethodLabel(rct.paymentMethod) !== methodFilter
      ) {
        return false;
      }
      if (query) {
        const client = clientMap.get(rct.clientId);
        const inv = rct.invoiceId ? invoiceMap.get(rct.invoiceId) : undefined;
        const itemText = (rct.lineItems ?? [])
          .map((li) => `${li.description} ${li.specs} ${li.serialNumber ?? ''} ${li.warranty ?? ''}`)
          .join(' ');
        const hay = `${rct.receiptNumber} ${rct.referenceId} ${client?.name ?? ''} ${inv?.invoiceNumber ?? ''} ${itemText} ${rct.notes ?? ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.paymentDate < b.paymentDate ? 1 : a.receiptNumber < b.receiptNumber ? 1 : -1));

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#152852] bg-[#0A1633] p-1">
          {STATUS_TABS.map((tab) => {
            const count =
              tab.value === 'ALL'
                ? db.receipts.length
                : db.receipts.filter((r) => r.status === tab.value).length;
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-500/18 text-emerald-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label} <span className="ml-1 font-mono text-[11px] opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px] sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Filter receipts"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter receipts or ref ID..."
              className="w-full sm:w-56 rounded-md border border-[#152852] bg-[#0A1633] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter receipts by payment method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as PaymentMethod | 'ALL')}
            className="rounded-md border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#0099FF]/70 focus:outline-none"
          >
            <option value="ALL">All Methods</option>
            {availableMethods.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onIssueReceipt}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Issue Receipt</span>
          </button>
        </div>
      </div>

      {/* Receipts Data Table */}
      <div className="rounded-lg border border-[#152852] bg-[#0A1633] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
            <p className="text-sm font-medium text-slate-200">
              {db.receipts.length === 0
                ? 'No payment receipts issued yet'
                : 'No payment receipts match your filter'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Issue a standalone receipt or link a payment against an open invoice.
            </p>
            <button
              type="button"
              onClick={onIssueReceipt}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Issue Official Receipt</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile / Android Card List */}
            <div className="md:hidden divide-y divide-[#152852]">
              {filtered.map((rct) => {
                const client = clientMap.get(rct.clientId);
                const linkedInv = rct.invoiceId ? invoiceMap.get(rct.invoiceId) : undefined;
                const productSummary = formatReceiptItemsSummary(rct, 2);
                return (
                  <div key={rct.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-emerald-400">
                            {rct.receiptNumber}
                          </span>
                          <StatusBadge status={rct.status} />
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-100 truncate">
                          {client?.name ?? 'Unknown Client'}
                        </div>
                        {productSummary && (
                          <div className="mt-0.5 text-xs text-sky-300 break-words">
                            {productSummary}
                          </div>
                        )}
                        <div className="mt-0.5 text-xs text-slate-400">
                          {formatPaymentMethodLabel(rct.paymentMethod)}
                          {rct.referenceId ? ` · Ref: ${rct.referenceId}` : ''}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            rct.status === 'REFUNDED'
                              ? 'text-rose-400 line-through'
                              : 'text-emerald-400'
                          }`}
                        >
                          {formatCurrency(rct.amount, rct.currency)}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {rct.paymentDate}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>
                        {linkedInv ? 'Invoice: ' : 'Type: '}
                        <span className="font-mono text-slate-200">
                          {linkedInv ? linkedInv.invoiceNumber : productSummary ? 'Direct Sale' : 'Standalone'}
                        </span>
                      </span>

                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdfPreview({ type: 'receipt', receiptId: rct.id })
                          }
                          aria-label={`Preview PDF for ${rct.receiptNumber}`}
                          className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-emerald-500/45 hover:text-emerald-300"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditReceipt(rct)}
                          aria-label={`Edit ${rct.receiptNumber}`}
                          className="rounded border border-[#152852] bg-[#040C1E] p-1.5 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteReceipt(rct)}
                          aria-label={`Delete ${rct.receiptNumber}`}
                          className="rounded border border-[#152852] bg-[#040C1E] p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#152852] bg-[#060F24] text-[11px] font-semibold text-slate-400">
                    <th className="px-4 py-3">Receipt #</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Linked Invoice</th>
                    <th className="px-4 py-3">Payment Date</th>
                    <th className="px-4 py-3">Method & Reference</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#152852]">
                  {filtered.map((rct) => {
                    const client = clientMap.get(rct.clientId);
                    const linkedInv = rct.invoiceId ? invoiceMap.get(rct.invoiceId) : undefined;
                    const productSummary = formatReceiptItemsSummary(rct, 2);
                    return (
                      <tr
                        key={rct.id}
                        className="hover:bg-[#0D1E45]/55 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-emerald-400 whitespace-nowrap">
                          {rct.receiptNumber}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-100">
                          <div>{client?.name ?? 'Unknown Client'}</div>
                          {productSummary && (
                            <div className="text-[11px] font-normal text-sky-300 mt-0.5">
                              {productSummary}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
                          {linkedInv ? linkedInv.invoiceNumber : productSummary ? 'Direct Sale' : 'Standalone'}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                          {rct.paymentDate}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-200">
                            {formatPaymentMethodLabel(rct.paymentMethod)}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">
                            Ref: {rct.referenceId || '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={rct.status} />
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            rct.status === 'REFUNDED' ? 'text-rose-400 line-through' : 'text-emerald-400'
                          }`}
                        >
                          {formatCurrency(rct.amount, rct.currency)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPdfPreview({ type: 'receipt', receiptId: rct.id })
                              }
                              title="Preview & Download Official Receipt PDF"
                              aria-label={`Preview PDF for ${rct.receiptNumber}`}
                              className="rounded border border-[#152852] p-1.5 text-slate-300 hover:border-emerald-500/45 hover:text-emerald-300"
                            >
                              <FileDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditReceipt(rct)}
                              title="Edit Receipt"
                              aria-label={`Edit ${rct.receiptNumber}`}
                              className="rounded border border-[#152852] p-1.5 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteReceipt(rct)}
                              title="Delete Receipt"
                              aria-label={`Delete ${rct.receiptNumber}`}
                              className="rounded border border-[#152852] p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteReceipt)}
        title="Delete Official Receipt?"
        description={
          pendingDeleteReceipt
            ? `Remove receipt ${pendingDeleteReceipt.receiptNumber} (${formatCurrency(pendingDeleteReceipt.amount, pendingDeleteReceipt.currency)})? Any linked invoice balances and statuses will be recalculated automatically.`
            : ''
        }
        confirmLabel="Delete Receipt"
        onConfirm={() => {
          if (pendingDeleteReceipt) {
            onDeleteReceipt(pendingDeleteReceipt.id);
          }
          setPendingDeleteReceipt(null);
        }}
        onCancel={() => setPendingDeleteReceipt(null)}
      />
    </div>
  );
}
