import { Menu, Plus, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CurrencyCode, NavSection } from '../types/billing';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeSection: NavSection;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  displayCurrency: CurrencyCode;
  onDisplayCurrencyChange: (c: CurrencyCode) => void;
  onOpenMobileMenu: () => void;
  onNewInvoice: () => void;
  onIssueReceipt: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Operations Overview',
  invoices: 'Invoices',
  receipts: 'Receipts',
  clients: 'Clients Directory',
  catalog: 'Hardware Catalog',
  company: 'Company Data & Vault',
};

export function TopBar({
  activeSection,
  searchQuery,
  onSearchChange,
  displayCurrency,
  onDisplayCurrencyChange,
  onOpenMobileMenu,
  onNewInvoice,
  onIssueReceipt,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setMobileSearchOpen(true);
          window.setTimeout(() => mobileInputRef.current?.focus(), 40);
        } else {
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-[#152852] bg-[#030917]/95 backdrop-blur-md pt-safe">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#152852] bg-[#0A1633] text-slate-200 hover:border-[#0099FF]/50 hover:text-white"
          >
            <Menu className="h-4 w-4" />
          </button>

          <BrandLogo
            variant="square"
            surface="dark"
            alt="Mudde AI"
            className="lg:hidden h-8 w-8 sm:h-9 sm:w-9 shrink-0"
          />

          <h1 className="sr-only sm:not-sr-only sm:text-lg font-semibold tracking-tight text-slate-100 whitespace-nowrap truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>

        {/* Desktop Search Command Input */}
        <div className="hidden md:flex flex-1 max-w-md items-center">
          <label htmlFor="global-ops-search" className="sr-only">
            Search clients, invoice numbers, or receipt references
          </label>
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              id="global-ops-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search clients, INV-..., RCT-..., Mac or S/N..."
              className="w-full rounded-md border border-[#152852] bg-[#0A1633] py-1.5 pl-9 pr-14 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none focus:ring-1 focus:ring-[#0099FF]/40"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[#1E3A73] bg-[#050D21] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              Ctrl K
            </span>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
              if (!mobileSearchOpen) {
                window.setTimeout(() => mobileInputRef.current?.focus(), 40);
              }
            }}
            aria-label={mobileSearchOpen ? 'Close search' : 'Open search'}
            className="md:hidden inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#152852] bg-[#0A1633] text-slate-300 hover:text-white"
          >
            {mobileSearchOpen ? <X className="h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}
          </button>

          <div className="flex items-center rounded-md border border-[#152852] bg-[#0A1633] p-0.5">
            {(['UGX', 'USD', 'ZAR'] as CurrencyCode[]).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => onDisplayCurrencyChange(curr)}
                className={`px-1.5 sm:px-2.5 py-1 rounded text-[11px] sm:text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                  displayCurrency === curr
                    ? 'bg-[#0077ED]/25 text-[#4CC9FF]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {curr}
              </button>
            ))}
          </div>

          <PWAInstallButton variant="topbar" />

          <button
            type="button"
            onClick={onIssueReceipt}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#152852] bg-[#0A1633] px-3 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/45 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-400" />
            <span>Issue Receipt</span>
          </button>

          <button
            type="button"
            onClick={onNewInvoice}
            className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all shadow-sm whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Invoice</span>
            <span className="sm:hidden">Invoice</span>
          </button>
        </div>
      </div>

      {/* Mobile Section Title Bar (untruncated on narrow screens) */}
      <div className="sm:hidden border-t border-[#152852]/70 bg-[#050D21]/80 px-4 py-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-tight text-slate-100">
          {SECTION_TITLES[activeSection]}
        </span>
        <span className="text-[11px] font-mono text-[#4CC9FF]">Mudde AI</span>
      </div>

      {/* Expandable Mobile Global Search Bar */}
      {mobileSearchOpen && (
        <div className="md:hidden border-t border-[#152852] bg-[#050D21] px-4 py-2.5">
          <label htmlFor="mobile-global-ops-search" className="sr-only">
            Search clients, invoice numbers, or receipt references
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={mobileInputRef}
              id="mobile-global-ops-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search clients, INV-..., RCT-..."
              className="w-full rounded-md border border-[#152852] bg-[#0A1633] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
            />
          </div>
        </div>
      )}
    </header>
  );
}
