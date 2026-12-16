import {
  ArrowDown,
  ArrowUp,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AppDatabase,
  CatalogItem,
  Client,
  CurrencyCode,
  Invoice,
  InvoiceStatus,
  LineItem,
} from '../types/billing';
import {
  calculateInvoiceTotals,
  calculateLineItemTotals,
  convertCurrency,
  formatCurrency,
} from '../utils/billingMath';

interface InvoiceModalProps {
  db: AppDatabase;
  initialInvoice?: Invoice | null;
  preselectedClientId?: string;
  preselectedCatalogItem?: CatalogItem | null;
  nextInvoiceNumber: string;
  onClose: () => void;
  onQuickCreateClient: (clientData: Omit<Client, 'id' | 'createdAt'>) => Client;
  onSaveInvoice: (
    payload: {
      invoiceNumber: string;
      clientId: string;
      currency: CurrencyCode;
      issueDate: string;
      dueDate: string;
      status: InvoiceStatus;
      lineItems: LineItem[];
      notes: string;
      terms: string;
    },
    existingId?: string
  ) => void;
}

function createEmptyLineItem(): LineItem {
  return {
    id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description: '',
    specs: '',
    serialNumber: '',
    warranty: '',
    quantity: 1,
    unitPrice: 0,
    discountPercent: 0,
    taxPercent: 18,
  };
}

function createLineItemFromCatalog(
  preset: CatalogItem,
  targetCurrency: CurrencyCode,
  rates: Record<CurrencyCode, number>
): LineItem {
  return {
    id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description: preset.name,
    specs: preset.specs,
    serialNumber: '',
    warranty: preset.warranty ?? '',
    quantity: 1,
    unitPrice: convertCurrency(preset.unitPrice, preset.defaultCurrency, targetCurrency, rates),
    discountPercent: 0,
    taxPercent: preset.defaultTaxPercent,
  };
}

