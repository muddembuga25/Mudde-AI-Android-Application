import {
  ArrowRight,
  Check,
  FileDown,
  FileText,
  Pencil,
  Plus,
  Receipt as ReceiptIcon,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AppDatabase,
  CurrencyCode,
  Invoice,
  NavSection,
  PaymentOption,
  PdfPreviewTarget,
  Receipt,
} from '../types/billing';
import {
  calculateInvoiceTotals,
  computeDashboardSummary,
  convertCurrency,
  formatCurrency,
  formatPaymentMethodLabel,
  formatReceiptItemsSummary,
} from '../utils/billingMath';
import { StatusBadge } from './StatusBadge';

interface OverviewViewProps {
  db: AppDatabase;
  globalSearch: string;
  onClearSearch: () => void;
  displayCurrency: CurrencyCode;
  onNavigate: (section: NavSection) => void;
  onNewInvoice: () => void;
  onIssueReceipt: (invoiceId?: string) => void;
  onAddClient: () => void;
  onOpenPdfPreview: (target: PdfPreviewTarget) => void;
  onEditInvoice: (invoice: Invoice) => void;
  onSavePaymentOptions: (options: PaymentOption[]) => void;
}

export function OverviewView({
  db,
  globalSearch,
  onClearSearch,
  displayCurrency,
  onNavigate,
  onNewInvoice,
  onIssueReceipt,
  onAddClient,
  onOpenPdfPreview,
  onEditInvoice,
  onSavePaymentOptions,
}: OverviewViewProps) {
  const { company, clients, invoices, receipts } = db;
  const rates = company.exchangeRatesPerUsd;
  const clientMap = new Map(clients.map((c) => [c.id, c]));

  const [editingOptions, setEditingOptions] = useState(false);
  const [draftOptions, setDraftOptions] = useState<PaymentOption[]>(company.paymentOptions);

  useEffect(() => {
    setDraftOptions(company.paymentOptions);
  }, [company.paymentOptions]);

  const summary = computeDashboardSummary(invoices, receipts, displayCurrency, rates);

  const methodTotals = new Map<string, number>();
  for (const rct of receipts) {
    if (rct.status === 'REFUNDED') continue;
    const label = formatPaymentMethodLabel(rct.paymentMethod);
    const val = convertCurrency(rct.amount, rct.currency, displayCurrency, rates);
    methodTotals.set(label, (methodTotals.get(label) ?? 0) + val);
  }

  const q = globalSearch.trim().toLowerCase();
  const matchedClients = q
    ? clients.filter((c) =>
        `${c.name} ${c.contactPerson} ${c.email} ${c.phone} ${c.tin ?? ''}`
          .toLowerCase()
          .includes(q)
      )
    : [];
  const matchedInvoices = q
    ? invoices.filter((inv) => {
        const cl = clientMap.get(inv.clientId);
        const itemText = inv.lineItems
          .map((li) => `${li.description} ${li.specs} ${li.serialNumber ?? ''} ${li.warranty ?? ''}`)
          .join(' ');
        return `${inv.invoiceNumber} ${cl?.name ?? ''} ${itemText} ${inv.notes ?? ''}`
          .toLowerCase()
          .includes(q);
      })
    : [];
  const matchedReceipts = q
    ? receipts.filter((rct) => {
        const cl = clientMap.get(rct.clientId);
        const itemText = (rct.lineItems ?? [])
          .map((li) => `${li.description} ${li.specs} ${li.serialNumber ?? ''} ${li.warranty ?? ''}`)
          .join(' ');
        return `${rct.receiptNumber} ${rct.referenceId} ${cl?.name ?? ''} ${itemText} ${rct.notes ?? ''}`
          .toLowerCase()
          .includes(q);
      })
    : [];

  const recentInvoices = [...(q ? matchedInvoices : invoices)]
    .sort((a, b) => (a.issueDate < b.issueDate ? 1 : -1))
    .slice(0, 5);

  const recentReceipts = [...(q ? matchedReceipts : receipts)]
    .sort((a, b) => (a.paymentDate < b.paymentDate ? 1 : -1))
    .slice(0, 5);

  const sortedMethods = Array.from(methodTotals.entries()).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      {/* Brand Context & Quick Actions Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#152852] pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-[#4CC9FF]">
            <span>{company.tagline || 'Mac Computers, AI-Ready Laptops & Smart Computing'}</span>
            <span aria-hidden="true" className="text-[#1E3A73]">·</span>
            <span className="text-slate-300 font-medium">Kampala, Uganda</span>
          </div>
          <p className="text-sm text-slate-400">
            {company.businessName} · {company.location}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onIssueReceipt()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#152852] bg-[#0A1633] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/45 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
          >
            <ReceiptIcon className="h-3.5 w-3.5 text-emerald-400" />
            <span>Issue Receipt</span>
          </button>
          <button
            type="button"
            onClick={onAddClient}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#152852] bg-[#0A1633] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-[#4CC9FF] transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#38C6FF]" />
            <span>Add Client</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPdfPreview({ type: 'company-data' })}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#152852] bg-[#0A1633] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-[#4CC9FF] transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="h-3.5 w-3.5 text-[#38C6FF]" />
            <span>Company Report PDF</span>
          </button>
        </div>
      </div>

      {/* Live Global Search Results Panel when searching on Overview */}
      {q && (
        <section
          aria-label="Global Search Results"
          className="rounded-lg border border-[#0099FF]/45 bg-[#0A1633] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Search className="h-3.5 w-3.5 text-[#4CC9FF]" />
              <span className="font-semibold text-slate-100">
                Search results for &ldquo;{globalSearch.trim()}&rdquo;
              </span>
              <span className="font-mono text-slate-400">
                ({matchedClients.length} clients · {matchedInvoices.length} invoices ·{' '}
                {matchedReceipts.length} receipts)
              </span>
            </div>
            <button
              type="button"
              onClick={onClearSearch}
              className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-[#0099FF]/50 hover:text-white"
            >
              <X className="h-3 w-3" />
              <span>Clear Search</span>
            </button>
          </div>

          {matchedClients.length === 0 &&
          matchedInvoices.length === 0 &&
          matchedReceipts.length === 0 ? (
            <p className="text-xs text-slate-400 py-1">
              No clients, invoices, or receipts matched your query.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded border border-[#152852] bg-[#040C1E] p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-300">
                    Clients ({matchedClients.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('clients')}
                    className="text-[11px] text-[#4CC9FF] hover:underline"
                  >
                    Open CRM
                  </button>
                </div>
                {matchedClients.length === 0 ? (
                  <p className="text-slate-500">No matching clients</p>
                ) : (
                  <ul className="space-y-1.5">
                    {matchedClients.slice(0, 4).map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-200">{c.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdfPreview({ type: 'client-statement', clientId: c.id })
                          }
                          className="shrink-0 font-mono text-[11px] text-[#4CC9FF] hover:underline"
                        >
                          Statement
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded border border-[#152852] bg-[#040C1E] p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-300">
                    Invoices ({matchedInvoices.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('invoices')}
                    className="text-[11px] text-[#4CC9FF] hover:underline"
                  >
                    Open Invoices
                  </button>
                </div>
                {matchedInvoices.length === 0 ? (
                  <p className="text-slate-500">No matching invoices</p>
                ) : (
                  <ul className="space-y-1.5">
                    {matchedInvoices.slice(0, 4).map((inv) => (
                      <li key={inv.id} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onEditInvoice(inv)}
                          className="font-mono text-[#4CC9FF] hover:underline truncate"
                        >
                          {inv.invoiceNumber}
                        </button>
                        <StatusBadge status={inv.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded border border-[#152852] bg-[#040C1E] p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-300">
                    Receipts ({matchedReceipts.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('receipts')}
                    className="text-[11px] text-[#4CC9FF] hover:underline"
                  >
                    Open Receipts
                  </button>
                </div>
                {matchedReceipts.length === 0 ? (
                  <p className="text-slate-500">No matching receipts</p>
                ) : (
                  <ul className="space-y-1.5">
                    {matchedReceipts.slice(0, 4).map((rct) => (
                      <li key={rct.id} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdfPreview({ type: 'receipt', receiptId: rct.id })
                          }
                          className="font-mono text-emerald-400 hover:underline truncate"
                        >
                          {rct.receiptNumber}
                        </button>
                        <span className="font-mono text-slate-300 tabular-nums shrink-0">
                          {formatCurrency(rct.amount, rct.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4 Primary KPI Metrics */}
      <section aria-label="Financial Summary Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 transition-colors hover:border-[#1E3A73]">
          <div className="text-xs font-medium text-slate-400">
            Total Billed Revenue ({displayCurrency})
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
            {formatCurrency(summary.totalBilled, displayCurrency)}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {summary.issuedInvoiceCount} invoiced · {summary.standaloneReceiptCount} direct ·{' '}
            {summary.draftInvoiceCount} {summary.draftInvoiceCount === 1 ? 'draft' : 'drafts'}
          </div>
        </div>

        <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 transition-colors hover:border-[#1E3A73]">
          <div className="text-xs font-medium text-slate-400">
            Collected Payments ({displayCurrency})
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-emerald-400 tabular-nums">
            {formatCurrency(summary.totalCollected, displayCurrency)}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {summary.activeReceiptCount} receipts issued ·{' '}
            <span className="font-mono text-emerald-400">{summary.collectionRate}%</span> ratio
          </div>
        </div>

        <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 transition-colors hover:border-[#1E3A73]">
          <div className="text-xs font-medium text-slate-400">
            Outstanding Receivables ({displayCurrency})
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-amber-400 tabular-nums">
            {formatCurrency(summary.totalOutstanding, displayCurrency)}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="hover:text-[#4CC9FF] hover:underline"
            >
              {summary.openInvoicesCount} open accounts ·{' '}
              <span className={summary.overdueCount > 0 ? 'text-rose-400 font-medium' : 'text-slate-400'}>
                {summary.overdueCount} overdue
              </span>
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 transition-colors hover:border-[#1E3A73]">
          <div className="text-xs font-medium text-slate-400">Active Client Accounts</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
            {clients.length}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="hover:text-[#4CC9FF] hover:underline"
            >
              {db.catalog.length} catalog {db.catalog.length === 1 ? 'model' : 'models'}
            </button>{' '}
            ·{' '}
            <button
              type="button"
              onClick={() => onOpenPdfPreview({ type: 'ledger-report', currencyFilter: displayCurrency })}
              className="text-[#4CC9FF] hover:underline font-medium"
            >
              Ledger PDF
            </button>
          </div>
        </div>
      </section>

      {/* Collection Mix & Company Profile Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-lg border border-[#152852] bg-[#0A1633] p-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-100">
              Payment Channels Breakdown ({displayCurrency})
            </h2>
            <button
              type="button"
              onClick={() =>
                onOpenPdfPreview({
                  type: 'ledger-report',
                  currencyFilter: displayCurrency,
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4CC9FF] hover:text-sky-300"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Export Ledger PDF</span>
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {sortedMethods.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">
                No receipt payments recorded yet. Issue a receipt to track payment channels.
              </p>
            ) : (
              sortedMethods.map(([method, amount]) => {
                const pct =
                  summary.totalCollected > 0
                    ? Math.round((amount / summary.totalCollected) * 100)
                    : 0;
                return (
                  <div key={method} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">
                        {formatPaymentMethodLabel(method)}
                      </span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {formatCurrency(amount, displayCurrency)}{' '}
                        <span className="text-slate-500">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#040C1E]">
                      <div
                        className="h-full bg-gradient-to-r from-[#00C2FF] to-[#005CE6] transition-all duration-300"
                        style={{ width: `${Math.max(2, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100">
                Payment &amp; Settlement Options
              </h2>
              {!editingOptions ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftOptions(
                      company.paymentOptions.length > 0
                        ? company.paymentOptions
                        : [
                            {
                              id: `pay-${Date.now()}`,
                              label: '',
                              details: '',
                              enabled: true,
                            },
                          ]
                    );
                    setEditingOptions(true);
                  }}
                  aria-label="Edit payment options"
                  className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2 py-1 text-[11px] font-medium text-[#4CC9FF] hover:border-[#0099FF]/50"
                >
                  <Pencil className="h-3 w-3" />
                  <span>{company.paymentOptions.length > 0 ? 'Edit' : 'Add Option'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setDraftOptions((prev) => [
                      ...prev,
                      {
                        id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                        label: '',
                        details: '',
                        enabled: true,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2 py-1 text-[11px] font-medium text-[#4CC9FF] hover:border-[#0099FF]/50"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Row</span>
                </button>
              )}
            </div>

            {editingOptions ? (
              <div className="mt-3 space-y-2.5 text-xs">
                {draftOptions.length === 0 ? (
                  <p className="text-slate-400 py-2">
                    No payment options. Click Add Row or Save to clear all options.
                  </p>
                ) : (
                  draftOptions.map((opt, idx) => (
                    <div
                      key={opt.id}
                      className="rounded border border-[#152852] bg-[#040C1E] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label={`Payment option ${idx + 1} label`}
                          placeholder="Channel (e.g. Bank, MTN MoMo)"
                          value={opt.label}
                          onChange={(e) =>
                            setDraftOptions((prev) =>
                              prev.map((o) =>
                                o.id === opt.id ? { ...o, label: e.target.value } : o
                              )
                            )
                          }
                          className="flex-1 rounded border border-[#152852] bg-[#0A1633] px-2 py-1 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftOptions((prev) => prev.filter((o) => o.id !== opt.id))
                          }
                          aria-label={`Remove payment option ${idx + 1}`}
                          className="rounded border border-[#152852] p-1 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        aria-label={`Payment option ${idx + 1} details`}
                        placeholder="Account number, merchant code, or instructions"
                        value={opt.details}
                        onChange={(e) =>
                          setDraftOptions((prev) =>
                            prev.map((o) =>
                              o.id === opt.id ? { ...o, details: e.target.value } : o
                            )
                          )
                        }
                        className="w-full rounded border border-[#152852] bg-[#0A1633] px-2 py-1 font-mono text-[11px] text-slate-200 focus:border-[#0099FF]/70 focus:outline-none"
                      />
                    </div>
                  ))
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftOptions(company.paymentOptions);
                      setEditingOptions(false);
                    }}
                    className="rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cleaned = draftOptions
                        .map((o) => ({
                          ...o,
                          label: o.label.trim(),
                          details: o.details.trim(),
                        }))
                        .filter((o) => o.label || o.details);
                      onSavePaymentOptions(cleaned);
                      setEditingOptions(false);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3 py-1 text-[11px] font-semibold text-white hover:brightness-110"
                  >
                    <Check className="h-3 w-3" />
                    <span>Save Options</span>
                  </button>
                </div>
              </div>
            ) : (
              <dl className="mt-4 space-y-2.5 text-xs">
                {company.paymentOptions.filter((o) => o.enabled).length === 0 ? (
                  <div className="rounded border border-dashed border-[#152852] bg-[#040C1E]/60 p-3 text-slate-400">
                    No payment options configured yet. Click <span className="text-[#4CC9FF]">Add Option</span> to add your real bank, mobile money, or payment instructions.
                  </div>
                ) : (
                  company.paymentOptions
                    .filter((o) => o.enabled)
                    .map((opt) => (
                      <div
                        key={opt.id}
                        className="flex justify-between gap-3 border-b border-[#152852] pb-2"
                      >
                        <dt className="text-slate-400 shrink-0">{opt.label || 'Payment'}</dt>
                        <dd className="text-right font-mono text-slate-200 break-words">
                          {opt.details}
                        </dd>
                      </div>
                    ))
                )}
                <div className="flex justify-between gap-3 pt-0.5">
                  <dt className="text-slate-400">Billing Contact</dt>
                  <dd className="text-right font-mono text-slate-200">{company.phone}</dd>
                </div>
              </dl>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('company')}
            className="mt-4 inline-flex items-center justify-between rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-[#4CC9FF] transition-colors"
          >
            <span>Edit Company Data &amp; Payment Methods</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Split Recent Invoices & Receipts Feed */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Recent Invoices */}
        <div className="rounded-lg border border-[#152852] bg-[#0A1633] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#152852] bg-[#060F24] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#38C6FF]" />
              <h2 className="text-sm font-semibold text-slate-100">Recent Invoices</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="text-xs font-medium text-[#4CC9FF] hover:text-sky-300"
            >
              View All ({invoices.length})
            </button>
          </div>

          <div className="divide-y divide-[#152852]">
            {recentInvoices.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-sm text-slate-400">No invoices created yet.</p>
                <button
                  type="button"
                  onClick={onNewInvoice}
                  className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create First Invoice</span>
                </button>
              </div>
            ) : (
              recentInvoices.map((inv) => {
                const client = clientMap.get(inv.clientId);
                const t = calculateInvoiceTotals(inv.lineItems, inv.amountPaid, inv.currency);
                return (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#0D1E45]/55 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onEditInvoice(inv)}
                          className="font-mono text-xs font-semibold text-[#4CC9FF] hover:underline"
                        >
                          {inv.invoiceNumber}
                        </button>
                        <StatusBadge status={inv.status} />
                      </div>
                      <div className="mt-1 truncate text-xs text-slate-300">
                        {client?.name ?? 'Client'} ·{' '}
                        <span className="font-mono text-slate-400">Due {inv.dueDate}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                          {formatCurrency(t.grandTotal, inv.currency)}
                        </div>
                        {t.balanceDue > 0 && inv.status !== 'DRAFT' && (
                          <div className="font-mono text-[11px] text-amber-400 tabular-nums">
                            Bal {formatCurrency(t.balanceDue, inv.currency)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPdfPreview({ type: 'invoice', invoiceId: inv.id })
                        }
                        aria-label={`Preview PDF for ${inv.invoiceNumber}`}
                        className="rounded border border-[#152852] bg-[#050D21] p-1.5 text-slate-300 hover:border-[#0099FF]/50 hover:text-[#4CC9FF]"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent Receipts */}
        <div className="rounded-lg border border-[#152852] bg-[#0A1633] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#152852] bg-[#060F24] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <ReceiptIcon className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-100">Recent Official Receipts</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('receipts')}
              className="text-xs font-medium text-[#4CC9FF] hover:text-sky-300"
            >
              View All ({receipts.length})
            </button>
          </div>

          <div className="divide-y divide-[#152852]">
            {recentReceipts.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-sm text-slate-400">No payment receipts recorded yet.</p>
                <button
                  type="button"
                  onClick={() => onIssueReceipt()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Issue First Receipt</span>
                </button>
              </div>
            ) : (
              recentReceipts.map((rct: Receipt) => {
                const client = clientMap.get(rct.clientId);
                const productSummary = formatReceiptItemsSummary(rct, 1);
                return (
                  <div
                    key={rct.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#0D1E45]/55 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdfPreview({ type: 'receipt', receiptId: rct.id })
                          }
                          className="font-mono text-xs font-semibold text-slate-100 hover:text-emerald-300 hover:underline"
                        >
                          {rct.receiptNumber}
                        </button>
                        <StatusBadge status={rct.status} />
                      </div>
                      <div className="mt-1 truncate text-xs text-slate-300">
                        {client?.name ?? 'Client'} ·{' '}
                        <span className="text-slate-400">
                          {productSummary || formatPaymentMethodLabel(rct.paymentMethod)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                          {formatCurrency(rct.amount, rct.currency)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {rct.paymentDate}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPdfPreview({ type: 'receipt', receiptId: rct.id })
                        }
                        aria-label={`Preview PDF for ${rct.receiptNumber}`}
                        className="rounded border border-[#152852] bg-[#050D21] p-1.5 text-slate-300 hover:border-emerald-500/45 hover:text-emerald-300"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
