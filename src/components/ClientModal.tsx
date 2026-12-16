import { X } from 'lucide-react';
import { useState } from 'react';
import type { Client, CurrencyCode } from '../types/billing';

interface ClientModalProps {
  initialClient?: Client | null;
  onClose: () => void;
  onSave: (clientData: Omit<Client, 'id' | 'createdAt'>, existingId?: string) => void;
}

export function ClientModal({ initialClient, onClose, onSave }: ClientModalProps) {
  const [name, setName] = useState(initialClient?.name ?? '');
  const [contactPerson, setContactPerson] = useState(initialClient?.contactPerson ?? '');
  const [phone, setPhone] = useState(initialClient?.phone ?? '');
  const [email, setEmail] = useState(initialClient?.email ?? '');
  const [billingAddress, setBillingAddress] = useState(
    initialClient?.billingAddress ?? ''
  );
  const [tin, setTin] = useState(initialClient?.tin ?? '');
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>(
    initialClient?.preferredCurrency ?? 'UGX'
  );
  const [notes, setNotes] = useState(initialClient?.notes ?? '');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !contactPerson.trim() || !phone.trim()) {
      setError('Organization/Client Name, Contact Person, and Phone/WhatsApp are required.');
      return;
    }
    onSave(
      {
        name: name.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        billingAddress: billingAddress.trim(),
        tin: tin.trim() || undefined,
        notes: notes.trim() || undefined,
        preferredCurrency,
      },
      initialClient?.id
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#020817]/80 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="client-modal-title"
        className="relative z-10 w-full max-w-lg rounded-lg border border-[#152852] bg-[#0A1633] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#152852] bg-[#060F24] px-5 py-4">
          <h2 id="client-modal-title" className="text-base font-semibold text-slate-100">
            {initialClient ? `Edit Client — ${initialClient.name}` : 'Add New Client'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close client modal"
            className="rounded p-1 text-slate-400 hover:bg-[#152852] hover:text-slate-100"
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
            <div className="sm:col-span-2">
              <label htmlFor="cli-name" className="block font-medium text-slate-300 mb-1">
                Company or Individual Name *
              </label>
              <input
                id="cli-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Victoria Systems Ltd"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cli-contact" className="block font-medium text-slate-300 mb-1">
                Primary Contact Person *
              </label>
              <input
                id="cli-contact"
                type="text"
                required
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cli-phone" className="block font-medium text-slate-300 mb-1">
                Phone / WhatsApp *
              </label>
              <input
                id="cli-phone"
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256 7XX XXX XXX"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cli-email" className="block font-medium text-slate-300 mb-1">
                Billing Email
              </label>
              <input
                id="cli-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="accounts@company.com"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cli-curr" className="block font-medium text-slate-300 mb-1">
                Preferred Currency
              </label>
              <select
                id="cli-curr"
                value={preferredCurrency}
                onChange={(e) => setPreferredCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              >
                <option value="UGX">UGX</option>
                <option value="USD">USD</option>
                <option value="ZAR">ZAR</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cli-addr" className="block font-medium text-slate-300 mb-1">
                Billing Address
              </label>
              <input
                id="cli-addr"
                type="text"
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                placeholder="Street, Building, City, Country"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cli-tin" className="block font-medium text-slate-300 mb-1">
                Tax / TIN Number (Optional)
              </label>
              <input
                id="cli-tin"
                type="text"
                value={tin}
                onChange={(e) => setTin(e.target.value)}
                placeholder="100XXXXXXX"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cli-notes" className="block font-medium text-slate-300 mb-1">
                Internal Notes
              </label>
              <input
                id="cli-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Account preferences or SLA"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#152852] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#152852] bg-[#040C1E] px-4 py-2 font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-4 py-2 font-semibold text-white hover:brightness-110"
            >
              {initialClient ? 'Save Client Changes' : 'Save Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
