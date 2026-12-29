'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallContextValue {
  openPrompt: () => void;
  showInstallButton: boolean;
}

const PWAInstallContext = createContext<PWAInstallContextValue | null>(null);
const PROMPT_DISMISSED_KEY = 'adak:pwa-install-prompt-dismissed';

export function usePWAInstall() {
  const context = useContext(PWAInstallContext);
  if (!context) {
    throw new Error('usePWAInstall must be used within PWAInstallPrompt');
  }
  return context;
}

export default function PWAInstallPrompt({ children }: { children: React.ReactNode }) {
  const [isMobile, setIsMobile] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [installError, setInstallError] = useState('');

  useEffect(() => {
    const userAgent = navigator.userAgent;
    const mobile = /Android|iPhone|iPad|iPod/i.test(userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const ios = /iPhone|iPad|iPod/i.test(userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;

    setIsMobile(mobile);
    setIsIOS(ios);
    setIsInstalled(standalone);

    if (mobile && !standalone && !localStorage.getItem(PROMPT_DISMISSED_KEY)) {
      setIsOpen(true);
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
      setShowInstructions(false);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsOpen(false);
      localStorage.setItem(PROMPT_DISMISSED_KEY, 'true');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const closePrompt = () => {
    localStorage.setItem(PROMPT_DISMISSED_KEY, 'true');
    setIsOpen(false);
    setShowInstructions(false);
    setInstallError('');
  };

  const handleInstall = async () => {
    if (!installPrompt) {
      setShowInstructions(true);
      return;
    }

    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (outcome === 'accepted') {
        setIsInstalled(true);
        closePrompt();
      } else {
        setShowInstructions(true);
      }
    } catch (error) {
      console.error('Unable to open the browser install prompt:', error);
      setInstallError('باز کردن پنجرهٔ نصب ممکن نشد. از راهنمای مرورگر برای افزودن به صفحهٔ اصلی استفاده کنید.');
      setShowInstructions(true);
    }
  };

  return (
    <PWAInstallContext.Provider value={{
      openPrompt: () => {
        setIsOpen(true);
        setShowInstructions(false);
        setInstallError('');
      },
      showInstallButton: isMobile && !isInstalled,
    }}>
      {children}
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-6 text-right text-white shadow-2xl"
            dir="rtl"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500 text-slate-950">
                  <Download className="h-6 w-6" />
                </span>
                <div>
                  <h2 id="pwa-install-title" className="font-black">آداک را به صفحهٔ اصلی اضافه کنیم؟</h2>
                  <p className="mt-1 text-xs text-slate-400">مثل یک اپلیکیشن، سریع و تمام‌صفحه باز می‌شود.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePrompt}
                aria-label="بستن"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(showInstructions || !installPrompt) && (
              <div className="mb-4 rounded-2xl bg-slate-800/80 p-4 text-sm leading-7 text-slate-200">
                {isIOS ? (
                  <>
                    <p className="mb-2 flex items-center gap-2 font-bold text-amber-400">
                      <Share className="h-4 w-4" />
                      در Safari:
                    </p>
                    <p>دکمهٔ اشتراک‌گذاری را بزنید، سپس «افزودن به صفحهٔ اصلی» را انتخاب کنید.</p>
                  </>
                ) : (
                  <p>اگر پنجرهٔ نصب باز نشد، منوی مرورگر را باز کنید و «نصب برنامه» یا «افزودن به صفحهٔ اصلی» را بزنید.</p>
                )}
              </div>
            )}

            {installError && <p role="alert" className="mb-4 text-xs text-red-300">{installError}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleInstall}
                className="flex-1 rounded-xl bg-amber-500 px-4 py-3 text-sm font-black text-slate-950 transition hover:bg-amber-400"
              >
                افزودن به صفحهٔ اصلی
              </button>
              <button
                type="button"
                onClick={closePrompt}
                className="rounded-xl border border-slate-700 px-4 py-3 text-sm font-bold text-slate-300 transition hover:bg-slate-800"
              >
                بعداً
              </button>
            </div>
          </section>
        </div>
      )}
    </PWAInstallContext.Provider>
  );
}
