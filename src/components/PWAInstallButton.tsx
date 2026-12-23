import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return compact ? null : (
      <p className="text-sm text-[var(--cv-ink-muted)]">
        Installed on this device for offline use.
      </p>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`cv-btn-primary inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3.5 py-2 text-sm min-h-[40px]' : 'px-5 py-3 text-base min-h-[48px]'
        }`}
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`cv-btn-secondary inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3.5 py-2 text-sm min-h-[40px]' : 'px-5 py-3 text-base min-h-[48px]'
          }`}
        >
          <Smartphone className="w-4 h-4" aria-hidden="true" />
          Install on iPhone / iPad
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="cv-surface w-full max-w-sm rounded-2xl p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="text-lg font-semibold">
                  Install for Offline Use
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] cursor-pointer"
                  aria-label="Close instructions"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--cv-ink-muted)] list-decimal list-inside">
                <li>Tap the <strong className="text-[var(--cv-ink)]">Share</strong> button in Safari.</li>
                <li>Scroll down and choose <strong className="text-[var(--cv-ink)]">Add to Home Screen</strong>.</li>
                <li>Tap <strong className="text-[var(--cv-ink)]">Add</strong> to keep ClearVoice available offline.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="cv-btn-primary mt-6 w-full min-h-[48px] rounded-xl font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return compact ? null : (
    <p className="text-sm text-[var(--cv-ink-muted)]">
      You can install ClearVoice from your browser menu using “Add to Home Screen” or “Install app” to keep all core functions available offline.
    </p>
  );
};
