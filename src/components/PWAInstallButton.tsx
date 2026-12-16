import { Capacitor } from '@capacitor/core';
import {
  Check,
  Copy,
  Download,
  QrCode,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { resolveInstallShareUrl } from '../utils/androidApp';
import { QRCodeSvg } from './QRCodeSvg';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'topbar' | 'card';
  collapsed?: boolean;
  onActionDone?: () => void;
}

export function PWAInstallButton({
  variant = 'sidebar',
  collapsed = false,
  onActionDone,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = resolveInstallShareUrl(
    typeof window !== 'undefined' ? window.location.origin : ''
  );

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  // Suppress install CTA when already running inside native Capacitor APK or standalone mode
  if (isInstalled || Capacitor.isNativePlatform()) {
    return null;
  }

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      await install();
      onActionDone?.();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const triggerButton =
    variant === 'topbar' ? (
      <button
        type="button"
        onClick={handlePrimaryClick}
        aria-label="Install Android App"
        title="Install Mudde AI on Android or Desktop"
        className="inline-flex items-center gap-1.5 rounded-md border border-[#0099FF]/45 bg-[#0077ED]/15 px-2.5 py-1.5 text-xs font-medium text-[#4CC9FF] hover:bg-[#0077ED]/25 transition-colors whitespace-nowrap shrink-0"
      >
        <Smartphone className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden xl:inline">
          {isInstallable ? 'Install App' : 'Android App'}
        </span>
      </button>
    ) : variant === 'card' ? (
      <button
        type="button"
        onClick={handlePrimaryClick}
        className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all shadow-sm whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        <span>{isInstallable ? 'Install Mudde AI App' : 'Install on Android'}</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={handlePrimaryClick}
        title={collapsed ? 'Install Android App' : undefined}
        aria-label="Install Android App"
        className="flex w-full items-center justify-center gap-2 rounded-md border border-[#0099FF]/40 bg-[#0077ED]/14 px-3 py-2 text-xs font-semibold text-[#4CC9FF] hover:bg-[#0077ED]/25 transition-colors whitespace-nowrap"
      >
        <Smartphone className="h-4 w-4 shrink-0 text-[#00B4FF]" />
        {!collapsed && (
          <span>{isInstallable ? 'Install App' : 'Install Android App'}</span>
        )}
      </button>
    );

  return (
    <>
      {triggerButton}

      {showGuide &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/80 backdrop-blur-xs"
              onClick={() => setShowGuide(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="android-install-title"
              className="relative z-10 max-h-[88vh] overflow-y-auto w-full max-w-md rounded-lg border border-[#152852] bg-[#050D21] p-5 shadow-2xl space-y-4 text-xs"
            >
            <div className="flex items-start justify-between gap-3 border-b border-[#152852] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white p-1 ring-1 ring-[#0099FF]/40">
                  <img
                    src="/pwa-192x192.png"
                    alt="Mudde AI App Icon"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <h2
                    id="android-install-title"
                    className="text-sm font-semibold text-slate-100"
                  >
                    Mudde AI Android App
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Scan QR on Android or install via Chrome · <span className="font-mono text-[#4CC9FF]">com.muddeai.ops</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="rounded p-1 text-slate-400 hover:bg-[#0A1633] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) {
                    setShowGuide(false);
                    onActionDone?.();
                  }
                }}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-[#007BFF] to-[#0052CC] px-4 py-2.5 text-xs font-semibold text-white hover:brightness-110 shadow-sm"
              >
                <Download className="h-4 w-4" />
                <span>Install Mudde AI App Now</span>
              </button>
            )}

            {/* Scannable QR Code for Android Phone */}
            <div className="flex items-center gap-3.5 rounded-md border border-[#152852] bg-[#0A1633] p-3">
              <QRCodeSvg value={shareUrl} size={96} className="shrink-0" />
              <div className="min-w-0 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 font-semibold text-[#4CC9FF]">
                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                  <span>Scan with Android Camera</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Point your Android phone camera at this QR code to open and install Mudde AI
                  directly on your home screen.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div
                className={`rounded-md border p-3.5 space-y-1.5 ${
                  isAndroid || !isIOS
                    ? 'border-[#0099FF]/40 bg-[#0A1633]'
                    : 'border-[#152852] bg-[#040C1E]'
                }`}
              >
                <div className="font-semibold text-[#4CC9FF]">
                  Android Phone / Tablet (Chrome)
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-300 leading-relaxed">
                  <li>
                    Open this Mudde AI link in{' '}
                    <strong className="text-white">Google Chrome</strong> on Android.
                  </li>
                  <li>
                    Tap <strong className="text-white">⋮ Menu</strong> →{' '}
                    <strong className="text-white">Install app</strong> (or{' '}
                    <strong className="text-white">Add to Home screen</strong>).
                  </li>
                  <li>
                    Launches full-screen with Mudde AI adaptive icon, shortcuts, and offline PDF
                    generation.
                  </li>
                </ol>
              </div>

              <div className="rounded-md border border-[#152852] bg-[#040C1E] p-3 space-y-1">
                <div className="font-semibold text-slate-200">
                  Native Android Studio / APK Project
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Capacitor Android workspace ready in{' '}
                  <span className="font-mono text-[#4CC9FF]">android/</span>. Sync updates via{' '}
                  <span className="font-mono text-slate-200">npm run android:sync</span> and build
                  signed APKs in Android Studio.
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md border border-[#152852] bg-[#040C1E] px-3 py-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <WifiOff className="h-3.5 w-3.5 text-emerald-400" />
                  Offline service worker active
                </span>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1 rounded border border-[#152852] bg-[#0A1633] px-2.5 py-1 font-medium text-slate-200 hover:border-[#0099FF]/50 hover:text-white whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy App Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-md border border-[#152852] bg-[#040C1E] px-4 py-2 font-medium text-slate-300 hover:text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
