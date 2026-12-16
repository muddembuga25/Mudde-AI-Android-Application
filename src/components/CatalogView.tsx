import {
  FilePlus2,
  Laptop,
  Pencil,
  Plus,
  Receipt as ReceiptIcon,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AppDatabase,
  CatalogCategory,
  CatalogItem,
  CurrencyCode,
  HardwareCondition,
} from '../types/billing';
import { formatCatalogCategoryLabel, formatCurrency } from '../utils/billingMath';
import { ConfirmDialog } from './ConfirmDialog';

interface CatalogViewProps {
  db: AppDatabase;
  globalSearch: string;
  onAddCatalogItem: (item: Omit<CatalogItem, 'id'>) => void;
  onUpdateCatalogItem: (item: CatalogItem) => void;
  onDeleteCatalogItem: (itemId: string) => void;
  onQuoteCatalogItem: (item: CatalogItem) => void;
  onReceiptCatalogItem: (item: CatalogItem) => void;
}

const CATEGORY_TABS: Array<{ value: CatalogCategory | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All Models' },
  { value: 'MAC_COMPUTERS', label: 'Mac Computers' },
  { value: 'AI_LAPTOPS', label: 'AI-Ready Laptops' },
  { value: 'WORKSTATIONS', label: 'Workstations' },
  { value: 'ACCESSORIES', label: 'Accessories & Upgrades' },
  { value: 'SERVICES', label: 'Setup & Support' },
];

const CATEGORY_OPTIONS: Array<{ value: CatalogCategory; label: string }> = [
  { value: 'MAC_COMPUTERS', label: 'Mac Computers' },
  { value: 'AI_LAPTOPS', label: 'AI-Ready Laptops' },
  { value: 'WORKSTATIONS', label: 'Workstations' },
  { value: 'ACCESSORIES', label: 'Accessories & Upgrades' },
  { value: 'SERVICES', label: 'Setup & Support' },
];

const CONDITION_OPTIONS: HardwareCondition[] = [
  'Brand New',
  'Certified Refurbished',
  'Open Box',
];

function getSkuPrefix(cat: CatalogCategory): string {
  switch (cat) {
    case 'MAC_COMPUTERS':
      return 'MAC';
    case 'AI_LAPTOPS':
      return 'AIL';
    case 'WORKSTATIONS':
      return 'WKS';
    case 'ACCESSORIES':
      return 'ACC';
    default:
      return 'SRV';
  }
}

