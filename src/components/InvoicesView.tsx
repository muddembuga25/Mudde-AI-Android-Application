import {
  Copy,
  FileDown,
  Pencil,
  Plus,
  Receipt as ReceiptIcon,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AppDatabase,
  CurrencyCode,
  Invoice,
  InvoiceStatus,
  PdfPreviewTarget,
} from '../types/billing';
import { calculateInvoiceTotals, formatCurrency } from '../utils/billingMath';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusBadge } from './StatusBadge';

interface InvoicesViewProps {
  db: AppDatabase;
  globalSearch: string;
  onNewInvoice: () => void;
  onEditInvoice: (invoice: Invoice) => void;
  onDuplicateInvoice: (invoice: Invoice) => void;
  onMarkSent: (invoiceId: string) => void;
  onDeleteInvoice: (invoiceId: string) => void;
  onIssueReceiptForInvoice: (invoiceId: string) => void;
  onOpenPdfPreview: (target: PdfPreviewTarget) => void;
}

const STATUS_TABS: Array<{ value: InvoiceStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SENT', label: 'Sent' },
  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'OVERDUE', label: 'Overdue' },
];

export function InvoicesView({
  db,
  globalSearch,
  onNewInvoice,
  onEditInvoice,
  onDuplicateInvoice,
  onMarkSent,
  onDeleteInvoice,
  onIssueReceiptForInvoice,
  onOpenPdfPreview,
}: InvoicesViewProps) {
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'ALL'>('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'ALL'>('ALL');
  const [localSearch, setLocalSearch] = useState('');
  const [pendingDeleteInvoice, setPendingDeleteInvoice] = useState<Invoice | null>(null);

  const clientMap = new Map(db.clients.map((c) => [c.id, c]));
  const query = (localSearch || globalSearch).trim().toLowerCase();

  const filtered = db.invoices
    .filter((inv) => {
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
      if (currencyFilter !== 'ALL' && inv.currency !== currencyFilter) return false;
      if (query) {
        const client = clientMap.get(inv.clientId);
        const itemText = inv.lineItems
          .map((li) => `${li.description} ${li.specs} ${li.serialNumber ?? ''} ${li.warranty ?? ''}`)
          .join(' ');
        const hay = `${inv.invoiceNumber} ${client?.name ?? ''} ${client?.contactPerson ?? ''} ${itemText} ${inv.notes ?? ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.issueDate < b.issueDate ? 1 : a.invoiceNumber < b.invoiceNumber ? 1 : -1));

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#152852] bg-[#0A1633] p-1">
          {STATUS_TABS.map((tab) => {
            const count =
              tab.value === 'ALL'
                ? db.invoices.length
                : db.invoices.filter((i) => i.status === tab.value).length;
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0077ED]/20 text-[#4CC9FF]'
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
              aria-label="Filter invoices"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter invoice, client, Mac/S/N..."
              className="w-full sm:w-56 rounded-md border border-[#152852] bg-[#0A1633] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter invoices by currency"
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value as CurrencyCode | 'ALL')}
            className="rounded-md border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:border-[#0099FF]/70 focus:outline-none"
          >
            <option value="ALL">All Currencies</option>
            <option value="UGX">UGX</option>
            <option value="USD">USD</option>
            <option value="ZAR">ZAR</option>
          </select>

          <button
            type="button"
            onClick={onNewInvoice}
            className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110 transition-all shadow-sm whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Invoice</span>
          </button>
        </div>
      </div>

      {/* Invoices Data Table */}
      <div className="rounded-lg border border-[#152852] bg-[#0A1633] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
            <p className="text-sm font-medium text-slate-200">
              {db.invoices.length === 0
                ? 'No invoices created yet'
                : 'No invoices match your current filter'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {db.invoices.length === 0
                ? 'Create your first invoice to bill a client and track payments.'
                : 'Adjust status/currency filters or create a new invoice for a client.'}
            </p>
            <button
              type="button"
              onClick={onNewInvoice}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create First Invoice</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile / Android Card List */}
            <div className="md:hidden divide-y divide-[#152852]">
              {filtered.map((inv) => {
                const client = clientMap.get(inv.clientId);
                const totals = calculateInvoiceTotals(
                  inv.lineItems,
                  inv.amountPaid,
                  inv.currency
                );
                const canReceivePayment =
                  inv.status !== 'PAID' && totals.balanceDue > 0;

                return (
                  <div key={inv.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#4CC9FF]">
                            {inv.invoiceNumber}
                          </span>
                          <StatusBadge status={inv.status} />
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-100 truncate">
                          {client?.name ?? 'Unknown Client'}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400 truncate">
                          {inv.lineItems[0]?.description
                            ? `${inv.lineItems[0].description}${
                                inv.lineItems.length > 1
                                  ? ` (+${inv.lineItems.length - 1} more)`
                                  : ''
                              }`
                            : `${inv.lineItems.length} item${inv.lineItems.length === 1 ? '' : 's'}`}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                          {formatCurrency(totals.grandTotal, inv.currency)}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          Due {inv.dueDate}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded border border-[#152852] bg-[#040C1E] px-3 py-2 text-[11px]">
                      <div>
                        <span className="text-slate-400">Paid: </span>
                        <span className="font-mono text-emerald-400 tabular-nums">
                          {formatCurrency(totals.amountPaid, inv.currency)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-400">Bal: </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            totals.balanceDue > 0 ? 'text-amber-400' : 'text-slate-400'
                          }`}
                        >
                          {formatCurrency(totals.balanceDue, inv.currency)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {canReceivePayment && (
                        <button
                          type="button"
                          onClick={() => onIssueReceiptForInvoice(inv.id)}
                          aria-label={`Issue receipt for ${inv.invoiceNumber}`}
                          className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <ReceiptIcon className="h-3.5 w-3.5" />
                          <span>Receipt</span>
                        </button>
                      )}
                      {inv.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => onMarkSent(inv.id)}
                          aria-label={`Mark ${inv.invoiceNumber} as sent`}
                          className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Send</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPdfPreview({ type: 'invoice', invoiceId: inv.id })
                        }
                        aria-label={`Preview PDF for ${inv.invoiceNumber}`}
                        className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditInvoice(inv)}
                        aria-label={`Edit ${inv.invoiceNumber}`}
                        className="rounded border border-[#152852] bg-[#040C1E] p-1.5 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateInvoice(inv)}
                        aria-label={`Duplicate ${inv.invoiceNumber}`}
                        className="rounded border border-[#152852] bg-[#040C1E] p-1.5 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteInvoice(inv)}
                        aria-label={`Delete ${inv.invoiceNumber}`}
                        className="rounded border border-[#152852] bg-[#040C1E] p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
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
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Issued / Due</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Balance Due</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#152852]">
                  {filtered.map((inv) => {
                    const client = clientMap.get(inv.clientId);
                    const totals = calculateInvoiceTotals(
                      inv.lineItems,
                      inv.amountPaid,
                      inv.currency
                    );
                    const canReceivePayment =
                      inv.status !== 'PAID' && totals.balanceDue > 0;

                    return (
                      <tr
                        key={inv.id}
                        className="hover:bg-[#0D1E45]/55 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-[#4CC9FF] whitespace-nowrap">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">
                            {client?.name ?? 'Unknown Client'}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[260px]">
                            {inv.lineItems[0]?.description
                              ? `${inv.lineItems[0].description}${
                                  inv.lineItems.length > 1
                                    ? ` (+${inv.lineItems.length - 1} more)`
                                    : ''
                                }`
                              : `${inv.lineItems.length} item${inv.lineItems.length === 1 ? '' : 's'}`}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                          <div>{inv.issueDate}</div>
                          <div className="text-[11px] text-slate-500">Due {inv.dueDate}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={inv.status} />
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-slate-100 tabular-nums whitespace-nowrap">
                          {formatCurrency(totals.grandTotal, inv.currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-400 tabular-nums whitespace-nowrap">
                          {formatCurrency(totals.amountPaid, inv.currency)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            totals.balanceDue > 0 ? 'text-amber-400' : 'text-slate-400'
                          }`}
                        >
                          {formatCurrency(totals.balanceDue, inv.currency)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {canReceivePayment && (
                              <button
                                type="button"
                                onClick={() => onIssueReceiptForInvoice(inv.id)}
                                title="Record Payment / Convert to Receipt"
                                aria-label={`Issue receipt for ${inv.invoiceNumber}`}
                                className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                              >
                                <ReceiptIcon className="h-3 w-3" />
                                <span>Receipt</span>
                              </button>
                            )}
                            {inv.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => onMarkSent(inv.id)}
                                title="Mark as Sent"
                                aria-label={`Mark ${inv.invoiceNumber} as sent`}
                                className="rounded border border-[#152852] p-1.5 text-slate-300 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                              >
                                <Send className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPdfPreview({ type: 'invoice', invoiceId: inv.id })
                              }
                              title="Preview & Download PDF"
                              aria-label={`Preview PDF for ${inv.invoiceNumber}`}
                              className="rounded border border-[#152852] p-1.5 text-slate-300 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                            >
                              <FileDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditInvoice(inv)}
                              title="Edit Invoice"
                              aria-label={`Edit ${inv.invoiceNumber}`}
                              className="rounded border border-[#152852] p-1.5 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateInvoice(inv)}
                              title="Duplicate Invoice"
                              aria-label={`Duplicate ${inv.invoiceNumber}`}
                              className="rounded border border-[#152852] p-1.5 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteInvoice(inv)}
                              title="Delete Invoice"
                              aria-label={`Delete ${inv.invoiceNumber}`}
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
        open={Boolean(pendingDeleteInvoice)}
        title="Delete Invoice?"
        description={
          pendingDeleteInvoice
            ? `Permanently delete invoice ${pendingDeleteInvoice.invoiceNumber}? Any linked payment receipts will be kept as standalone account receipts.`
            : ''
        }
        confirmLabel="Delete Invoice"
        onConfirm={() => {
          if (pendingDeleteInvoice) {
            onDeleteInvoice(pendingDeleteInvoice.id);
          }
          setPendingDeleteInvoice(null);
        }}
        onCancel={() => setPendingDeleteInvoice(null)}
      />
    </div>
  );
}