export function InvoiceModal({
  db,
  initialInvoice,
  preselectedClientId,
  preselectedCatalogItem,
  nextInvoiceNumber,
  onClose,
  onQuickCreateClient,
  onSaveInvoice,
}: InvoiceModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const defaultClientId =
    initialInvoice?.clientId ?? preselectedClientId ?? db.clients[0]?.id ?? '';
  const defaultClient = db.clients.find((c) => c.id === defaultClientId);
  const initialCurrency: CurrencyCode =
    initialInvoice?.currency ??
    defaultClient?.preferredCurrency ??
    preselectedCatalogItem?.defaultCurrency ??
    db.company.defaultCurrency;

  const [invoiceNumber, setInvoiceNumber] = useState(
    initialInvoice?.invoiceNumber ?? nextInvoiceNumber
  );
  const [clientId, setClientId] = useState(defaultClientId);
  const [clientSearch, setClientSearch] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const [issueDate, setIssueDate] = useState(initialInvoice?.issueDate ?? today);
  const [dueDate, setDueDate] = useState(initialInvoice?.dueDate ?? in14Days);
  const [lineItems, setLineItems] = useState<LineItem[]>(() => {
    if (initialInvoice?.lineItems.length) return initialInvoice.lineItems;
    if (preselectedCatalogItem) {
      return [
        createLineItemFromCatalog(
          preselectedCatalogItem,
          initialCurrency,
          db.company.exchangeRatesPerUsd
        ),
      ];
    }
    return [createEmptyLineItem()];
  });
  const [notes, setNotes] = useState(initialInvoice?.notes ?? '');
  const [terms, setTerms] = useState(initialInvoice?.terms ?? db.company.defaultTerms);
  const [error, setError] = useState('');

  // Inline quick-create client state
  const [showQuickClient, setShowQuickClient] = useState(db.clients.length === 0);
  const [qcName, setQcName] = useState('');
  const [qcContact, setQcContact] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcEmail, setQcEmail] = useState('');
  const [qcAddress, setQcAddress] = useState('');

  const selectedClient = db.clients.find((c) => c.id === clientId);
  const filteredClients = db.clients.filter((c) => {
    if (!clientSearch.trim()) return true;
    const q = clientSearch.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.contactPerson.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
    );
  });

  const totals = calculateInvoiceTotals(
    lineItems,
    initialInvoice?.amountPaid ?? 0,
    currency
  );

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    if (nextCurrency === currency) return;
    setLineItems((prev) =>
      prev.map((item) => ({
        ...item,
        unitPrice:
          item.unitPrice > 0
            ? convertCurrency(
                item.unitPrice,
                currency,
                nextCurrency,
                db.company.exchangeRatesPerUsd
              )
            : 0,
      }))
    );
    setCurrency(nextCurrency);
  };

  const handleSelectClient = (newClientId: string) => {
    setClientId(newClientId);
    const found = db.clients.find((c) => c.id === newClientId);
    if (found && !initialInvoice) {
      handleCurrencyChange(found.preferredCurrency);
    }
  };

  const handleQuickClientSave = () => {
    if (!qcName.trim() || !qcContact.trim() || !qcPhone.trim()) {
      setError('Quick-create client requires Name, Contact Person, and Phone.');
      return;
    }
    const created = onQuickCreateClient({
      name: qcName.trim(),
      contactPerson: qcContact.trim(),
      phone: qcPhone.trim(),
      email: qcEmail.trim(),
      billingAddress: qcAddress.trim(),
      preferredCurrency: currency,
    });
    setClientId(created.id);
    setShowQuickClient(false);
    setQcName('');
    setQcContact('');
    setQcPhone('');
    setQcEmail('');
    setQcAddress('');
    setError('');
  };

  const handleAddPreset = (catalogId: string) => {
    if (!catalogId) return;
    const preset = db.catalog.find((c) => c.id === catalogId);
    if (!preset) return;
    const newItem = createLineItemFromCatalog(
      preset,
      currency,
      db.company.exchangeRatesPerUsd
    );
    setLineItems((prev) =>
      prev.length === 1 && !prev[0].description.trim() && prev[0].unitPrice === 0
        ? [newItem]
        : [...prev, newItem]
    );
  };

  const updateLineItem = (index: number, patch: Partial<LineItem>) => {
    const safePatch: Partial<LineItem> = { ...patch };
    if (safePatch.quantity !== undefined) {
      safePatch.quantity = Math.max(0, safePatch.quantity);
    }
    if (safePatch.unitPrice !== undefined) {
      safePatch.unitPrice = Math.max(0, safePatch.unitPrice);
    }
    if (safePatch.discountPercent !== undefined) {
      safePatch.discountPercent = Math.min(100, Math.max(0, safePatch.discountPercent));
    }
    if (safePatch.taxPercent !== undefined) {
      safePatch.taxPercent = Math.min(100, Math.max(0, safePatch.taxPercent));
    }
    setLineItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...safePatch } : item))
    );
  };

  const moveLineItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= lineItems.length) return;
    setLineItems((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const removeLineItem = (index: number) => {
    if (lineItems.length <= 1) return;
    setLineItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const submitWithStatus = (targetStatus: InvoiceStatus) => {
    const resolvedNumber = invoiceNumber.trim() || nextInvoiceNumber;
    const duplicateInv = db.invoices.some(
      (inv) =>
        inv.id !== initialInvoice?.id &&
        inv.invoiceNumber.trim().toLowerCase() === resolvedNumber.toLowerCase()
    );
    if (duplicateInv) {
      setError(`Invoice number "${resolvedNumber}" already exists. Use a unique reference number.`);
      return;
    }
    if (!clientId) {
      setError('Please select or quick-create a client before saving the invoice.');
      return;
    }
    if (issueDate && dueDate && dueDate < issueDate) {
      setError('Due date cannot be earlier than the issue date.');
      return;
    }
    const validItems = lineItems.filter((li) => li.description.trim().length > 0);
    if (validItems.length === 0) {
      setError('Add at least one line item with a description.');
      return;
    }
    onSaveInvoice(
      {
        invoiceNumber: resolvedNumber,
        clientId,
        currency,
        issueDate,
        dueDate,
        status: targetStatus,
        lineItems: validItems,
        notes: notes.trim(),
        terms: terms.trim(),
      },
      initialInvoice?.id
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-modal-title"
        className="relative z-10 flex max-h-[94vh] w-full max-w-5xl flex-col rounded-lg border border-[#152852] bg-[#050D21] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#152852] bg-[#060F24] px-5 py-4">
          <div>
            <h2 id="invoice-modal-title" className="text-base font-semibold text-slate-100">
              {initialInvoice
                ? `Edit Invoice ${initialInvoice.invoiceNumber}`
                : 'Create New Invoice'}
            </h2>
            <p className="text-xs text-slate-400">
              {db.company.businessName} · {db.company.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice builder"
            className="rounded p-1.5 text-slate-400 hover:bg-[#0A1633] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {error && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-300">
              {error}
            </div>
          )}

          {/* Top Grid: Client Selection + Document Metadata */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Client Selector */}
            <div className="lg:col-span-7 rounded-lg border border-[#152852] bg-[#0A1633] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200">Client Account</span>
                <button
                  type="button"
                  onClick={() => setShowQuickClient((v) => !v)}
                  className="inline-flex items-center gap-1 text-[#4CC9FF] hover:text-white font-medium"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{showQuickClient ? 'Cancel Quick-Create' : '+ Quick-Create Client'}</span>
                </button>
              </div>

              {showQuickClient ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded border border-[#0099FF]/35 bg-[#040C1E] p-3">
                  <input
                    type="text"
                    placeholder="Organization / Client Name *"
                    aria-label="Quick-create client name"
                    value={qcName}
                    onChange={(e) => setQcName(e.target.value)}
                    className="sm:col-span-2 rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Contact Person *"
                    aria-label="Quick-create contact person"
                    value={qcContact}
                    onChange={(e) => setQcContact(e.target.value)}
                    className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Phone / WhatsApp *"
                    aria-label="Quick-create phone"
                    value={qcPhone}
                    onChange={(e) => setQcPhone(e.target.value)}
                    className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                  />
                  <input
                    type="email"
                    placeholder="Email"
                    aria-label="Quick-create email"
                    value={qcEmail}
                    onChange={(e) => setQcEmail(e.target.value)}
                    className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Billing Address"
                    aria-label="Quick-create billing address"
                    value={qcAddress}
                    onChange={(e) => setQcAddress(e.target.value)}
                    className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                  />
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleQuickClientSave}
                      className="rounded bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3 py-1.5 font-semibold text-white hover:from-[#0088FF] hover:to-[#005CE6] shadow-sm shadow-[#0066FF]/20"
                    >
                      Save & Select Client
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="search"
                      aria-label="Search existing clients"
                      placeholder="Filter client list..."
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      className="rounded-md border border-[#152852] bg-[#040C1E] px-3 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                    />
                    <select
                      aria-label="Select Client"
                      value={clientId}
                      onChange={(e) => handleSelectClient(e.target.value)}
                      className="rounded-md border border-[#152852] bg-[#040C1E] px-3 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                    >
                      <option value="">Select client...</option>
                      {filteredClients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedClient && (
                    <div className="rounded border border-[#152852] bg-[#040C1E] px-3 py-2 text-[11px] text-slate-300">
                      <span className="font-medium text-slate-100">
                        {selectedClient.contactPerson}
                      </span>{' '}
                      · <span className="font-mono">{selectedClient.phone}</span> ·{' '}
                      {selectedClient.email}
                      <div className="text-slate-400 mt-0.5">
                        {selectedClient.billingAddress}
                        {selectedClient.tin ? ` · TIN: ${selectedClient.tin}` : ''}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Metadata */}
            <div className="lg:col-span-5 rounded-lg border border-[#152852] bg-[#0A1633] p-4 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="inv-num" className="block font-medium text-slate-400 mb-1">
                  Invoice Number
                </label>
                <input
                  id="inv-num"
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 font-mono font-semibold text-[#4CC9FF] focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="inv-curr" className="block font-medium text-slate-400 mb-1">
                  Currency
                </label>
                <select
                  id="inv-curr"
                  value={currency}
                  onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                >
                  <option value="UGX">UGX</option>
                  <option value="USD">USD</option>
                  <option value="ZAR">ZAR</option>
                </select>
              </div>
              <div>
                <label htmlFor="inv-issue" className="block font-medium text-slate-400 mb-1">
                  Issue Date
                </label>
                <input
                  id="inv-issue"
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="inv-due" className="block font-medium text-slate-400 mb-1">
                  Due Date
                </label>
                <input
                  id="inv-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Line Item Builder */}
          <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-slate-200">Line Items</h3>
              <div className="flex flex-wrap items-center gap-2">
                {db.catalog.length > 0 && (
                  <select
                    aria-label="Insert item from catalog presets"
                    value=""
                    onChange={(e) => handleAddPreset(e.target.value)}
                    className="rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#0099FF]/70 focus:outline-none"
                  >
                    <option value="">+ Insert Catalog Preset...</option>
                    {db.catalog.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.sku} — {cat.name} (
                        {formatCurrency(cat.unitPrice, cat.defaultCurrency)})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setLineItems((prev) => [...prev, createEmptyLineItem()])}
                  className="inline-flex items-center gap-1 rounded-md border border-[#152852] bg-[#040C1E] px-3 py-1.5 font-medium text-[#4CC9FF] hover:border-[#0099FF]/50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Blank Row</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {lineItems.map((item, idx) => {
                const lineCalc = calculateLineItemTotals(item, currency);
                return (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2 items-start rounded-md border border-[#152852] bg-[#040C1E] p-3"
                  >
                    <div className="md:col-span-5 space-y-1.5">
                      <input
                        type="text"
                        aria-label={`Item ${idx + 1} description`}
                        placeholder='Mac / AI-Ready Laptop model or service *'
                        value={item.description}
                        onChange={(e) =>
                          updateLineItem(idx, { description: e.target.value })
                        }
                        className="w-full rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                      />
                      <input
                        type="text"
                        aria-label={`Item ${idx + 1} specs or serial`}
                        placeholder="Specs (e.g. M4 Pro · 24GB RAM · 1TB SSD · RTX 4070)"
                        value={item.specs}
                        onChange={(e) => updateLineItem(idx, { specs: e.target.value })}
                        className="w-full rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1 text-[11px] text-slate-300 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          aria-label={`Item ${idx + 1} serial number`}
                          placeholder="Serial No. / S/N (optional)"
                          value={item.serialNumber ?? ''}
                          onChange={(e) =>
                            updateLineItem(idx, { serialNumber: e.target.value })
                          }
                          className="w-full rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1 font-mono text-[11px] text-slate-300 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                        />
                        <input
                          type="text"
                          aria-label={`Item ${idx + 1} warranty`}
                          placeholder="Warranty (e.g. 12 Months)"
                          value={item.warranty ?? ''}
                          onChange={(e) =>
                            updateLineItem(idx, { warranty: e.target.value })
                          }
                          className="w-full rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1 text-[11px] text-slate-300 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="md:col-span-1">
                      <label className="block text-[10px] text-slate-400 mb-0.5">Qty</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        aria-label={`Item ${idx + 1} quantity`}
                        value={item.quantity}
                        onChange={(e) =>
                          updateLineItem(idx, { quantity: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded border border-[#152852] bg-[#0A1633] px-2 py-1.5 text-right font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Unit Price ({currency})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        aria-label={`Item ${idx + 1} unit price`}
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateLineItem(idx, { unitPrice: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded border border-[#152852] bg-[#0A1633] px-2 py-1.5 text-right font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-1">
                      <label className="block text-[10px] text-slate-400 mb-0.5">Disc%</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        aria-label={`Item ${idx + 1} discount percentage`}
                        value={item.discountPercent}
                        onChange={(e) =>
                          updateLineItem(idx, {
                            discountPercent: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded border border-[#152852] bg-[#0A1633] px-2 py-1.5 text-right font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-1">
                      <label className="block text-[10px] text-slate-400 mb-0.5">Tax%</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        aria-label={`Item ${idx + 1} tax percentage`}
                        value={item.taxPercent}
                        onChange={(e) =>
                          updateLineItem(idx, { taxPercent: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded border border-[#152852] bg-[#0A1633] px-2 py-1.5 text-right font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-2 flex items-center justify-between md:flex-col md:items-end gap-1.5">
                      <div className="text-right">
                        <div className="text-[10px] text-slate-400">Line Total</div>
                        <div className="font-mono font-semibold text-slate-100 tabular-nums">
                          {formatCurrency(lineCalc.lineTotal, currency)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveLineItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move item ${idx + 1} up`}
                          className="rounded border border-[#152852] p-1 text-slate-400 hover:border-[#0099FF]/50 hover:text-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLineItem(idx, 1)}
                          disabled={idx === lineItems.length - 1}
                          aria-label={`Move item ${idx + 1} down`}
                          className="rounded border border-[#152852] p-1 text-slate-400 hover:border-[#0099FF]/50 hover:text-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeLineItem(idx)}
                          disabled={lineItems.length <= 1}
                          aria-label={`Remove item ${idx + 1}`}
                          className="rounded border border-[#152852] p-1 text-slate-400 hover:text-rose-400 disabled:opacity-30"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Notes + Live Calculation Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-3 rounded-lg border border-[#152852] bg-[#0A1633] p-4">
              <div>
                <label htmlFor="inv-notes" className="block font-medium text-slate-300 mb-1">
                  Invoice Notes
                </label>
                <textarea
                  id="inv-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Project milestone details, delivery schedule, or hardware serial notes..."
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="inv-terms" className="block font-medium text-slate-300 mb-1">
                  Payment Terms
                </label>
                <textarea
                  id="inv-terms"
                  rows={2}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
            </div>

            <div className="lg:col-span-5 rounded-lg border border-[#152852] bg-[#0A1633] p-4 space-y-2.5">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {formatCurrency(totals.subtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Discount</span>
                <span className="font-mono tabular-nums text-slate-200">
                  -{formatCurrency(totals.totalDiscount, currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Tax / VAT</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {formatCurrency(totals.totalTax, currency)}
                </span>
              </div>
              <div className="border-t border-[#152852] pt-2.5 flex justify-between text-sm font-semibold text-slate-100">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.grandTotal, currency)}
                </span>
              </div>
              <div className="flex justify-between text-emerald-400">
                <span>Amount Paid</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.amountPaid, currency)}
                </span>
              </div>
              <div className="border-t border-[#152852] pt-2.5 flex justify-between text-sm font-semibold">
                <span className="text-slate-200">Balance Due</span>
                <span
                  className={`font-mono tabular-nums ${
                    totals.balanceDue > 0 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {formatCurrency(totals.balanceDue, currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#152852] bg-[#060F24] px-5 py-3.5 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#152852] bg-[#040C1E] px-4 py-2 font-medium text-slate-300 hover:border-[#0099FF]/50 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => submitWithStatus('DRAFT')}
            className="rounded-md border border-[#152852] bg-[#040C1E] px-4 py-2 font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-white"
          >
            Save as Draft
          </button>
          <button
            type="button"
            onClick={() => submitWithStatus('SENT')}
            className="rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-4 py-2 font-semibold text-white hover:from-[#0088FF] hover:to-[#005CE6] shadow-sm shadow-[#0066FF]/20"
          >
            {initialInvoice ? 'Save & Update Invoice' : 'Issue Invoice'}
          </button>
        </div>
      </div>
    </div>
  );
}
