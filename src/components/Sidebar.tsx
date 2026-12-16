import {
  Building2,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileText,
  Laptop,
  LayoutDashboard,
  Receipt,
  Users,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/billing';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  businessName: string;
  website: string;
  counts: {
    invoices: number;
    receipts: number;
    clients: number;
    catalog: number;
  };
  onExportCompanyPdf: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'receipts', label: 'Receipts', icon: Receipt },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'catalog', label: 'Hardware Catalog', icon: Laptop },
  { id: 'company', label: 'Company Data', icon: Building2 },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  businessName,
  website,
  counts,
  onExportCompanyPdf,
}: SidebarProps) {
  const getCount = (id: NavSection): number | null => {
    if (id === 'invoices') return counts.invoices;
    if (id === 'receipts') return counts.receipts;
    if (id === 'clients') return counts.clients;
    if (id === 'catalog') return counts.catalog;
    return null;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#050D21] border-r border-[#152852]">
      {/* Brand Header */}
      <div
        className={`flex items-center justify-between border-b border-[#152852] ${
          collapsed ? 'h-16 px-2.5' : 'min-h-[76px] px-3.5 py-3'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {collapsed ? (
            <BrandLogo
              variant="square"
              surface="dark"
              alt={businessName}
              className="h-10 w-10 shrink-0"
            />
          ) : (
            <div className="min-w-0 flex-1">
              <BrandLogo
                variant="horizontal"
                surface="dark"
                alt={`${businessName} — ${website}`}
                className="h-12 w-full"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex h-7 w-7 shrink-0 ml-1.5 items-center justify-center rounded border border-[#152852] bg-[#0A1633] text-slate-300 hover:border-[#0099FF]/50 hover:text-white transition-colors"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex h-8 w-8 shrink-0 ml-2 items-center justify-center rounded border border-[#152852] bg-[#0A1633] text-slate-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Primary Sidebar Navigation" className="flex-1 space-y-1 px-2.5 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const count = getCount(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              className={`group flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#0077ED]/18 text-[#4CC9FF] border border-[#0099FF]/35 shadow-xs'
                  : 'text-slate-300/80 border border-transparent hover:bg-[#0A1633] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-[#00B4FF]'
                      : 'text-slate-400 group-hover:text-[#38C6FF]'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!collapsed && count !== null && (
                <span
                  className={`font-mono tabular-nums text-xs ${
                    isActive ? 'text-[#4CC9FF]' : 'text-slate-500'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Quick Action */}
      <div className="border-t border-[#152852] p-3 space-y-2">
        {!collapsed && (
          <div className="px-1 flex items-center justify-between text-[11px] text-slate-400">
            <span className="truncate font-mono">{website}</span>
            <span className="shrink-0">Kampala</span>
          </div>
        )}
        <PWAInstallButton
          variant="sidebar"
          collapsed={collapsed}
          onActionDone={onCloseMobile}
        />
        <button
          type="button"
          onClick={() => {
            onExportCompanyPdf();
            onCloseMobile();
          }}
          title={collapsed ? 'Company Data PDF' : undefined}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-[#152852] bg-[#0A1633] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-[#4CC9FF] transition-colors whitespace-nowrap"
        >
          <FileDown className="h-4 w-4 shrink-0 text-[#00B4FF]" />
          {!collapsed && <span>Company Profile PDF</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Collapsible Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[258px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#020817]/80 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[272px] max-w-[85vw] h-full">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
