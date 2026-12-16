import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CatalogView } from './components/CatalogView';
import { ClientModal } from './components/ClientModal';
import { ClientsView } from './components/ClientsView';
import { CompanyVaultView } from './components/CompanyVaultView';
import { InvoiceModal } from './components/InvoiceModal';
import { InvoicesView } from './components/InvoicesView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { ReceiptModal } from './components/ReceiptModal';
import { ReceiptsView } from './components/ReceiptsView';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import type {
  AppDatabase,
  CatalogItem,
  Client,
  CompanyProfile,
  CurrencyCode,
  Invoice,
  InvoiceStatus,
  LineItem,
  NavSection,
  PaymentMethod,
  PaymentOption,
  PdfPreviewTarget,
  Receipt,
  ReceiptStatus,
  ToastMessage,
} from './types/billing';
import { resolveAndroidBackAction } from './utils/androidApp';
import {
  computeNextReferenceNumber,
  reconcileAllInvoices,
} from './utils/billingMath';
import { preloadMuddeLogo } from './utils/pdfGenerator';
import {
  loadDatabase,
  parseAndValidateBackupJson,
  saveDatabase,
} from './utils/storage';

export default function App() {
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>(
    () => loadDatabase().company.defaultCurrency
  );

  // Modal states
  const [invoiceModalState, setInvoiceModalState] = useState<{
    open: boolean;
    invoice?: Invoice | null;
    preselectedClientId?: string;
    preselectedCatalogItem?: CatalogItem | null;
  }>({ open: false });

  const [receiptModalState, setReceiptModalState] = useState<{
    open: boolean;
    receipt?: Receipt | null;
    preselectedInvoiceId?: string;
    preselectedClientId?: string;
    preselectedCatalogItem?: CatalogItem | null;
  }>({ open: false });

  const [clientModalState, setClientModalState] = useState<{
    open: boolean;
    client?: Client | null;
  }>({ open: false });

  const [pdfPreviewTarget, setPdfPreviewTarget] = useState<PdfPreviewTarget | null>(
    null
  );

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (title: string, description?: string, tone: ToastMessage['tone'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-1), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const updateDb = useCallback((updater: (prev: AppDatabase) => AppDatabase) => {
    setDb((prev) => {
      const next = updater(prev);
      saveDatabase(next);
      return next;
    });
  }, []);

  useEffect(() => {
    preloadMuddeLogo();
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    const action = params.get('action');
    if (
      tab === 'overview' ||
      tab === 'invoices' ||
      tab === 'receipts' ||
      tab === 'clients' ||
      tab === 'catalog' ||
      tab === 'company'
    ) {
      setActiveSection(tab);
    }
    if (action === 'new-invoice') {
      setInvoiceModalState({ open: true, invoice: null });
    } else if (action === 'new-receipt') {
      setReceiptModalState({ open: true, receipt: null });
    }
  }, []);

  // Global Escape key closes top-most modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pdfPreviewTarget) {
        setPdfPreviewTarget(null);
      } else if (receiptModalState.open) {
        setReceiptModalState({ open: false });
      } else if (invoiceModalState.open) {
        setInvoiceModalState({ open: false });
      } else if (clientModalState.open) {
        setClientModalState({ open: false });
      } else if (mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pdfPreviewTarget,
    receiptModalState.open,
    invoiceModalState.open,
    clientModalState.open,
    mobileMenuOpen,
  ]);

  const backStateRef = useRef({
    hasPdfPreview: false,
    receiptModalOpen: false,
    invoiceModalOpen: false,
    clientModalOpen: false,
    mobileMenuOpen: false,
    activeSection: 'overview' as NavSection,
  });

  useEffect(() => {
    backStateRef.current = {
      hasPdfPreview: Boolean(pdfPreviewTarget),
      receiptModalOpen: receiptModalState.open,
      invoiceModalOpen: invoiceModalState.open,
      clientModalOpen: clientModalState.open,
      mobileMenuOpen,
      activeSection,
    };
  }, [
    pdfPreviewTarget,
    receiptModalState.open,
    invoiceModalState.open,
    clientModalState.open,
    mobileMenuOpen,
    activeSection,
  ]);

  // Native Android hardware/gesture Back button integration (Capacitor)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let removeListener: (() => void) | undefined;
    let active = true;

    CapacitorApp.addListener('backButton', () => {
      const action = resolveAndroidBackAction(backStateRef.current);
      switch (action.type) {
        case 'CLOSE_PDF_PREVIEW':
          setPdfPreviewTarget(null);
          break;
        case 'CLOSE_RECEIPT_MODAL':
          setReceiptModalState({ open: false });
          break;
        case 'CLOSE_INVOICE_MODAL':
          setInvoiceModalState({ open: false });
          break;
        case 'CLOSE_CLIENT_MODAL':
          setClientModalState({ open: false });
          break;
        case 'CLOSE_MOBILE_MENU':
          setMobileMenuOpen(false);
          break;
        case 'NAVIGATE_OVERVIEW':
          setActiveSection('overview');
          break;
        case 'EXIT_APP':
          void CapacitorApp.exitApp();
          break;
      }
    }).then((handle) => {
      if (active) {
        removeListener = () => void handle.remove();
      } else {
        void handle.remove();
      }
    });

    return () => {
      active = false;
      removeListener?.();
    };
  }, []);

  const currentYear = new Date().getFullYear();
  const nextInvoiceNumber = computeNextReferenceNumber(
    db.company.invoicePrefix || 'INV',
    currentYear,
    db.sequences.invoice,
    db.invoices.map((i) => i.invoiceNumber)
  );
  const nextReceiptNumber = computeNextReferenceNumber(
    db.company.receiptPrefix || 'RCT',
    currentYear,
    db.sequences.receipt,
    db.receipts.map((r) => r.receiptNumber)
  );

  // Client handlers
  const handleSaveClient = (
    clientData: Omit<Client, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      updateDb((prev) => ({
        ...prev,
        clients: prev.clients.map((c) =>
          c.id === existingId ? { ...c, ...clientData } : c
        ),
      }));
      pushToast('Client updated', clientData.name);
    } else {
      const created: Client = {
        ...clientData,
        id: `cli-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      updateDb((prev) => ({
        ...prev,
        clients: [created, ...prev.clients],
      }));
      pushToast('Client added', created.name);
    }
    setClientModalState({ open: false });
  };

  const handleQuickCreateClient = (
    clientData: Omit<Client, 'id' | 'createdAt'>
  ): Client => {
    const created: Client = {
      ...clientData,
      id: `cli-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    updateDb((prev) => ({
      ...prev,
      clients: [created, ...prev.clients],
    }));
    pushToast('Client quick-created', created.name);
    return created;
  };

  const handleDeleteClient = (clientId: string) => {
    const target = db.clients.find((c) => c.id === clientId);
    const hasRecords =
      db.invoices.some((i) => i.clientId === clientId) ||
      db.receipts.some((r) => r.clientId === clientId);
    if (hasRecords) {
      pushToast(
        'Client has linked records',
        'Delete or reassign linked invoices and receipts before deleting this client.',
        'error'
      );
      return;
    }
    updateDb((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== clientId),
    }));
    pushToast('Client deleted', target?.name, 'info');
  };

  // Invoice handlers
  const handleSaveInvoice = (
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
  ) => {
    const nowIso = new Date().toISOString();
    if (existingId) {
      updateDb((prev) => {
        const updatedInvoices = prev.invoices.map((inv) =>
          inv.id === existingId
            ? {
                ...inv,
                ...payload,
                updatedAt: nowIso,
              }
            : inv
        );
        return {
          ...prev,
          invoices: reconcileAllInvoices(
            updatedInvoices,
            prev.receipts,
            undefined,
            prev.company.exchangeRatesPerUsd
          ),
        };
      });
      pushToast('Invoice updated', payload.invoiceNumber);
    } else {
      const newInv: Invoice = {
        id: `inv-${Date.now()}`,
        ...payload,
        amountPaid: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      updateDb((prev) => ({
        ...prev,
        sequences: {
          ...prev.sequences,
          invoice: prev.sequences.invoice + 1,
        },
        invoices: reconcileAllInvoices(
          [newInv, ...prev.invoices],
          prev.receipts,
          undefined,
          prev.company.exchangeRatesPerUsd
        ),
      }));
      pushToast('Invoice saved', payload.invoiceNumber);
    }
    setInvoiceModalState({ open: false });
  };

  const handleDuplicateInvoice = (inv: Invoice) => {
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    const dueIso = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const dup: Invoice = {
      ...inv,
      id: `inv-${Date.now()}`,
      invoiceNumber: nextInvoiceNumber,
      issueDate: todayIso,
      dueDate: dueIso,
      status: 'DRAFT',
      amountPaid: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      lineItems: inv.lineItems.map((li, i) => ({
        ...li,
        id: `li-dup-${Date.now()}-${i}`,
      })),
    };
    updateDb((prev) => ({
      ...prev,
      sequences: {
        ...prev.sequences,
        invoice: prev.sequences.invoice + 1,
      },
      invoices: [dup, ...prev.invoices],
    }));
    pushToast('Invoice duplicated', `Created draft ${dup.invoiceNumber}`);
  };

  const handleMarkInvoiceSent = (invoiceId: string) => {
    updateDb((prev) => {
      const updated = prev.invoices.map((inv) =>
        inv.id === invoiceId ? { ...inv, status: 'SENT' as InvoiceStatus } : inv
      );
      return {
        ...prev,
        invoices: reconcileAllInvoices(
          updated,
          prev.receipts,
          undefined,
          prev.company.exchangeRatesPerUsd
        ),
      };
    });
    pushToast('Invoice marked as Sent');
  };

  const handleDeleteInvoice = (invoiceId: string) => {
    const target = db.invoices.find((i) => i.id === invoiceId);
    updateDb((prev) => ({
      ...prev,
      invoices: prev.invoices.filter((i) => i.id !== invoiceId),
      receipts: prev.receipts.map((r) =>
        r.invoiceId === invoiceId ? { ...r, invoiceId: undefined } : r
      ),
    }));
    pushToast('Invoice deleted', target?.invoiceNumber, 'info');
  };

  // Receipt handlers
  const handleSaveReceipt = (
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
  ) => {
    if (existingId) {
      updateDb((prev) => {
        const nextReceipts = prev.receipts.map((r) =>
          r.id === existingId ? { ...r, ...payload } : r
        );
        return {
          ...prev,
          receipts: nextReceipts,
          invoices: reconcileAllInvoices(
            prev.invoices,
            nextReceipts,
            undefined,
            prev.company.exchangeRatesPerUsd
          ),
        };
      });
      pushToast('Receipt updated', payload.receiptNumber);
    } else {
      const created: Receipt = {
        id: `rct-${Date.now()}`,
        ...payload,
        createdAt: new Date().toISOString(),
      };
      updateDb((prev) => {
        const nextReceipts = [created, ...prev.receipts];
        return {
          ...prev,
          sequences: {
            ...prev.sequences,
            receipt: prev.sequences.receipt + 1,
          },
          receipts: nextReceipts,
          invoices: reconcileAllInvoices(
            prev.invoices,
            nextReceipts,
            undefined,
            prev.company.exchangeRatesPerUsd
          ),
        };
      });
      pushToast(
        'Official receipt issued',
        `${payload.receiptNumber}${payload.invoiceId ? ' · Invoice balance updated' : ''}`
      );
    }
    setReceiptModalState({ open: false });
  };

  const handleDeleteReceipt = (receiptId: string) => {
    const target = db.receipts.find((r) => r.id === receiptId);
    updateDb((prev) => {
      const nextReceipts = prev.receipts.filter((r) => r.id !== receiptId);
      return {
        ...prev,
        receipts: nextReceipts,
        invoices: reconcileAllInvoices(
          prev.invoices,
          nextReceipts,
          undefined,
          prev.company.exchangeRatesPerUsd
        ),
      };
    });
    pushToast(
      'Receipt removed',
      target ? `${target.receiptNumber} · Linked invoice balances recalculated` : undefined,
      'info'
    );
  };

  // Company & Vault handlers
  const handleSaveCompany = (profile: CompanyProfile) => {
    updateDb((prev) => ({
      ...prev,
      company: profile,
    }));
    setDisplayCurrency(profile.defaultCurrency);
    pushToast('Company profile saved', 'Updates apply to all future PDFs and invoices.');
  };

  const handleSavePaymentOptions = (paymentOptions: PaymentOption[]) => {
    updateDb((prev) => ({
      ...prev,
      company: {
        ...prev.company,
        paymentOptions,
      },
    }));
    pushToast('Payment options updated', 'Settlement instructions updated across invoices & PDFs.');
  };

  const handleAddCatalogItem = (item: Omit<CatalogItem, 'id'>) => {
    const created: CatalogItem = {
      ...item,
      id: `cat-${Date.now()}`,
    };
    updateDb((prev) => ({
      ...prev,
      catalog: [created, ...prev.catalog],
    }));
    pushToast('Hardware model added', created.name);
  };

  const handleUpdateCatalogItem = (updated: CatalogItem) => {
    updateDb((prev) => ({
      ...prev,
      catalog: prev.catalog.map((c) => (c.id === updated.id ? updated : c)),
    }));
    pushToast('Catalog model updated', updated.name);
  };

  const handleDeleteCatalogItem = (itemId: string) => {
    updateDb((prev) => ({
      ...prev,
      catalog: prev.catalog.filter((c) => c.id !== itemId),
    }));
    pushToast('Catalog item removed', undefined, 'info');
  };

  const handleExportBackupJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MuddeAI-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast('JSON backup exported', a.download);
  };

  const handleImportBackupJson = (jsonText: string) => {
    const res = parseAndValidateBackupJson(jsonText);
    if (!res.ok) {
      pushToast('Restore failed', res.error, 'error');
      return;
    }
    const restored = res.data;
    saveDatabase(restored);
    setDb(restored);
    setDisplayCurrency(restored.company.defaultCurrency);
    pushToast(
      'Database restored from backup',
      `${restored.clients.length} clients · ${restored.invoices.length} invoices`
    );
  };

  const handleClearWorkspace = () => {
    updateDb((prev) => ({
      ...prev,
      version: 3,
      clients: [],
      invoices: [],
      receipts: [],
      catalog: [],
      sequences: {
        invoice: 0,
        receipt: 0,
      },
    }));
    pushToast('Workspace cleared', 'All clients, invoices, and receipts removed.');
  };

  return (
    <div className="flex min-h-screen bg-[#030917] text-[#F8FAFC]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        businessName={db.company.businessName}
        website={db.company.website}
        counts={{
          invoices: db.invoices.length,
          receipts: db.receipts.length,
          clients: db.clients.length,
          catalog: db.catalog.length,
        }}
        onExportCompanyPdf={() => setPdfPreviewTarget({ type: 'company-data' })}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          searchQuery={globalSearch}
          onSearchChange={setGlobalSearch}
          displayCurrency={displayCurrency}
          onDisplayCurrencyChange={setDisplayCurrency}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewInvoice={() => setInvoiceModalState({ open: true, invoice: null })}
          onIssueReceipt={() => setReceiptModalState({ open: true, receipt: null })}
        />

        <main className="flex-1 px-4 pt-6 pb-24 lg:pb-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              db={db}
              globalSearch={globalSearch}
              onClearSearch={() => setGlobalSearch('')}
              displayCurrency={displayCurrency}
              onNavigate={setActiveSection}
              onNewInvoice={() => setInvoiceModalState({ open: true, invoice: null })}
              onIssueReceipt={(invoiceId) =>
                setReceiptModalState({
                  open: true,
                  receipt: null,
                  preselectedInvoiceId: invoiceId,
                })
              }
              onAddClient={() => setClientModalState({ open: true, client: null })}
              onOpenPdfPreview={setPdfPreviewTarget}
              onEditInvoice={(inv) =>
                setInvoiceModalState({ open: true, invoice: inv })
              }
              onSavePaymentOptions={handleSavePaymentOptions}
            />
          )}

          {activeSection === 'invoices' && (
            <InvoicesView
              db={db}
              globalSearch={globalSearch}
              onNewInvoice={() => setInvoiceModalState({ open: true, invoice: null })}
              onEditInvoice={(inv) =>
                setInvoiceModalState({ open: true, invoice: inv })
              }
              onDuplicateInvoice={handleDuplicateInvoice}
              onMarkSent={handleMarkInvoiceSent}
              onDeleteInvoice={handleDeleteInvoice}
              onIssueReceiptForInvoice={(invoiceId) =>
                setReceiptModalState({
                  open: true,
                  receipt: null,
                  preselectedInvoiceId: invoiceId,
                })
              }
              onOpenPdfPreview={setPdfPreviewTarget}
            />
          )}

          {activeSection === 'receipts' && (
            <ReceiptsView
              db={db}
              globalSearch={globalSearch}
              onIssueReceipt={() => setReceiptModalState({ open: true, receipt: null })}
              onEditReceipt={(rct) =>
                setReceiptModalState({ open: true, receipt: rct })
              }
              onDeleteReceipt={handleDeleteReceipt}
              onOpenPdfPreview={setPdfPreviewTarget}
            />
          )}

          {activeSection === 'clients' && (
            <ClientsView
              db={db}
              globalSearch={globalSearch}
              displayCurrency={displayCurrency}
              onAddClient={() => setClientModalState({ open: true, client: null })}
              onEditClient={(cli) => setClientModalState({ open: true, client: cli })}
              onDeleteClient={handleDeleteClient}
              onNewInvoiceForClient={(clientId) =>
                setInvoiceModalState({
                  open: true,
                  invoice: null,
                  preselectedClientId: clientId,
                })
              }
              onIssueReceiptForClient={(clientId) =>
                setReceiptModalState({
                  open: true,
                  receipt: null,
                  preselectedClientId: clientId,
                })
              }
              onOpenPdfPreview={setPdfPreviewTarget}
            />
          )}

          {activeSection === 'catalog' && (
            <CatalogView
              db={db}
              globalSearch={globalSearch}
              onAddCatalogItem={handleAddCatalogItem}
              onUpdateCatalogItem={handleUpdateCatalogItem}
              onDeleteCatalogItem={handleDeleteCatalogItem}
              onQuoteCatalogItem={(item) =>
                setInvoiceModalState({
                  open: true,
                  invoice: null,
                  preselectedCatalogItem: item,
                })
              }
              onReceiptCatalogItem={(item) =>
                setReceiptModalState({
                  open: true,
                  receipt: null,
                  preselectedCatalogItem: item,
                })
              }
            />
          )}

          {activeSection === 'company' && (
            <CompanyVaultView
              db={db}
              onSaveCompany={handleSaveCompany}
              onAddCatalogItem={handleAddCatalogItem}
              onDeleteCatalogItem={handleDeleteCatalogItem}
              onOpenCatalog={() => setActiveSection('catalog')}
              onOpenPdfPreview={setPdfPreviewTarget}
              onExportBackupJson={handleExportBackupJson}
              onImportBackupJson={handleImportBackupJson}
              onClearWorkspace={handleClearWorkspace}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {invoiceModalState.open && (
        <InvoiceModal
          db={db}
          initialInvoice={invoiceModalState.invoice}
          preselectedClientId={invoiceModalState.preselectedClientId}
          preselectedCatalogItem={invoiceModalState.preselectedCatalogItem}
          nextInvoiceNumber={nextInvoiceNumber}
          onClose={() => setInvoiceModalState({ open: false })}
          onQuickCreateClient={handleQuickCreateClient}
          onSaveInvoice={handleSaveInvoice}
        />
      )}

      {receiptModalState.open && (
        <ReceiptModal
          db={db}
          initialReceipt={receiptModalState.receipt}
          preselectedInvoiceId={receiptModalState.preselectedInvoiceId}
          preselectedClientId={receiptModalState.preselectedClientId}
          preselectedCatalogItem={receiptModalState.preselectedCatalogItem}
          nextReceiptNumber={nextReceiptNumber}
          onClose={() => setReceiptModalState({ open: false })}
          onQuickCreateClient={handleQuickCreateClient}
          onSaveReceipt={handleSaveReceipt}
        />
      )}

      {clientModalState.open && (
        <ClientModal
          initialClient={clientModalState.client}
          onClose={() => setClientModalState({ open: false })}
          onSave={handleSaveClient}
        />
      )}

      {pdfPreviewTarget && (
        <PdfPreviewModal
          target={pdfPreviewTarget}
          db={db}
          onClose={() => setPdfPreviewTarget(null)}
          onDownloaded={(filename) =>
            pushToast('PDF downloaded', filename, 'success')
          }
          onShared={(filename) =>
            pushToast('PDF ready to share', filename, 'info')
          }
          onSavedToDrive={(filename) =>
            pushToast('Saved to Google Drive', `${filename} · Mudde AI PDFs`, 'success')
          }
        />
      )}

      <MobileBottomNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        counts={{
          invoices: db.invoices.length,
          receipts: db.receipts.length,
          clients: db.clients.length,
          catalog: db.catalog.length,
        }}
      />

      <OfflineIndicator />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
