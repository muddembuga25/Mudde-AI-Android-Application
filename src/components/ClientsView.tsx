import {
  FileDown,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Receipt as ReceiptIcon,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AppDatabase,
  Client,
  CurrencyCode,
  PdfPreviewTarget,
} from '../types/billing';
import { computeClientLedger, formatCurrency } from '../utils/billingMath';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusBadge } from './StatusBadge';

interface ClientsViewProps {
  db: AppDatabase;
  globalSearch: string;
  displayCurrency: CurrencyCode;
  onAddClient: () => void;
  onEditClient: (client: Client) => void;
  onDeleteClient: (clientId: string) => void;
  onNewInvoiceForClient: (clientId: string) => void;
  onIssueReceiptForClient: (clientId: string) => void;
  onOpenPdfPreview: (target: PdfPreviewTarget) => void;
}

export function ClientsView({
  db,
  globalSearch,
  displayCurrency,
  onAddClient,
  onEditClient,
  onDeleteClient,
  onNewInvoiceForClient,
  onIssueReceiptForClient,
  onOpenPdfPreview,
}: ClientsViewProps) {
  const [localSearch, setLocalSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'ALL' | 'WITH_BALANCE' | 'SETTLED'>('ALL');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [pendingDeleteClient, setPendingDeleteClient] = useState<Client | null>(null);

  const query = (localSearch || globalSearch).trim().toLowerCase();

  const clientsWithLedger = db.clients.map((client) => ({
    client,
    ledger: computeClientLedger(
      client.id,
      db.invoices,
      db.receipts,
      displayCurrency,
      db.company.exchangeRatesPerUsd
    ),
  }));

  const filtered = clientsWithLedger.filter(({ client, ledger }) => {
    if (balanceFilter === 'WITH_BALANCE' && ledger.baseCurrencyBalanceDue <= 0) return false;
    if (balanceFilter === 'SETTLED' && ledger.baseCurrencyBalanceDue > 0) return false;
    if (query) {
      const hay = `${client.name} ${client.contactPerson} ${client.email} ${client.phone} ${client.tin ?? ''} ${client.billingAddress}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const selectedEntry = selectedClientId
    ? clientsWithLedger.find((e) => e.client.id === selectedClientId) ?? null
    : null;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#152852] bg-[#0A1633] p-1">
          {[
            { id: 'ALL' as const, label: 'All Clients' },
            { id: 'WITH_BALANCE' as const, label: 'Balance Due' },
            { id: 'SETTLED' as const, label: 'Settled' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBalanceFilter(tab.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                balanceFilter === tab.id
                  ? 'bg-[#0077ED]/20 text-[#4CC9FF]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px] sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Filter clients"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search name, contact, TIN..."
              className="w-full sm:w-64 rounded-md border border-[#152852] bg-[#0A1633] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onAddClient}
            className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110 transition-all shadow-sm whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Add Client</span>
          </button>
        </div>
      </div>

      {/* Clients Table */}
      <div className="rounded-lg border border-[#152852] bg-[#0A1633] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
            <p className="text-sm font-medium text-slate-200">No client accounts found</p>
            <p className="mt-1 text-xs text-slate-400">
              Add an enterprise or individual client to start issuing invoices and receipts.
            </p>
            <button
              type="button"
              onClick={onAddClient}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add First Client</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile / Android Card List */}
            <div className="md:hidden divide-y divide-[#152852]">
              {filtered.map(({ client, ledger }) => (
                <div key={client.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(client.id)}
                        className="text-left text-sm font-semibold text-slate-100 hover:text-[#4CC9FF] truncate block max-w-full"
                      >
                        {client.name}
                      </button>
                      <div className="mt-0.5 text-xs text-slate-300">
                        {client.contactPerson} ·{' '}
                        <span className="font-mono text-slate-400">{client.phone}</span>
                      </div>
                      {(client.email || client.billingAddress) && (
                        <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                          {client.email || client.billingAddress}
                        </div>
                      )}
                    </div>
                    <span className="rounded border border-[#152852] bg-[#040C1E] px-2 py-0.5 font-mono text-[10px] text-slate-300 shrink-0">
                      {client.preferredCurrency}
                    </span>
                  </div>

                  <div className="space-y-1 rounded border border-[#152852] bg-[#040C1E] px-3 py-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Lifetime Billed</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {formatCurrency(ledger.baseCurrencyBilled, displayCurrency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Total Paid</span>
                      <span className="font-mono text-emerald-400 tabular-nums">
                        {formatCurrency(ledger.baseCurrencyPaid, displayCurrency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-[#152852] pt-1">
                      <span className="font-medium text-slate-300">Balance Due</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          ledger.baseCurrencyBalanceDue > 0 ? 'text-amber-400' : 'text-slate-400'
                        }`}
                      >
                        {formatCurrency(ledger.baseCurrencyBalanceDue, displayCurrency)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedClientId(client.id)}
                      className="rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                    >
                      Ledger
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPdfPreview({ type: 'client-statement', clientId: client.id })
                      }
                      aria-label={`Statement PDF for ${client.name}`}
                      className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>Statement</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditClient(client)}
                      aria-label={`Edit ${client.name}`}
                      className="rounded border border-[#152852] bg-[#040C1E] p-1.5 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteClient(client)}
                      aria-label={`Delete ${client.name}`}
                      className="rounded border border-[#152852] bg-[#040C1E] p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#152852] bg-[#060F24] text-[11px] font-semibold text-slate-400">
                    <th className="px-3 py-3">Client / Organization</th>
                    <th className="px-3 py-3">Contact &amp; WhatsApp</th>
                    <th className="px-2.5 py-3 whitespace-nowrap">TIN / Pref</th>
                    <th className="px-2.5 py-3 text-right whitespace-nowrap">Billed ({displayCurrency})</th>
                    <th className="px-2.5 py-3 text-right whitespace-nowrap">Paid ({displayCurrency})</th>
                    <th className="px-2.5 py-3 text-right whitespace-nowrap">Balance Due</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#152852]">
                  {filtered.map(({ client, ledger }) => (
                    <tr
                      key={client.id}
                      className="hover:bg-[#0D1E45]/55 transition-colors"
                    >
                      <td className="px-3 py-3 max-w-[210px]">
                        <button
                          type="button"
                          onClick={() => setSelectedClientId(client.id)}
                          className="text-left font-semibold text-slate-100 hover:text-[#4CC9FF] transition-colors truncate block max-w-full"
                        >
                          {client.name}
                        </button>
                        <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                          {client.billingAddress}
                        </div>
                      </td>
                      <td className="px-3 py-3 max-w-[190px]">
                        <div className="text-slate-200 truncate">{client.contactPerson}</div>
                        <div className="font-mono text-[11px] text-slate-400 truncate">
                          {client.phone}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {client.email || '—'}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 font-mono text-slate-300 whitespace-nowrap">
                        <div>{client.tin || '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {client.preferredCurrency}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                        {formatCurrency(ledger.baseCurrencyBilled, displayCurrency)}
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatCurrency(ledger.baseCurrencyPaid, displayCurrency)}
                      </td>
                      <td
                        className={`px-2.5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          ledger.baseCurrencyBalanceDue > 0 ? 'text-amber-400' : 'text-slate-400'
                        }`}
                      >
                        {formatCurrency(ledger.baseCurrencyBalanceDue, displayCurrency)}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedClientId(client.id)}
                            className="rounded border border-[#152852] bg-[#050D21] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                          >
                            Ledger
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPdfPreview({ type: 'client-statement', clientId: client.id })
                            }
                            title="Export Client Statement PDF"
                            aria-label={`Statement PDF for ${client.name}`}
                            className="rounded border border-[#152852] p-1 text-slate-300 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditClient(client)}
                            title="Edit Client"
                            aria-label={`Edit ${client.name}`}
                            className="rounded border border-[#152852] p-1 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteClient(client)}
                            title="Delete Client"
                            aria-label={`Delete ${client.name}`}
                            className="rounded border border-[#152852] p-1 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Slide-Over Client Profile & Transaction Ledger Drawer */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#020817]/80 backdrop-blur-xs"
            onClick={() => setSelectedClientId(null)}
            aria-hidden="true"
          />
          <aside
            aria-label={`Client Account Details for ${selectedEntry.client.name}`}
            className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#152852] bg-[#050D21] shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#152852] px-6 py-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">
                  {selectedEntry.client.name}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Contact: {selectedEntry.client.contactPerson} · TIN:{' '}
                  <span className="font-mono">{selectedEntry.client.tin || 'N/A'}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClientId(null)}
                aria-label="Close client drawer"
                className="rounded-md border border-[#152852] p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Contact & Quick Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-[#152852] bg-[#0A1633] p-4 text-xs">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-slate-300">
                    <Phone className="h-3.5 w-3.5 text-[#38C6FF] shrink-0" />
                    <span className="font-mono">{selectedEntry.client.phone}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <Mail className="h-3.5 w-3.5 text-[#38C6FF] shrink-0" />
                    <span>{selectedEntry.client.email}</span>
                  </div>
                  <div className="flex items-start gap-2 text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-[#38C6FF] shrink-0 mt-0.5" />
                    <span>{selectedEntry.client.billingAddress}</span>
                  </div>
                </div>
                <div className="flex flex-col justify-between gap-2 border-t sm:border-t-0 sm:border-l border-[#152852] pt-3 sm:pt-0 sm:pl-4">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdfPreview({
                        type: 'client-statement',
                        clientId: selectedEntry.client.id,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3 py-2 text-xs font-semibold text-white hover:brightness-110"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>Client Statement PDF</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onNewInvoiceForClient(selectedEntry.client.id);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50"
                    >
                      <Plus className="h-3 w-3 text-[#38C6FF]" />
                      <span>Invoice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onIssueReceiptForClient(selectedEntry.client.id);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/45"
                    >
                      <ReceiptIcon className="h-3 w-3 text-emerald-400" />
                      <span>Receipt</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Financial Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-3.5">
                  <div className="text-[11px] text-slate-400">
                    Lifetime Billed ({displayCurrency})
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
                    {formatCurrency(selectedEntry.ledger.baseCurrencyBilled, displayCurrency)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-3.5">
                  <div className="text-[11px] text-slate-400">
                    Total Paid ({displayCurrency})
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-emerald-400 tabular-nums">
                    {formatCurrency(selectedEntry.ledger.baseCurrencyPaid, displayCurrency)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-3.5">
                  <div className="text-[11px] text-slate-400">
                    Balance Due ({displayCurrency})
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-amber-400 tabular-nums">
                    {formatCurrency(
                      selectedEntry.ledger.baseCurrencyBalanceDue,
                      displayCurrency
                    )}
                  </div>
                </div>
              </div>

              {selectedEntry.client.notes && (
                <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-4">
                  <div className="text-[11px] font-semibold text-slate-400">Account Notes</div>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    {selectedEntry.client.notes}
                  </p>
                </div>
              )}

              {/* Chronological Transaction History */}
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-3">
                  Transaction History ({selectedEntry.ledger.transactions.length})
                </h3>
                <div className="rounded-lg border border-[#152852] bg-[#0A1633] divide-y divide-[#152852]">
                  {selectedEntry.ledger.transactions.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No finalized invoices or receipts recorded for this client yet.
                    </div>
                  ) : (
                    selectedEntry.ledger.transactions.map((tx) => (
                      <div
                        key={`${tx.type}-${tx.id}`}
                        className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-100">
                              {tx.reference}
                            </span>
                            <StatusBadge
                              status={
                                tx.status as
                                  | 'DRAFT'
                                  | 'SENT'
                                  | 'PARTIALLY_PAID'
                                  | 'PAID'
                                  | 'OVERDUE'
                                  | 'DEPOSIT'
                                  | 'REFUNDED'
                              }
                            />
                          </div>
                          <div className="mt-1 truncate text-slate-400">
                            <span className="font-mono">{tx.date}</span> · {tx.description}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right font-mono font-semibold tabular-nums">
                            {tx.debit > 0 ? (
                              <span className="text-slate-100">
                                {formatCurrency(tx.debit, tx.currency)}
                              </span>
                            ) : (
                              <span className="text-emerald-400">
                                -{formatCurrency(tx.credit, tx.currency)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPdfPreview(
                                tx.type === 'INVOICE'
                                  ? { type: 'invoice', invoiceId: tx.id }
                                  : { type: 'receipt', receiptId: tx.id }
                              )
                            }
                            aria-label={`Preview PDF for ${tx.reference}`}
                            className="rounded border border-[#152852] p-1.5 text-slate-400 hover:text-[#4CC9FF]"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteClient)}
        title="Delete Client Account?"
        description={
          pendingDeleteClient
            ? `Are you sure you want to delete ${pendingDeleteClient.name}? Clients with linked invoices or receipts cannot be deleted until those records are removed.`
            : ''
        }
        confirmLabel="Delete Client"
        onConfirm={() => {
          if (pendingDeleteClient) {
            onDeleteClient(pendingDeleteClient.id);
          }
          setPendingDeleteClient(null);
        }}
        onCancel={() => setPendingDeleteClient(null)}
      />
    </div>
  );
}