export function CatalogView({
  db,
  globalSearch,
  onAddCatalogItem,
  onUpdateCatalogItem,
  onDeleteCatalogItem,
  onQuoteCatalogItem,
  onReceiptCatalogItem,
}: CatalogViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<CatalogCategory | 'ALL'>('ALL');
  const [localSearch, setLocalSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CatalogItem | null>(null);

  // Form fields
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<CatalogCategory>('MAC_COMPUTERS');
  const [name, setName] = useState('');
  const [specs, setSpecs] = useState('');
  const [condition, setCondition] = useState<HardwareCondition>('Brand New');
  const [warranty, setWarranty] = useState('12 Months');
  const [currency, setCurrency] = useState<CurrencyCode>(db.company.defaultCurrency);
  const [unitPrice, setUnitPrice] = useState('');
  const [taxPercent, setTaxPercent] = useState('18');
  const [stockQty, setStockQty] = useState('');
  const [unit, setUnit] = useState('Unit');

  const query = (localSearch || globalSearch).trim().toLowerCase();

  const matchesCategory = (item: CatalogItem, filter: CatalogCategory | 'ALL') => {
    if (filter === 'ALL') return true;
    if (filter === 'SERVICES') {
      return (
        item.category === 'SERVICES' ||
        item.category === 'CONSULTING' ||
        item.category === 'MAINTENANCE' ||
        item.category === 'AI_SYSTEMS'
      );
    }
    if (filter === 'AI_LAPTOPS') {
      return item.category === 'AI_LAPTOPS' || item.category === 'HARDWARE';
    }
    return item.category === filter;
  };

  const filtered = db.catalog.filter((item) => {
    if (!matchesCategory(item, categoryFilter)) return false;
    if (query) {
      const hay = `${item.sku} ${item.name} ${item.specs} ${item.warranty ?? ''} ${item.condition ?? ''} ${formatCatalogCategoryLabel(item.category)}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const resetForm = () => {
    setEditingId(null);
    setSku('');
    setCategory('MAC_COMPUTERS');
    setName('');
    setSpecs('');
    setCondition('Brand New');
    setWarranty('12 Months');
    setCurrency(db.company.defaultCurrency);
    setUnitPrice('');
    setTaxPercent('18');
    setStockQty('');
    setUnit('Unit');
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (item: CatalogItem) => {
    setEditingId(item.id);
    setSku(item.sku);
    const normalizedCat: CatalogCategory = CATEGORY_OPTIONS.some((o) => o.value === item.category)
      ? item.category
      : item.category === 'HARDWARE'
        ? 'AI_LAPTOPS'
        : 'SERVICES';
    setCategory(normalizedCat);
    setName(item.name);
    setSpecs(item.specs);
    setCondition(item.condition ?? 'Brand New');
    setWarranty(item.warranty ?? '');
    setCurrency(item.defaultCurrency);
    setUnitPrice(String(item.unitPrice));
    setTaxPercent(String(item.defaultTaxPercent));
    setStockQty(item.stockQty !== undefined ? String(item.stockQty) : '');
    setUnit(item.unit || 'Unit');
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const generatedSku =
      sku.trim() || `${getSkuPrefix(category)}-${String(db.catalog.length + 1).padStart(2, '0')}`;
    const parsedStock = stockQty.trim() !== '' ? Math.max(0, Math.floor(Number(stockQty) || 0)) : undefined;

    const payload: Omit<CatalogItem, 'id'> = {
      sku: generatedSku,
      category,
      name: name.trim(),
      specs: specs.trim(),
      condition,
      warranty: warranty.trim() || undefined,
      stockQty: parsedStock,
      defaultCurrency: currency,
      unitPrice: Math.max(0, Number(unitPrice) || 0),
      defaultTaxPercent: Math.max(0, Number(taxPercent) || 0),
      unit: unit.trim() || 'Unit',
    };

    if (editingId) {
      onUpdateCatalogItem({ ...payload, id: editingId });
    } else {
      onAddCatalogItem(payload);
    }
    resetForm();
    setShowForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#152852] pb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Mac Computers &amp; AI-Ready Laptops Catalog
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Store your Apple Mac models, RTX/NPU AI laptops, specs, warranty terms, and pricing for instant invoice quoting.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
          className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all shadow-sm whitespace-nowrap shrink-0"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          <span>{showForm ? 'Close Form' : 'Add Hardware Model'}</span>
        </button>
      </div>

      {/* Add / Edit Hardware Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[#0099FF]/40 bg-[#0A1633] p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-[#152852] pb-3">
            <h3 className="text-sm font-semibold text-slate-100">
              {editingId ? 'Edit Hardware / Service Model' : 'Add Mac, AI Laptop, or Service'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label htmlFor="cat-category" className="block font-medium text-slate-300 mb-1">
                Category
              </label>
              <select
                id="cat-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CatalogCategory)}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cat-name" className="block font-medium text-slate-300 mb-1">
                Model / Hardware Name *
              </label>
              <input
                id="cat-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder='e.g. MacBook Pro 14" M4 Pro or Asus ROG Zephyrus G16 AI'
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cat-sku" className="block font-medium text-slate-300 mb-1">
                SKU / Model Code
              </label>
              <input
                id="cat-sku"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder={`Auto (${getSkuPrefix(category)}-01)`}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cat-specs" className="block font-medium text-slate-300 mb-1">
                Chip, RAM, Storage &amp; GPU Specs
              </label>
              <input
                id="cat-specs"
                type="text"
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
                placeholder="e.g. Apple M4 Pro 12-Core · 24GB Unified · 1TB SSD · Space Black"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cat-condition" className="block font-medium text-slate-300 mb-1">
                Condition
              </label>
              <select
                id="cat-condition"
                value={condition}
                onChange={(e) => setCondition(e.target.value as HardwareCondition)}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              >
                {CONDITION_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cat-warranty" className="block font-medium text-slate-300 mb-1">
                Warranty Coverage
              </label>
              <input
                id="cat-warranty"
                type="text"
                value={warranty}
                onChange={(e) => setWarranty(e.target.value)}
                placeholder="e.g. 12 Months AppleCare / Shop"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cat-curr" className="block font-medium text-slate-300 mb-1">
                Currency
              </label>
              <select
                id="cat-curr"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              >
                <option value="UGX">UGX</option>
                <option value="USD">USD</option>
                <option value="ZAR">ZAR</option>
              </select>
            </div>

            <div>
              <label htmlFor="cat-price" className="block font-medium text-slate-300 mb-1">
                Selling Price *
              </label>
              <input
                id="cat-price"
                type="number"
                required
                min={0}
                step="any"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="0"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="cat-tax" className="block font-medium text-slate-300 mb-1">
                  Default Tax %
                </label>
                <input
                  id="cat-tax"
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(e.target.value)}
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cat-stock" className="block font-medium text-slate-300 mb-1">
                  In Stock (Opt.)
                </label>
                <input
                  id="cat-stock"
                  type="number"
                  min={0}
                  step={1}
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  placeholder="—"
                  className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-[#0099FF]/70 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cat-unit" className="block font-medium text-slate-300 mb-1">
                Unit Label
              </label>
              <input
                id="cat-unit"
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Unit / Laptop / Pack"
                className="w-full rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-slate-100 focus:border-[#0099FF]/70 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="rounded-md border border-[#152852] bg-[#040C1E] px-4 py-2 font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-4 py-2 font-semibold text-white hover:brightness-110"
            >
              {editingId ? 'Save Model Changes' : 'Save to Catalog'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#152852] bg-[#0A1633] p-1">
          {CATEGORY_TABS.map((tab) => {
            const count = db.catalog.filter((i) => matchesCategory(i, tab.value)).length;
            const active = categoryFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setCategoryFilter(tab.value)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0077ED]/20 text-[#4CC9FF]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label} <span className="ml-1 font-mono text-[11px] opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-auto">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Filter hardware catalog"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search Mac, RTX, M4, SKU..."
            className="w-full sm:w-64 rounded-md border border-[#152852] bg-[#0A1633] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#0099FF]/70 focus:outline-none"
          />
        </div>
      </div>

      {/* Catalog Table */}
      <div className="rounded-lg border border-[#152852] bg-[#0A1633] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
            <Laptop className="h-7 w-7 text-slate-500 mb-3" />
            <p className="text-sm font-medium text-slate-200">
              {db.catalog.length === 0
                ? 'No Mac computers or AI-ready laptops in catalog yet'
                : 'No catalog items match your filter'}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              {db.catalog.length === 0
                ? 'Add your real Apple Mac models, RTX/NPU AI laptops, specs, and pricing to quote clients in one click.'
                : 'Adjust the category filter or search term, or add a new hardware model.'}
            </p>
            <button
              type="button"
              onClick={openCreateForm}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add First Hardware Model</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile / Android Card List */}
            <div className="md:hidden divide-y divide-[#152852]">
              {filtered.map((item) => (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#4CC9FF]">
                          {item.sku}
                        </span>
                        <span className="rounded border border-[#152852] bg-[#040C1E] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                          {formatCatalogCategoryLabel(item.category)}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-slate-100">
                        {item.name}
                      </h3>
                      {item.specs && (
                        <p className="mt-0.5 text-xs text-slate-400 break-words">
                          {item.specs}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                        {formatCurrency(item.unitPrice, item.defaultCurrency)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {item.defaultTaxPercent}% tax · {item.unit}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <div>
                      {item.warranty || 'No warranty note'}
                      {item.condition ? ` · ${item.condition}` : ''}
                    </div>
                    <div className="font-mono text-slate-300">
                      Stock: {item.stockQty !== undefined ? item.stockQty : '—'}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onReceiptCatalogItem(item)}
                      aria-label={`Sell ${item.name} on receipt`}
                      className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <ReceiptIcon className="h-3.5 w-3.5" />
                      <span>Receipt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuoteCatalogItem(item)}
                      aria-label={`Bill ${item.name} on invoice`}
                      className="inline-flex items-center gap-1.5 rounded border border-[#0099FF]/40 bg-[#0077ED]/15 px-3 py-1.5 text-xs font-medium text-[#4CC9FF] hover:bg-[#0077ED]/25"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      <span>Bill</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      aria-label={`Edit ${item.name}`}
                      className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#040C1E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-[#1E3A73] hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(item)}
                      aria-label={`Delete ${item.name}`}
                      className="rounded border border-[#152852] bg-[#040C1E] p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#152852] bg-[#060F24] text-[11px] font-semibold text-slate-400">
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Hardware / Model &amp; Specs</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Warranty / Cond.</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3 text-right">Price</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#152852]">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-[#0D1E45]/55 transition-colors">
                      <td className="px-4 py-3 font-mono font-semibold text-[#4CC9FF] whitespace-nowrap">
                        {item.sku}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-100">{item.name}</div>
                        {item.specs && (
                          <div className="text-[11px] text-slate-400 mt-0.5">{item.specs}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        {formatCatalogCategoryLabel(item.category)}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        <span>{item.warranty || '—'}</span>
                        {item.condition && (
                          <span className="text-slate-500"> · {item.condition}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {item.stockQty !== undefined ? item.stockQty : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-100 tabular-nums whitespace-nowrap">
                        <div>{formatCurrency(item.unitPrice, item.defaultCurrency)}</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {item.defaultTaxPercent}% tax · {item.unit}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onReceiptCatalogItem(item)}
                            title="Issue Direct Sale Receipt for this model"
                            aria-label={`Sell ${item.name} on receipt`}
                            className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                          >
                            <ReceiptIcon className="h-3 w-3" />
                            <span>Receipt</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuoteCatalogItem(item)}
                            title="Create Invoice for this model"
                            aria-label={`Bill ${item.name} on invoice`}
                            className="inline-flex items-center gap-1 rounded border border-[#0099FF]/40 bg-[#0077ED]/15 px-2.5 py-1 text-[11px] font-medium text-[#4CC9FF] hover:bg-[#0077ED]/25"
                          >
                            <FilePlus2 className="h-3 w-3" />
                            <span>Bill</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            title="Edit Catalog Item"
                            aria-label={`Edit ${item.name}`}
                            className="rounded border border-[#152852] p-1.5 text-slate-300 hover:border-[#1E3A73] hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(item)}
                            title="Delete Catalog Item"
                            aria-label={`Delete ${item.name}`}
                            className="rounded border border-[#152852] p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove Catalog Model?"
        description={
          pendingDelete
            ? `Remove "${pendingDelete.name}" (${pendingDelete.sku}) from your Hardware Catalog? Existing invoices and receipts will not be affected.`
            : ''
        }
        confirmLabel="Remove Model"
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteCatalogItem(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
