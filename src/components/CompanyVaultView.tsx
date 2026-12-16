import {
  Check,
  CloudUpload,
  Copy,
  Download,
  FileDown,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AppDatabase,
  CatalogCategory,
  CatalogItem,
  CompanyProfile,
  CurrencyCode,
  PdfPreviewTarget,
} from '../types/billing';
import { resolveInstallShareUrl } from '../utils/androidApp';
import { formatCatalogCategoryLabel, formatCurrency } from '../utils/billingMath';
import {
  getCachedDriveAccessToken,
  getCachedDriveUser,
  initGoogleDriveAuth,
  MUDDE_DRIVE_FOLDER_NAME,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from '../utils/googleDrive';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAInstallButton';
import { QRCodeSvg } from './QRCodeSvg';

interface CompanyVaultViewProps {
  db: AppDatabase;
  onSaveCompany: (profile: CompanyProfile) => void;
  onAddCatalogItem: (item: Omit<CatalogItem, 'id'>) => void;
  onDeleteCatalogItem: (itemId: string) => void;
  onOpenCatalog: () => void;
  onOpenPdfPreview: (target: PdfPreviewTarget) => void;
  onExportBackupJson: () => void;
  onImportBackupJson: (jsonText: string) => void;
  onClearWorkspace: () => void;
}

export function CompanyVaultView({
  db,
  onSaveCompany,
  onAddCatalogItem,
  onDeleteCatalogItem,
  onOpenCatalog,
  onOpenPdfPreview,
  onExportBackupJson,
  onImportBackupJson,
  onClearWorkspace,
}: CompanyVaultViewProps) {
  const [form, setForm] = useState<CompanyProfile>(db.company);
  const [ledgerStart, setLedgerStart] = useState('');
  const [ledgerEnd, setLedgerEnd] = useState('');
  const [ledgerCurrency, setLedgerCurrency] = useState<CurrencyCode | 'ALL'>('ALL');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingDeleteCatalogItem, setPendingDeleteCatalogItem] = useState<CatalogItem | null>(
    null
  );

  const [newSku, setNewSku] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemSpecs, setNewItemSpecs] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<CatalogCategory>('MAC_COMPUTERS');
  const [newItemCurrency, setNewItemCurrency] = useState<CurrencyCode>(
    db.company.defaultCurrency
  );
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemTax, setNewItemTax] = useState('18');
  const [newItemUnit, setNewItemUnit] = useState('Unit');
  const [newPaymentMethod, setNewPaymentMethod] = useState('');
  const [copiedAndroidLink, setCopiedAndroidLink] = useState(false);
  const [driveConnected, setDriveConnected] = useState(() =>
    Boolean(getCachedDriveAccessToken())
  );
  const [driveEmail, setDriveEmail] = useState<string | null>(
    () => getCachedDriveUser()?.email ?? null
  );
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const androidShareUrl = resolveInstallShareUrl(
    typeof window !== 'undefined' ? window.location.origin : ''
  );

  useEffect(() => {
    setForm(db.company);
  }, [db.company]);

  useEffect(() => {
    return initGoogleDriveAuth(
      (user) => {
        setDriveConnected(true);
        setDriveEmail(user.email ?? user.displayName ?? 'Connected');
      },
      () => {
        setDriveConnected(false);
        setDriveEmail(null);
      }
    );
  }, []);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUgx = Math.max(1, Number(form.exchangeRatesPerUsd.UGX) || 3700);
    const safeZar = Math.max(0.1, Number(form.exchangeRatesPerUsd.ZAR) || 18.2);
    const cleanedOptions = form.paymentOptions
      .map((o) => ({
        ...o,
        label: o.label.trim(),
        details: o.details.trim(),
      }))
      .filter((o) => o.label || o.details);
    const cleanedMethods = Array.from(
      new Set(form.paymentMethods.map((m) => m.trim()).filter(Boolean))
    );
    onSaveCompany({
      ...form,
      businessName: form.businessName.trim() || db.company.businessName,
      tagline: form.tagline.trim(),
      website: form.website.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      location: form.location.trim(),
      footerNote: form.footerNote.trim(),
      paymentOptions: cleanedOptions,
      paymentMethods:
        cleanedMethods.length > 0 ? cleanedMethods : db.company.paymentMethods,
      exchangeRatesPerUsd: {
        USD: 1,
        UGX: safeUgx,
        ZAR: safeZar,
      },
    });
  };

  const handleAddPreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    onAddCatalogItem({
      sku: newSku.trim() || `MAI-${String(db.catalog.length + 1).padStart(2, '0')}`,
      name: newItemName.trim(),
      specs: newItemSpecs.trim(),
      category: newItemCategory,
      defaultCurrency: newItemCurrency,
      unitPrice: Math.max(0, Number(newItemPrice) || 0),
      defaultTaxPercent: Math.max(0, Number(newItemTax) || 0),
      unit: newItemUnit.trim() || 'Unit',
    });
    setNewSku('');
    setNewItemName('');
    setNewItemSpecs('');
    setNewItemPrice('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackupJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Top Export & Backup Action Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#152852] bg-[#0A1633] p-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Official Company Records & Executive Exports
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Changes saved below propagate immediately to future invoices, receipts, and PDF exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenPdfPreview({ type: 'company-data' })}
            className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all shadow-sm whitespace-nowrap shrink-0"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>Company Data PDF</span>
          </button>

          <button
            type="button"
            onClick={onExportBackupJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#38C6FF]" />
            <span>Export JSON Backup</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/45 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-emerald-400" />
            <span>Restore JSON</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Company Profile Form + Ledger PDF Builder */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Editable Company Profile & Settlement Instructions */}
        <form
          onSubmit={handleSaveProfile}
          className="xl:col-span-2 rounded-lg border border-[#152852] bg-[#0A1633] p-5 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#152852] pb-3.5">
            <h3 className="text-sm font-semibold text-slate-100">
              Company Identity, Contact &amp; Payment Settings
            </h3>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Profile</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label htmlFor="comp-name" className="block font-medium text-slate-300 mb-1">
                Business / Brand Name
              </label>
              <input
                id="comp-name"
                type="text"
                required
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="comp-web" className="block font-medium text-slate-300 mb-1">
                Website
              </label>
              <input
                id="comp-web"
                type="text"
                required
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="comp-phone" className="block font-medium text-slate-300 mb-1">
                Phone / WhatsApp
              </label>
              <input
                id="comp-phone"
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="comp-email" className="block font-medium text-slate-300 mb-1">
                Official Email
              </label>
              <input
                id="comp-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="comp-tagline" className="block font-medium text-slate-300 mb-1">
                Operating Focus / Tagline
              </label>
              <input
                id="comp-tagline"
                type="text"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                placeholder="AI Laptops, Smart Computing & Enterprise Automation"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="comp-loc" className="block font-medium text-slate-300 mb-1">
                Physical Location / Office Address
              </label>
              <input
                id="comp-loc"
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="comp-tin" className="block font-medium text-slate-300 mb-1">
                Tax Identification / TIN (Optional)
              </label>
              <input
                id="comp-tin"
                type="text"
                placeholder="Enter your TIN (optional)"
                value={form.tinNumber}
                onChange={(e) => setForm({ ...form, tinNumber: e.target.value })}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="comp-reg" className="block font-medium text-slate-300 mb-1">
                Business Registration No. (Optional)
              </label>
              <input
                id="comp-reg"
                type="text"
                placeholder="Enter business / URSB registration no. (optional)"
                value={form.registrationNumber}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
          </div>

          {/* Editable Payment & Settlement Options */}
          <div className="border-t border-[#152852] pt-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-semibold text-slate-200">
                  Payment &amp; Settlement Options (Shown on Invoices &amp; PDFs)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Add your real bank accounts, mobile money codes, or online payment links.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    paymentOptions: [
                      ...form.paymentOptions,
                      {
                        id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                        label: '',
                        details: '',
                        enabled: true,
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 font-medium text-[#4CC9FF] hover:border-[#0099FF]/50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Payment Option</span>
              </button>
            </div>

            {form.paymentOptions.length === 0 ? (
              <div className="rounded-md border border-dashed border-[#152852] bg-[#040C1E]/60 px-3 py-3 text-slate-400">
                No settlement accounts configured. Click <span className="text-[#4CC9FF]">Add Payment Option</span> to add bank, mobile money, or payment instructions.
              </div>
            ) : (
              <div className="space-y-2">
                {form.paymentOptions.map((opt, idx) => (
                  <div
                    key={opt.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-md border border-[#152852] bg-[#040C1E] p-2.5"
                  >
                    <input
                      type="text"
                      aria-label={`Settlement option ${idx + 1} label`}
                      placeholder="Label (e.g. Bank Transfer, MTN MoMo)"
                      value={opt.label}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          paymentOptions: form.paymentOptions.map((o) =>
                            o.id === opt.id ? { ...o, label: e.target.value } : o
                          ),
                        })
                      }
                      className="sm:col-span-4 rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label={`Settlement option ${idx + 1} instructions`}
                      placeholder="Account number, merchant code, or instructions"
                      value={opt.details}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          paymentOptions: form.paymentOptions.map((o) =>
                            o.id === opt.id ? { ...o, details: e.target.value } : o
                          ),
                        })
                      }
                      className="sm:col-span-6 rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                    />
                    <div className="sm:col-span-2 flex items-center justify-end gap-2">
                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={opt.enabled}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              paymentOptions: form.paymentOptions.map((o) =>
                                o.id === opt.id ? { ...o, enabled: e.target.checked } : o
                              ),
                            })
                          }
                          className="accent-[#007BFF]"
                        />
                        <span>Active</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            paymentOptions: form.paymentOptions.filter((o) => o.id !== opt.id),
                          })
                        }
                        aria-label={`Delete settlement option ${idx + 1}`}
                        className="rounded border border-[#152852] p-1 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editable Receipt Payment Methods */}
          <div className="border-t border-[#152852] pt-4 space-y-3 text-xs">
            <div>
              <h4 className="font-semibold text-slate-200">
                Receipt Payment Methods (Used when recording payments)
              </h4>
              <p className="text-[11px] text-slate-400">
                Customize the payment channels available in Receipt modals and filters.
              </p>
            </div>
            <div className="space-y-2">
              {form.paymentMethods.map((method, idx) => (
                <div key={`pm-${idx}`} className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`Receipt payment method ${idx + 1}`}
                    value={method}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        paymentMethods: form.paymentMethods.map((m, i) =>
                          i === idx ? e.target.value : m
                        ),
                      })
                    }
                    className="flex-1 rounded-md border border-[#152852] bg-[#040C1E] px-3 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={form.paymentMethods.length <= 1}
                    onClick={() =>
                      setForm({
                        ...form,
                        paymentMethods: form.paymentMethods.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label={`Remove payment method ${method}`}
                    className="rounded border border-[#152852] p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="New receipt payment method"
                  placeholder="Add new payment method (e.g. Stripe, Wise, Pesapal)..."
                  value={newPaymentMethod}
                  onChange={(e) => setNewPaymentMethod(e.target.value)}
                  className="flex-1 rounded-md border border-[#152852] bg-[#040C1E] px-3 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newPaymentMethod.trim();
                    if (!trimmed) return;
                    if (!form.paymentMethods.includes(trimmed)) {
                      setForm({
                        ...form,
                        paymentMethods: [...form.paymentMethods, trimmed],
                      });
                    }
                    setNewPaymentMethod('');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#152852] bg-[#040C1E] px-3 py-1.5 font-medium text-[#4CC9FF] hover:border-[#0099FF]/50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Method</span>
                </button>
              </div>
            </div>
          </div>

          <div className="border-t border-[#152852] pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label htmlFor="comp-ugx-rate" className="block font-medium text-slate-300 mb-1">
                FX Rates per 1 USD (UGX / ZAR)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="comp-ugx-rate"
                  type="number"
                  min={1}
                  step="any"
                  aria-label="UGX per 1 USD"
                  value={form.exchangeRatesPerUsd.UGX}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      exchangeRatesPerUsd: {
                        ...form.exchangeRatesPerUsd,
                        UGX: Number(e.target.value) || 3700,
                      },
                    })
                  }
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
                <input
                  id="comp-zar-rate"
                  type="number"
                  min={0.1}
                  step="any"
                  aria-label="ZAR per 1 USD"
                  value={form.exchangeRatesPerUsd.ZAR}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      exchangeRatesPerUsd: {
                        ...form.exchangeRatesPerUsd,
                        ZAR: Number(e.target.value) || 18.2,
                      },
                    })
                  }
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label htmlFor="comp-def-curr" className="block font-medium text-slate-300 mb-1">
                Default Reporting Currency
              </label>
              <select
                id="comp-def-curr"
                value={form.defaultCurrency}
                onChange={(e) =>
                  setForm({ ...form, defaultCurrency: e.target.value as CurrencyCode })
                }
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              >
                <option value="UGX">UGX (Ugandan Shilling)</option>
                <option value="USD">USD (US Dollar)</option>
                <option value="ZAR">ZAR (South African Rand)</option>
              </select>
            </div>
          </div>

          <div className="border-t border-[#152852] pt-4 space-y-4 text-xs">
            <div>
              <label htmlFor="comp-terms" className="block font-medium text-slate-300 mb-1">
                Default Invoice Payment Terms
              </label>
              <textarea
                id="comp-terms"
                rows={2}
                value={form.defaultTerms}
                onChange={(e) => setForm({ ...form, defaultTerms: e.target.value })}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="comp-footer" className="block font-medium text-slate-300 mb-1">
                Official PDF Document Footer Note
              </label>
              <input
                id="comp-footer"
                type="text"
                value={form.footerNote}
                onChange={(e) => setForm({ ...form, footerNote: e.target.value })}
                placeholder="Mudde AI · muddeai.com · info@muddeai.com · +256 787 219 891"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
          </div>
        </form>

        {/* Financial Ledger PDF Export & Data Maintenance */}
        <div className="space-y-5">
          <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-100">
              Financial Ledger Report PDF
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Generate an executive multi-page PDF summarizing filtered invoices, official
              receipts, and net outstanding receivables.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="ldg-start" className="block font-medium text-slate-300 mb-1">
                  Start Date (Optional)
                </label>
                <input
                  id="ldg-start"
                  type="date"
                  value={ledgerStart}
                  onChange={(e) => setLedgerStart(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ldg-end" className="block font-medium text-slate-300 mb-1">
                  End Date (Optional)
                </label>
                <input
                  id="ldg-end"
                  type="date"
                  value={ledgerEnd}
                  onChange={(e) => setLedgerEnd(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ldg-curr" className="block font-medium text-slate-300 mb-1">
                  Currency Scope
                </label>
                <select
                  id="ldg-curr"
                  value={ledgerCurrency}
                  onChange={(e) =>
                    setLedgerCurrency(e.target.value as CurrencyCode | 'ALL')
                  }
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
                >
                  <option value="ALL">All Currencies (Converted)</option>
                  <option value="UGX">UGX Only</option>
                  <option value="USD">USD Only</option>
                  <option value="ZAR">ZAR Only</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenPdfPreview({
                    type: 'ledger-report',
                    startDate: ledgerStart || undefined,
                    endDate: ledgerEnd || undefined,
                    currencyFilter: ledgerCurrency,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Preview & Export Ledger PDF</span>
              </button>
            </div>
          </div>

          {/* Data Reset Control */}
          <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">Database Maintenance</h3>
            <p className="text-xs text-slate-400">
              Stored locally in browser storage. Export JSON regularly for off-device archival.
            </p>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear All Records</span>
              </button>
            ) : (
              <div className="space-y-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
                <p className="font-medium text-rose-200">
                  Permanently clear all clients, invoices, receipts, and rate card items? Your
                  company profile and payment settings will be kept.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearWorkspace();
                      setConfirmReset(false);
                    }}
                    className="flex-1 rounded bg-rose-500 px-3 py-1.5 font-semibold text-white hover:bg-rose-400"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 rounded border border-[#152852] bg-[#0A1633] px-3 py-1.5 text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Google Drive Cloud PDF Backup */}
          <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CloudUpload className="h-4 w-4 text-[#4CC9FF]" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Google Drive PDF Archive
                </h3>
              </div>
              {driveConnected && (
                <span className="font-mono text-[10px] text-emerald-400">Connected</span>
              )}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Save invoices, official receipts, client statements, and ledger PDFs directly into
              your <span className="font-mono text-[#4CC9FF]">{MUDDE_DRIVE_FOLDER_NAME}</span>{' '}
              folder in Google Drive with your permission.
            </p>
            {driveConnected ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                <span className="truncate text-emerald-200">{driveEmail || 'Google Drive Ready'}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await signOutGoogleDrive();
                    setDriveConnected(false);
                    setDriveEmail(null);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2 py-1 text-[11px] text-slate-300 hover:text-white shrink-0"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Disconnect</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <GoogleSignInButton
                  onClick={async () => {
                    setDriveBusy(true);
                    setDriveError(null);
                    try {
                      const res = await signInWithGoogleDrive();
                      setDriveConnected(true);
                      setDriveEmail(res.user.email ?? res.user.displayName ?? 'Connected');
                    } catch (err) {
                      setDriveError(
                        (err as Error)?.message ||
                          'Google sign-in was cancelled or blocked. Allow pop-ups and retry.'
                      );
                    } finally {
                      setDriveBusy(false);
                    }
                  }}
                  disabled={driveBusy}
                  label={driveBusy ? 'Connecting...' : 'Sign in with Google'}
                />
                {driveError && (
                  <p className="text-[11px] text-rose-300">{driveError}</p>
                )}
              </div>
            )}
          </div>

          {/* Android App, QR Code & Native Capacitor Project */}
          <div className="rounded-lg border border-[#0099FF]/35 bg-[#0A1633] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[#4CC9FF]" />
                <h3 className="text-sm font-semibold text-slate-100">Android Mobile App</h3>
              </div>
              <span className="font-mono text-[10px] text-[#4CC9FF]">com.muddeai.ops</span>
            </div>

            <div className="flex items-center gap-3 rounded-md border border-[#152852] bg-[#040C1E] p-3">
              <QRCodeSvg value={androidShareUrl} size={84} className="shrink-0" />
              <div className="space-y-1.5 text-[11px]">
                <div className="font-semibold text-slate-200">Scan on Android Phone</div>
                <p className="text-slate-400 leading-relaxed">
                  Open in Chrome &amp; tap <strong className="text-slate-200">Install app</strong>{' '}
                  for full-screen launch, adaptive icon &amp; offline PDFs.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton variant="card" />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(androidShareUrl);
                    setCopiedAndroidLink(true);
                    window.setTimeout(() => setCopiedAndroidLink(false), 2000);
                  } catch {
                    // Clipboard restricted
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50"
              >
                {copiedAndroidLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#38C6FF]" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-md border border-[#152852] bg-[#040C1E] p-3 text-[11px] text-slate-400 space-y-1">
              <div className="font-semibold text-slate-200">
                Android Studio APK / Play Store Build
              </div>
              <p className="leading-relaxed">
                Native Capacitor project bundled in{' '}
                <span className="font-mono text-[#4CC9FF]">android/</span>. Run{' '}
                <span className="font-mono text-slate-200">npm run android:sync</span> then open{' '}
                <span className="font-mono text-slate-200">android/</span> in Android Studio to
                build signed <span className="font-mono text-slate-200">.apk</span> /{' '}
                <span className="font-mono text-slate-200">.aab</span> packages.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Mac Computers, AI-Ready Laptops & Services Catalog */}
      <div className="rounded-lg border border-[#152852] bg-[#0A1633] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Mac Computers, AI-Ready Laptops &amp; Rate Card
            </h3>
            <p className="text-xs text-slate-400">
              Models added here appear inside the Invoice Line-Item Builder for rapid quoting.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCatalog}
            className="rounded-md border border-[#152852] bg-[#040C1E] px-3 py-1.5 text-xs font-medium text-[#4CC9FF] hover:border-[#0099FF]/50"
          >
            Open Full Hardware Catalog
          </button>
        </div>

        <form
          onSubmit={handleAddPreset}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-2.5 rounded-md border border-[#152852] bg-[#040C1E] p-3 text-xs"
        >
          <select
            aria-label="Catalog Category"
            value={newItemCategory}
            onChange={(e) => setNewItemCategory(e.target.value as CatalogCategory)}
            className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
          >
            <option value="MAC_COMPUTERS">Mac Computers</option>
            <option value="AI_LAPTOPS">AI-Ready Laptops</option>
            <option value="WORKSTATIONS">Workstations</option>
            <option value="ACCESSORIES">Accessories</option>
            <option value="SERVICES">Setup &amp; Support</option>
          </select>
          <input
            type="text"
            aria-label="Catalog SKU"
            placeholder="SKU (e.g. MAC-01)"
            value={newSku}
            onChange={(e) => setNewSku(e.target.value)}
            className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 font-mono text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
          />
          <input
            type="text"
            required
            aria-label="Catalog Item Name"
            placeholder='Model / Hardware Name (e.g. MacBook Pro 14" M4) *'
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            className="lg:col-span-2 rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
          />
          <input
            type="text"
            aria-label="Catalog Specifications"
            placeholder="Chip, RAM, SSD / GPU Specs"
            value={newItemSpecs}
            onChange={(e) => setNewItemSpecs(e.target.value)}
            className="rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
          />
          <div className="flex gap-1.5">
            <select
              aria-label="Catalog Item Currency"
              value={newItemCurrency}
              onChange={(e) => setNewItemCurrency(e.target.value as CurrencyCode)}
              className="rounded border border-[#152852] bg-[#0A1633] px-2 py-1.5 font-mono text-slate-100 focus:outline-none"
            >
              <option value="UGX">UGX</option>
              <option value="USD">USD</option>
              <option value="ZAR">ZAR</option>
            </select>
            <input
              type="number"
              min={0}
              step="any"
              aria-label="Catalog Unit Price"
              placeholder="Price"
              value={newItemPrice}
              onChange={(e) => setNewItemPrice(e.target.value)}
              className="w-full rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1.5 font-mono text-slate-100 focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5">
            <input
              type="number"
              min={0}
              max={100}
              aria-label="Default Tax Percent"
              placeholder="Tax %"
              value={newItemTax}
              onChange={(e) => setNewItemTax(e.target.value)}
              className="w-16 rounded border border-[#152852] bg-[#0A1633] px-2 py-1.5 font-mono text-slate-100 focus:outline-none"
            />
            <input
              type="text"
              aria-label="Unit Label"
              placeholder="Unit"
              value={newItemUnit}
              onChange={(e) => setNewItemUnit(e.target.value)}
              className="w-full rounded border border-[#152852] bg-[#0A1633] px-2 py-1.5 text-slate-100 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3 py-1.5 font-semibold text-white hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Preset</span>
          </button>
        </form>

        <div className="overflow-x-auto">
          {db.catalog.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#152852] bg-[#040C1E]/60 px-4 py-6 text-center text-xs text-slate-400">
              No products or service rate presets added yet. Use the form above to add reusable items for faster quoting.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#152852] text-[11px] font-semibold text-slate-400">
                  <th className="py-2.5 pr-4">SKU</th>
                  <th className="py-2.5 pr-4">Hardware / Service</th>
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4">Unit</th>
                  <th className="py-2.5 pr-4 text-right">Default Tax</th>
                  <th className="py-2.5 pr-4 text-right">Rate</th>
                  <th className="py-2.5 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#152852]">
                {db.catalog.map((item) => (
                  <tr key={item.id} className="hover:bg-[#0D1E45]/45">
                    <td className="py-2.5 pr-4 font-mono text-slate-400 whitespace-nowrap">
                      {item.sku}
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-slate-100">{item.name}</div>
                      {item.specs && (
                        <div className="text-[11px] text-slate-400">{item.specs}</div>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300 whitespace-nowrap">
                      {formatCatalogCategoryLabel(item.category)}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300">{item.unit}</td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-300 tabular-nums">
                      {item.defaultTaxPercent}%
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-[#4CC9FF] tabular-nums whitespace-nowrap">
                      {formatCurrency(item.unitPrice, item.defaultCurrency)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPendingDeleteCatalogItem(item)}
                        aria-label={`Remove catalog preset ${item.name}`}
                        className="rounded border border-[#152852] p-1 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteCatalogItem)}
        title="Remove Catalog Preset?"
        description={
          pendingDeleteCatalogItem
            ? `Remove "${pendingDeleteCatalogItem.name}" (${pendingDeleteCatalogItem.sku}) from the Hardware & Service Rate Card? Existing invoices using this item will not be affected.`
            : ''
        }
        confirmLabel="Remove Preset"
        onConfirm={() => {
          if (pendingDeleteCatalogItem) {
            onDeleteCatalogItem(pendingDeleteCatalogItem.id);
          }
          setPendingDeleteCatalogItem(null);
        }}
        onCancel={() => setPendingDeleteCatalogItem(null)}
      />
    </div>
  );
}
