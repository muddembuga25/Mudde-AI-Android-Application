import {
  ArrowDown,
  ArrowUp,
  Laptop,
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
  LineItem,
  PaymentMethod,
  Receipt,
  ReceiptStatus,
} from '../types/billing';
import {
  calculateInvoiceTotals,
  calculateLineItemTotals,
  convertCurrency,
  formatCurrency,
  formatLineItemDetails,
  formatPaymentMethodLabel,
} from '../utils/billingMath';

interface ReceiptModalProps {
  db: AppDatabase;
  initialReceipt?: Receipt | null;
  preselectedInvoiceId?: string;
  preselectedClientId?: string;
  preselectedCatalogItem?: CatalogItem | null;
  nextReceiptNumber: string;
  onClose: () => void;
  onQuickCreateClient?: (clientData: Omit<Client, 'id' | 'createdAt'>) => Client;
  onSaveReceipt: (
    payload: {
      receiptNumber: string;
      clientId: string;
      invoiceId?: string;
      currency: CurrencyCode;
      paymentDate: string;
      amount: number;
      paymentMethod: PaymentMethod;
      referenceId: string;
      status: ReceiptStatus;
      lineItems?: LineItem[];
      notes: string;
    },
    existingId?: string
  ) => void;
}

function createEmptyReceiptItem(): LineItem {
  return {
    id: `li-rct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

function createReceiptItemFromCatalog(
  preset: CatalogItem,
  targetCurrency: CurrencyCode,
  rates: Record<CurrencyCode, number>
): LineItem {
  return {
    id: `li-rct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

export function ReceiptModal({
  db,
  initialReceipt,
  preselectedInvoiceId,
  preselectedClientId,
  preselectedCatalogItem,
  nextReceiptNumber,
  onClose,
  onQuickCreateClient,
  onSaveReceipt,
}: ReceiptModalProps) {
  const today = new Date().toISOString().slice(0, 10);

  const initialInvId = initialReceipt?.invoiceId ?? preselectedInvoiceId ?? '';
  const linkedInitialInv = db.invoices.find((i) => i.id === initialInvId);
  const initialInvTotals = linkedInitialInv
    ? calculateInvoiceTotals(
        linkedInitialInv.lineItems,
        linkedInitialInv.amountPaid,
        linkedInitialInv.currency
      )
    : null;

  const initialCurrency: CurrencyCode =
    initialReceipt?.currency ??
    linkedInitialInv?.currency ??
    preselectedCatalogItem?.defaultCurrency ??
    db.company.defaultCurrency;

  const initialLineItems: LineItem[] = (() => {
    if (initialReceipt?.lineItems?.length) {
      return initialReceipt.lineItems;
    }
    if (!initialInvId && preselectedCatalogItem) {
      return [
        createReceiptItemFromCatalog(
          preselectedCatalogItem,
          initialCurrency,
          db.company.exchangeRatesPerUsd
        ),
      ];
    }
    return [];
  })();

  const initialItemsTotals =
    initialLineItems.length > 0
      ? calculateInvoiceTotals(initialLineItems, 0, initialCurrency)
      : null;

  const [receiptNumber, setReceiptNumber] = useState(
    initialReceipt?.receiptNumber ?? nextReceiptNumber
  );
  const [invoiceId, setInvoiceId] = useState(initialInvId);
  const [clientId, setClientId] = useState(
    initialReceipt?.clientId ??
      linkedInitialInv?.clientId ??
      preselectedClientId ??
      db.clients[0]?.id ??
      ''
  );
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const [paymentDate, setPaymentDate] = useState(initialReceipt?.paymentDate ?? today);
  const [lineItems, setLineItems] = useState<LineItem[]>(initialLineItems);
  const [amountSyncedWithItems, setAmountSyncedWithItems] = useState<boolean>(
    !initialReceipt && Boolean(preselectedCatalogItem || initialLineItems.length === 0)
  );
  const [amount, setAmount] = useState<string>(
    initialReceipt
      ? String(initialReceipt.amount)
      : initialInvTotals
        ? String(initialInvTotals.balanceDue)
        : initialItemsTotals
          ? String(initialItemsTotals.grandTotal)
          : ''
  );

  const configuredMethods =
    db.company.paymentMethods.length > 0
      ? db.company.paymentMethods
      : ['Bank Transfer / EFT', 'Mobile Money (MTN)', 'Mobile Money (Airtel)', 'Cash', 'Card / POS'];
  const initialMethodLabel = initialReceipt
    ? formatPaymentMethodLabel(initialReceipt.paymentMethod)
    : configuredMethods[0];
  const methodOptions = Array.from(
    new Set([...configuredMethods, ...(initialMethodLabel ? [initialMethodLabel] : [])])
  );

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initialMethodLabel);
  const [isCustomMethod, setIsCustomMethod] = useState(false);
  const [customMethodText, setCustomMethodText] = useState('');
  const [referenceId, setReferenceId] = useState(initialReceipt?.referenceId ?? '');
  const [status, setStatus] = useState<ReceiptStatus>(
    initialReceipt?.status ?? 'PAID'
  );
  const [notes, setNotes] = useState(initialReceipt?.notes ?? '');
  const [error, setError] = useState('');

  const [showQuickClient, setShowQuickClient] = useState(
    !initialReceipt && db.clients.length === 0 && Boolean(onQuickCreateClient)
  );
  const [qcName, setQcName] = useState('');
  const [qcContact, setQcContact] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcEmail, setQcEmail] = useState('');

  const handleQuickClientSave = () => {
    if (!onQuickCreateClient) return;
    if (!qcName.trim() || !qcContact.trim() || !qcPhone.trim()) {
      setError('Quick-create client requires Name, Contact Person, and Phone.');
      return;
    }
    const created = onQuickCreateClient({
      name: qcName.trim(),
      contactPerson: qcContact.trim(),
      phone: qcPhone.trim(),
      email: qcEmail.trim(),
      billingAddress: '',
      preferredCurrency: currency,
    });
    setClientId(created.id);
    setShowQuickClient(false);
    setQcName('');
    setQcContact('');
    setQcPhone('');
    setQcEmail('');
    setError('');
  };

  const selectedInvoice = invoiceId
    ? db.invoices.find((i) => i.id === invoiceId)
    : undefined;
  const selectedInvoiceTotals = selectedInvoice
    ? calculateInvoiceTotals(
        selectedInvoice.lineItems,
        selectedInvoice.amountPaid,
        selectedInvoice.currency
      )
    : null;

  const standaloneTotals =
    !invoiceId && lineItems.length > 0
      ? calculateInvoiceTotals(lineItems, Number(amount) || 0, currency)
      : null;

  const syncAmountIfLinked = (nextItems: LineItem[], curr: CurrencyCode) => {
    if (!amountSyncedWithItems) return;
    if (nextItems.length === 0) {
      setAmount('');
      return;
    }
    const nextTotals = calculateInvoiceTotals(nextItems, 0, curr);
    setAmount(String(nextTotals.grandTotal));
    if (!initialReceipt && status !== 'REFUNDED') {
      setStatus('PAID');
    }
  };

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    if (nextCurrency === currency) return;
    const convertedItems = lineItems.map((item) => ({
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
    }));
    setLineItems(convertedItems);
    setCurrency(nextCurrency);
    if (!invoiceId && convertedItems.length > 0 && amountSyncedWithItems) {
      const nextTotals = calculateInvoiceTotals(convertedItems, 0, nextCurrency);
      setAmount(String(nextTotals.grandTotal));
    }
  };

  const handleInvoiceSelect = (nextInvId: string) => {
    setInvoiceId(nextInvId);
    if (!nextInvId) {
      if (lineItems.length > 0) {
        const totals = calculateInvoiceTotals(lineItems, 0, currency);
        setAmount(String(totals.grandTotal));
        setAmountSyncedWithItems(true);
      }
      return;
    }
    const inv = db.invoices.find((i) => i.id === nextInvId);
    if (!inv) return;
    const totals = calculateInvoiceTotals(inv.lineItems, inv.amountPaid, inv.currency);
    setClientId(inv.clientId);
    setCurrency(inv.currency);
    if (!initialReceipt) {
      setAmount(String(totals.balanceDue));
      setStatus('PAID');
    }
  };

  const handleAmountChange = (val: string, fromPresetButton: boolean = false) => {
    setAmount(val);
    if (!fromPresetButton && !invoiceId && lineItems.length > 0) {
      const num = Number(val) || 0;
      const itemsGrand = calculateInvoiceTotals(lineItems, 0, currency).grandTotal;
      setAmountSyncedWithItems(Math.abs(num - itemsGrand) < 0.01);
    }
    const num = Number(val) || 0;
    if (selectedInvoiceTotals && !initialReceipt && status !== 'REFUNDED') {
      if (num > 0 && num < selectedInvoiceTotals.balanceDue) {
        setStatus('DEPOSIT');
      } else if (num >= selectedInvoiceTotals.balanceDue) {
        setStatus('PAID');
      }
    } else if (!invoiceId && lineItems.length > 0 && !initialReceipt && status !== 'REFUNDED') {
      const itemsGrand = calculateInvoiceTotals(lineItems, 0, currency).grandTotal;
      if (num > 0 && itemsGrand > 0 && num < itemsGrand - 0.01) {
        setStatus('DEPOSIT');
      } else if (num >= itemsGrand - 0.01) {
        setStatus('PAID');
      }
    }
  };

  const handleAddCatalogProduct = (catalogId: string) => {
    if (!catalogId) return;
    const preset = db.catalog.find((c) => c.id === catalogId);
    if (!preset) return;
    const newItem = createReceiptItemFromCatalog(
      preset,
      currency,
      db.company.exchangeRatesPerUsd
    );
    const nextItems =
      lineItems.length === 1 && !lineItems[0].description.trim() && lineItems[0].unitPrice === 0
        ? [newItem]
        : [...lineItems, newItem];
    setLineItems(nextItems);
    syncAmountIfLinked(nextItems, currency);
  };

  const handleAddBlankProduct = () => {
    const nextItems = [...lineItems, createEmptyReceiptItem()];
    setLineItems(nextItems);
  };

  const updateProductItem = (index: number, patch: Partial<LineItem>) => {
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
    const nextItems = lineItems.map((item, idx) =>
      idx === index ? { ...item, ...safePatch } : item
    );
    setLineItems(nextItems);
    syncAmountIfLinked(nextItems, currency);
  };

  const moveProductItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= lineItems.length) return;
    const next = [...lineItems];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setLineItems(next);
  };

  const removeProductItem = (index: number) => {
    const nextItems = lineItems.filter((_, idx) => idx !== index);
    setLineItems(nextItems);
    if (nextItems.length > 0) {
      syncAmountIfLinked(nextItems, currency);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedNumber = receiptNumber.trim() || nextReceiptNumber;
    const duplicateRct = db.receipts.some(
      (r) =>
        r.id !== initialReceipt?.id &&
        r.receiptNumber.trim().toLowerCase() === resolvedNumber.toLowerCase()
    );
    if (duplicateRct) {
      setError(`Receipt number "${resolvedNumber}" already exists. Use a unique reference number.`);
      return;
    }
    if (!clientId) {
      setError('Please select a client account.');
      return;
    }

    if (!invoiceId && lineItems.length > 0) {
      const hasIncompleteRow = lineItems.some(
        (li) =>
          !li.description.trim() &&
          (li.unitPrice > 0 || li.specs.trim() || li.serialNumber?.trim())
      );
      if (hasIncompleteRow) {
        setError('Each product row requires a product or service description (or remove unused rows).');
        return;
      }
    }

    const validLineItems = !invoiceId
      ? lineItems.filter((li) => li.description.trim().length > 0)
      : [];

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Payment amount must be greater than zero.');
      return;
    }
    const resolvedMethod = isCustomMethod ? customMethodText.trim() : paymentMethod.trim();
    if (!resolvedMethod) {
      setError('Please select or enter a payment method.');
      return;
    }
    onSaveReceipt(
      {
        receiptNumber: resolvedNumber,
        clientId,
        invoiceId: invoiceId || undefined,
        currency,
        paymentDate,
        amount: numericAmount,
        paymentMethod: resolvedMethod,
        referenceId: referenceId.trim(),
        status,
        lineItems: validLineItems.length > 0 ? validLineItems : undefined,
        notes: notes.trim(),
      },
      initialReceipt?.id
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
        className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col rounded-lg border border-[#152852] bg-[#0A1633] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#152852] bg-[#060F24] px-5 py-4">
          <div>
            <h2 id="receipt-modal-title" className="text-base font-semibold text-slate-100">
              {initialReceipt
                ? `Edit Receipt ${initialReceipt.receiptNumber}`
                : 'Issue Official Payment Receipt'}
            </h2>
            <p className="text-[11px] text-slate-400">
              Link an existing invoice or issue a complete standalone direct-sale receipt with products, serials, and tax.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt modal"
            className="rounded p-1 text-slate-400 hover:bg-[#0A1633] hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            {error && (
              <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="rct-num" className="block font-medium text-slate-300 mb-1">
                  Receipt Number
                </label>
                <input
                  id="rct-num"
                  type="text"
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono font-semibold text-emerald-400 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="rct-date" className="block font-medium text-slate-300 mb-1">
                  Payment Date
                </label>
                <input
                  id="rct-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="rct-invoice" className="block font-medium text-slate-300 mb-1">
                  Link to Invoice (Optional — auto-deducts balance)
                </label>
                <select
                  id="rct-invoice"
                  value={invoiceId}
                  onChange={(e) => handleInvoiceSelect(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                >
                  <option value="">Standalone Direct Receipt (No prior invoice — add products below)</option>
                  {db.invoices.map((inv) => {
                    const cl = db.clients.find((c) => c.id === inv.clientId);
                    const t = calculateInvoiceTotals(
                      inv.lineItems,
                      inv.amountPaid,
                      inv.currency
                    );
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {cl?.name ?? 'Client'} (Bal:{' '}
                        {formatCurrency(t.balanceDue, inv.currency)})
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedInvoice && selectedInvoiceTotals && (
                <div className="sm:col-span-2 space-y-2 rounded border border-emerald-500/25 bg-emerald-500/10 p-3 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-200">
                      Invoice Total:{' '}
                      <strong className="font-mono">
                        {formatCurrency(selectedInvoiceTotals.grandTotal, currency)}
                      </strong>{' '}
                      · Remaining:{' '}
                      <strong className="font-mono text-amber-300">
                        {formatCurrency(selectedInvoiceTotals.balanceDue, currency)}
                      </strong>
                    </span>
                    {selectedInvoiceTotals.balanceDue > 0 && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleAmountChange(String(selectedInvoiceTotals.balanceDue), true)
                          }
                          className="rounded border border-emerald-500/40 bg-[#0A1633] px-2 py-0.5 font-medium text-emerald-300 hover:bg-emerald-500/20"
                        >
                          Full Balance
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleAmountChange(
                              String(
                                currency === 'UGX'
                                  ? Math.round(selectedInvoiceTotals.balanceDue / 2)
                                  : Math.round((selectedInvoiceTotals.balanceDue / 2) * 100) /
                                      100
                              ),
                              true
                            )
                          }
                          className="rounded border border-[#152852] bg-[#0A1633] px-2 py-0.5 font-medium text-slate-200 hover:border-[#0099FF]/50"
                        >
                          50% Deposit
                        </button>
                      </div>
                    )}
                  </div>
                  {selectedInvoice.lineItems.length > 0 && (
                    <div className="border-t border-emerald-500/20 pt-1.5 text-slate-300">
                      <span className="font-semibold text-emerald-300">Invoice Items: </span>
                      {selectedInvoice.lineItems
                        .map((li) => {
                          const d = formatLineItemDetails(li);
                          return `${li.description} ×${li.quantity}${d ? ` (${d})` : ''}`;
                        })
                        .join(' · ')}
                    </div>
                  )}
                </div>
              )}

              <div className="sm:col-span-2 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rct-client" className="block font-medium text-slate-300">
                    Client *
                  </label>
                  {onQuickCreateClient && !invoiceId && (
                    <button
                      type="button"
                      onClick={() => setShowQuickClient((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4CC9FF] hover:text-white"
                    >
                      <UserPlus className="h-3 w-3" />
                      <span>{showQuickClient ? 'Select Existing' : '+ Quick-Create Client'}</span>
                    </button>
                  )}
                </div>

                {showQuickClient && onQuickCreateClient ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-md border border-[#0099FF]/35 bg-[#040C1E] p-3">
                    <input
                      type="text"
                      placeholder="Organization / Client Name *"
                      aria-label="Quick-create receipt client name"
                      value={qcName}
                      onChange={(e) => setQcName(e.target.value)}
                      className="sm:col-span-2 rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Contact Person *"
                      aria-label="Quick-create receipt contact person"
                      value={qcContact}
                      onChange={(e) => setQcContact(e.target.value)}
                      className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Phone / WhatsApp *"
                      aria-label="Quick-create receipt phone"
                      value={qcPhone}
                      onChange={(e) => setQcPhone(e.target.value)}
                      className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                    />
                    <input
                      type="email"
                      placeholder="Email (optional)"
                      aria-label="Quick-create receipt email"
                      value={qcEmail}
                      onChange={(e) => setQcEmail(e.target.value)}
                      className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleQuickClientSave}
                      className="rounded bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3 py-1.5 font-semibold text-white hover:brightness-110"
                    >
                      Save &amp; Select Client
                    </button>
                  </div>
                ) : (
                  <select
                    id="rct-client"
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    disabled={Boolean(invoiceId)}
                    className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 disabled:opacity-70 focus:border-[#0099FF]/70 focus:outline-none"
                  >
                    <option value="">Select client...</option>
                    {db.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.contactPerson})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Standalone Product / Direct Sale Options */}
            {!invoiceId && (
              <section
                aria-label="Receipt Product Items"
                className="rounded-lg border border-[#152852] bg-[#040C1E] p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Laptop className="h-4 w-4 text-emerald-400" />
                    <div>
                      <h3 className="font-semibold text-slate-100">
                        Products &amp; Items Sold (Direct Sale Receipt)
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Select hardware from catalog or add custom items when a client starts directly with a receipt.
                      </p>
                    </div>
                  </div>

                  <div className="flex w-full sm:w-auto flex-wrap items-center gap-2 min-w-0">
                    {db.catalog.length > 0 && (
                      <select
                        aria-label="Insert product from catalog into receipt"
                        value=""
                        onChange={(e) => handleAddCatalogProduct(e.target.value)}
                        className="w-full sm:w-auto max-w-full min-w-0 rounded-md border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500/70 focus:outline-none"
                      >
                        <option value="">+ Select Product from Catalog...</option>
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
                      onClick={handleAddBlankProduct}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-medium text-emerald-300 hover:bg-emerald-500/20 shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Product</span>
                    </button>
                  </div>
                </div>

                {lineItems.length === 0 ? (
                  <div className="rounded border border-dashed border-[#152852] bg-[#0A1633]/60 px-3 py-3 text-[11px] text-slate-400">
                    No products attached yet. Use <span className="text-emerald-300">+ Select Product from Catalog</span> or{' '}
                    <span className="text-emerald-300">Add Product</span> above to itemize hardware, specs, serial numbers, and tax directly on this receipt—or enter an amount below for an unitemized payment receipt.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {lineItems.map((item, idx) => {
                      const lineCalc = calculateLineItemTotals(item, currency);
                      return (
                        <div
                          key={item.id}
                          className="grid grid-cols-1 md:grid-cols-12 gap-2 items-start rounded-md border border-[#152852] bg-[#0A1633] p-3"
                        >
                          <div className="md:col-span-5 space-y-1.5">
                            <input
                              type="text"
                              aria-label={`Receipt product ${idx + 1} description`}
                              placeholder='Product / Mac / AI Laptop or service *'
                              value={item.description}
                              onChange={(e) =>
                                updateProductItem(idx, { description: e.target.value })
                              }
                              className="w-full rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                            />
                            <input
                              type="text"
                              aria-label={`Receipt product ${idx + 1} specs`}
                              placeholder="Specs (e.g. M4 Pro · 24GB RAM · 1TB SSD)"
                              value={item.specs}
                              onChange={(e) =>
                                updateProductItem(idx, { specs: e.target.value })
                              }
                              className="w-full rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1 text-[11px] text-slate-300 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                aria-label={`Receipt product ${idx + 1} serial number`}
                                placeholder="Serial No. / S/N"
                                value={item.serialNumber ?? ''}
                                onChange={(e) =>
                                  updateProductItem(idx, { serialNumber: e.target.value })
                                }
                                className="w-full rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1 font-mono text-[11px] text-slate-300 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                              />
                              <input
                                type="text"
                                aria-label={`Receipt product ${idx + 1} warranty`}
                                placeholder="Warranty (e.g. 12 Months)"
                                value={item.warranty ?? ''}
                                onChange={(e) =>
                                  updateProductItem(idx, { warranty: e.target.value })
                                }
                                className="w-full rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1 text-[11px] text-slate-300 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 md:contents gap-2">
                            <div className="md:col-span-1">
                              <label className="block text-[10px] text-slate-400 mb-0.5">Qty</label>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`Receipt product ${idx + 1} quantity`}
                                value={item.quantity}
                                onChange={(e) =>
                                  updateProductItem(idx, {
                                    quantity: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-full rounded border border-[#152852] bg-[#040C1E] px-2 py-1.5 text-right font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                              />
                            </div>

                            <div className="md:col-span-2">
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Price ({currency})
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`Receipt product ${idx + 1} unit price`}
                                value={item.unitPrice}
                                onChange={(e) =>
                                  updateProductItem(idx, {
                                    unitPrice: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-full rounded border border-[#152852] bg-[#040C1E] px-2 py-1.5 text-right font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                              />
                            </div>

                            <div className="md:col-span-1">
                              <label className="block text-[10px] text-slate-400 mb-0.5">Disc%</label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="any"
                                aria-label={`Receipt product ${idx + 1} discount percentage`}
                                value={item.discountPercent}
                                onChange={(e) =>
                                  updateProductItem(idx, {
                                    discountPercent: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-full rounded border border-[#152852] bg-[#040C1E] px-2 py-1.5 text-right font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                              />
                            </div>

                            <div className="md:col-span-1">
                              <label className="block text-[10px] text-slate-400 mb-0.5">Tax%</label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="any"
                                aria-label={`Receipt product ${idx + 1} tax percentage`}
                                value={item.taxPercent}
                                onChange={(e) =>
                                  updateProductItem(idx, {
                                    taxPercent: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-full rounded border border-[#152852] bg-[#040C1E] px-2 py-1.5 text-right font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="md:col-span-2 flex items-center justify-between md:flex-col md:items-end gap-1.5">
                            <div className="text-right">
                              <div className="text-[10px] text-slate-400">Line Total</div>
                              <div className="font-mono font-semibold text-emerald-300 tabular-nums">
                                {formatCurrency(lineCalc.lineTotal, currency)}
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => moveProductItem(idx, -1)}
                                disabled={idx === 0}
                                aria-label={`Move receipt product ${idx + 1} up`}
                                className="rounded border border-[#152852] p-1 text-slate-400 hover:border-[#0099FF]/50 hover:text-slate-100 disabled:opacity-30"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveProductItem(idx, 1)}
                                disabled={idx === lineItems.length - 1}
                                aria-label={`Move receipt product ${idx + 1} down`}
                                className="rounded border border-[#152852] p-1 text-slate-400 hover:border-[#0099FF]/50 hover:text-slate-100 disabled:opacity-30"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeProductItem(idx)}
                                aria-label={`Remove receipt product ${idx + 1}`}
                                className="rounded border border-[#152852] p-1 text-slate-400 hover:text-rose-400"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {standaloneTotals && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-[11px]">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300">
                          <span>
                            Subtotal:{' '}
                            <strong className="font-mono text-slate-100">
                              {formatCurrency(standaloneTotals.subtotal, currency)}
                            </strong>
                          </span>
                          {standaloneTotals.totalDiscount > 0 && (
                            <span>
                              Discount:{' '}
                              <strong className="font-mono text-slate-100">
                                -{formatCurrency(standaloneTotals.totalDiscount, currency)}
                              </strong>
                            </span>
                          )}
                          <span>
                            Tax:{' '}
                            <strong className="font-mono text-slate-100">
                              {formatCurrency(standaloneTotals.totalTax, currency)}
                            </strong>
                          </span>
                          <span>
                            Items Total:{' '}
                            <strong className="font-mono text-emerald-300">
                              {formatCurrency(standaloneTotals.grandTotal, currency)}
                            </strong>
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAmountSyncedWithItems(true);
                              handleAmountChange(String(standaloneTotals.grandTotal), true);
                            }}
                            className="rounded border border-emerald-500/40 bg-[#0A1633] px-2.5 py-1 font-medium text-emerald-300 hover:bg-emerald-500/20"
                          >
                            Use Items Total
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAmountSyncedWithItems(false);
                              const half =
                                currency === 'UGX'
                                  ? Math.round(standaloneTotals.grandTotal / 2)
                                  : Math.round((standaloneTotals.grandTotal / 2) * 100) / 100;
                              handleAmountChange(String(half), true);
                              setStatus('DEPOSIT');
                            }}
                            className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1 font-medium text-slate-200 hover:border-[#0099FF]/50"
                          >
                            50% Deposit
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="rct-curr" className="block font-medium text-slate-300 mb-1">
                  Currency
                </label>
                <select
                  id="rct-curr"
                  value={currency}
                  disabled={Boolean(invoiceId)}
                  onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 disabled:opacity-70 focus:border-[#0099FF]/70 focus:outline-none"
                >
                  <option value="UGX">UGX</option>
                  <option value="USD">USD</option>
                  <option value="ZAR">ZAR</option>
                </select>
              </div>

              <div>
                <label htmlFor="rct-amt" className="block font-medium text-slate-300 mb-1">
                  Amount Received *
                </label>
                <input
                  id="rct-amt"
                  type="number"
                  required
                  min={0.01}
                  step="any"
                  value={amount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono font-semibold text-emerald-400 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                />
                {selectedInvoiceTotals &&
                  !initialReceipt &&
                  Number(amount) > selectedInvoiceTotals.balanceDue + 0.01 && (
                    <p className="mt-1 text-[11px] text-amber-400">
                      Exceeds remaining balance by{' '}
                      <span className="font-mono">
                        {formatCurrency(
                          Number(amount) - selectedInvoiceTotals.balanceDue,
                          currency
                        )}
                      </span>
                      .
                    </p>
                  )}
                {standaloneTotals &&
                  standaloneTotals.grandTotal > 0 &&
                  Number(amount) > 0 &&
                  Number(amount) < standaloneTotals.grandTotal - 0.01 && (
                    <p className="mt-1 text-[11px] text-amber-400">
                      Partial deposit — remaining balance on items:{' '}
                      <span className="font-mono">
                        {formatCurrency(
                          standaloneTotals.grandTotal - Number(amount),
                          currency
                        )}
                      </span>
                    </p>
                  )}
              </div>

              <div>
                <label htmlFor="rct-method" className="block font-medium text-slate-300 mb-1">
                  Payment Method
                </label>
                <select
                  id="rct-method"
                  value={isCustomMethod ? '__CUSTOM__' : paymentMethod}
                  onChange={(e) => {
                    if (e.target.value === '__CUSTOM__') {
                      setIsCustomMethod(true);
                    } else {
                      setIsCustomMethod(false);
                      setPaymentMethod(e.target.value);
                    }
                  }}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                >
                  {methodOptions.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Custom payment method...</option>
                </select>
                {isCustomMethod && (
                  <input
                    type="text"
                    aria-label="Custom payment method"
                    placeholder="Enter custom payment method..."
                    value={customMethodText}
                    onChange={(e) => setCustomMethodText(e.target.value)}
                    className="mt-2 w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label htmlFor="rct-ref" className="block font-medium text-slate-300 mb-1">
                  Transaction / Reference ID
                </label>
                <input
                  id="rct-ref"
                  type="text"
                  value={referenceId}
                  onChange={(e) => setReferenceId(e.target.value)}
                  placeholder="Bank ref, MoMo ID, or receipt code"
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="rct-status" className="block font-medium text-slate-300 mb-1">
                  Receipt Status
                </label>
                <select
                  id="rct-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ReceiptStatus)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                >
                  <option value="PAID">Paid (Payment Confirmed)</option>
                  <option value="DEPOSIT">Deposit / Partial Payment</option>
                  <option value="REFUNDED">Refunded</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="rct-notes" className="block font-medium text-slate-300 mb-1">
                  Notes / Remarks
                </label>
                <textarea
                  id="rct-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery note, hardware condition, warranty, or payment remarks..."
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#152852] bg-[#060F24] px-5 py-3.5 text-xs">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#152852] bg-[#040C1E] px-4 py-2 font-medium text-slate-300 hover:border-[#0099FF]/50 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
            >
              {initialReceipt ? 'Update Receipt' : 'Issue Official Receipt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

