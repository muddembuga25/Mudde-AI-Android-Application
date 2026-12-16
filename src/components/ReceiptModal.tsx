import { UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import type {
  AppDatabase,
  Client,
  CurrencyCode,
  PaymentMethod,
  Receipt,
  ReceiptStatus,
} from '../types/billing';
import {
  calculateInvoiceTotals,
  formatCurrency,
  formatPaymentMethodLabel,
} from '../utils/billingMath';

interface ReceiptModalProps {
  db: AppDatabase;
  initialReceipt?: Receipt | null;
  preselectedInvoiceId?: string;
  preselectedClientId?: string;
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
      notes: string;
    },
    existingId?: string
  ) => void;
}

export function ReceiptModal({
  db,
  initialReceipt,
  preselectedInvoiceId,
  preselectedClientId,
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
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialReceipt?.currency ?? linkedInitialInv?.currency ?? db.company.defaultCurrency
  );
  const [paymentDate, setPaymentDate] = useState(initialReceipt?.paymentDate ?? today);
  const [amount, setAmount] = useState<string>(
    initialReceipt
      ? String(initialReceipt.amount)
      : initialInvTotals
        ? String(initialInvTotals.balanceDue)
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

  const handleInvoiceSelect = (nextInvId: string) => {
    setInvoiceId(nextInvId);
    if (!nextInvId) return;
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

  const handleAmountChange = (val: string) => {
    setAmount(val);
    const num = Number(val) || 0;
    if (selectedInvoiceTotals && !initialReceipt && status !== 'REFUNDED') {
      if (num > 0 && num < selectedInvoiceTotals.balanceDue) {
        setStatus('DEPOSIT');
      } else if (num >= selectedInvoiceTotals.balanceDue) {
        setStatus('PAID');
      }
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
    const numericAmount = Number(amount);
    if (!clientId) {
      setError('Please select a client account.');
      return;
    }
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
        notes: notes.trim(),
      },
      initialReceipt?.id
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
        className="relative z-10 w-full max-w-xl rounded-lg border border-[#152852] bg-[#0A1633] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#152852] bg-[#060F24] px-5 py-4">
          <h2 id="receipt-modal-title" className="text-base font-semibold text-slate-100">
            {initialReceipt
              ? `Edit Receipt ${initialReceipt.receiptNumber}`
              : 'Issue Official Payment Receipt'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt modal"
            className="rounded p-1 text-slate-400 hover:bg-[#0A1633] hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs max-h-[85vh] overflow-y-auto">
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
                <option value="">Standalone Receipt (Not linked to an invoice)</option>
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

            {selectedInvoiceTotals && (
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px]">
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
                        handleAmountChange(String(selectedInvoiceTotals.balanceDue))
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
                          )
                        )
                      }
                      className="rounded border border-[#152852] bg-[#0A1633] px-2 py-0.5 font-medium text-slate-200 hover:border-[#0099FF]/50"
                    >
                      50% Deposit
                    </button>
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

            <div>
              <label htmlFor="rct-curr" className="block font-medium text-slate-300 mb-1">
                Currency
              </label>
              <select
                id="rct-curr"
                value={currency}
                disabled={Boolean(invoiceId)}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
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
                placeholder="Payment remarks or milestone confirmation..."
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#152852] pt-4">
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
