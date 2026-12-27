import React, { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="flex h-9 items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-950/92 px-2.5 text-[11px] font-bold text-emerald-300 shadow-lg transition-colors hover:bg-emerald-900 sm:text-xs"
        title="Install on Mobile Phone"
      >
        {isInstallable ? <Download className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
        <span>{isInstallable ? 'Install' : 'Mobile App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="relative w-full max-w-sm rounded-2xl border border-white/20 bg-slate-950 p-5 text-left shadow-2xl">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20"
              aria-label="Close install guide"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2.5">
              <img
                src="/pwa-192x192.png"
                alt="Offroad Ultimate App Icon"
                className="h-12 w-12 rounded-xl border border-amber-400/40"
              />
              <div>
                <h3 className="font-display text-lg font-black italic text-white leading-tight">
                  Install on Mobile
                </h3>
                <p className="text-[11px] text-amber-400 font-semibold">Full-Screen Offline Game App</p>
              </div>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-200 leading-relaxed">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="mb-1 font-bold text-emerald-400">
                  {isIOS ? 'Android Chrome:' : 'Android (Chrome / Edge):'}
                </div>
                <ol className="list-decimal space-y-1 pl-4 text-slate-300">
                  <li>Open the game link in Chrome on your phone.</li>
                  <li>Tap the <strong>⋮ (Menu)</strong> icon at top-right.</li>
                  <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                  <li>The game icon appears on your phone and plays full-screen &amp; offline.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="mb-1 font-bold text-sky-400">iPhone / iPad (Safari):</div>
                <ol className="list-decimal space-y-1 pl-4 text-slate-300">
                  <li>Tap the <strong>Share</strong> button in Safari.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-amber-400 py-2.5 text-sm font-black italic text-slate-950 hover:bg-amber-300"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-400/50 bg-slate-950/95 px-3 py-1 text-[11px] font-bold text-amber-300 shadow-xl">
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline Mode — Playing from phone cache</span>
    </div>
  );
};
