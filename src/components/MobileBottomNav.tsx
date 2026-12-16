import {
  FileText,
  Laptop,
  LayoutDashboard,
  Receipt,
  Users,
} from 'lucide-react';
import type { NavSection } from '../types/billing';

interface MobileBottomNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  counts: {
    invoices: number;
    receipts: number;
    clients: number;
    catalog: number;
  };
}

const MOBILE_TABS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'catalog', label: 'Catalog', icon: Laptop },
  { id: 'receipts', label: 'Receipts', icon: Receipt },
  { id: 'clients', label: 'Clients', icon: Users },
];

export function MobileBottomNav({
  activeSection,
  onSelectSection,
  counts,
}: MobileBottomNavProps) {
  const getCount = (id: NavSection): number | null => {
    if (id === 'invoices') return counts.invoices;
    if (id === 'catalog') return counts.catalog;
    if (id === 'receipts') return counts.receipts;
    if (id === 'clients') return counts.clients;
    return null;
  };

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#152852] bg-[#050D21]/95 backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-5">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          const count = getCount(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSection(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-medium transition-colors ${
                active ? 'text-[#4CC9FF]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-4 h-0.5 rounded-b bg-[#00B4FF]"
                />
              )}
              <div className="relative">
                <Icon className="h-4.5 w-4.5" />
                {count !== null && count > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 min-w-[14px] rounded-full bg-[#0077ED] px-1 text-center font-mono text-[9px] font-bold leading-[14px] text-white">
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </div>
              <span className="truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
