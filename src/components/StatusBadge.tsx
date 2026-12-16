import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  RotateCcw,
  Send,
} from 'lucide-react';
import type { InvoiceStatus, ReceiptStatus } from '../types/billing';

interface StatusBadgeProps {
  status: InvoiceStatus | ReceiptStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  switch (status) {
    case 'PAID':
      return (
        <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          <span>Paid</span>
        </span>
      );
    case 'PARTIALLY_PAID':
      return (
        <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-400 whitespace-nowrap shrink-0">
          <Clock className="h-3 w-3 shrink-0" />
          <span>Partial</span>
        </span>
      );
    case 'DEPOSIT':
      return (
        <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-400 whitespace-nowrap shrink-0">
          <Clock className="h-3 w-3 shrink-0" />
          <span>Deposit</span>
        </span>
      );
    case 'SENT':
      return (
        <span className="inline-flex items-center gap-1.5 rounded border border-[#0099FF]/35 bg-[#0077ED]/15 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#4CC9FF] whitespace-nowrap shrink-0">
          <Send className="h-3 w-3 shrink-0" />
          <span>Sent</span>
        </span>
      );
    case 'OVERDUE':
      return (
        <span className="inline-flex items-center gap-1.5 rounded border border-rose-500/35 bg-rose-500/12 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-rose-400 whitespace-nowrap shrink-0">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          <span>Overdue</span>
        </span>
      );
    case 'REFUNDED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded border border-rose-500/35 bg-rose-500/12 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-rose-400 whitespace-nowrap shrink-0">
          <RotateCcw className="h-3 w-3 shrink-0" />
          <span>Refunded</span>
        </span>
      );
    case 'DRAFT':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded border border-[#1E3A73] bg-[#050D21] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-slate-300 whitespace-nowrap shrink-0">
          <FileEdit className="h-3 w-3 shrink-0" />
          <span>Draft</span>
        </span>
      );
  }
}
