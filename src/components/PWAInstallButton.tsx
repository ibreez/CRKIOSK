import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'light' | 'dark' }> = ({ variant = 'light' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClass =
    variant === 'dark'
      ? 'inline-flex items-center gap-2 rounded-lg border border-white/18 bg-white/[0.07] px-3.5 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-white/[0.14] hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]'
      : 'inline-flex items-center gap-2 rounded-lg border border-[#DDD5C7] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F5F0E8] hover:border-[#C9BFAF] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={buttonClass}>
        <Download className="h-3.5 w-3.5 text-[#D97706]" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={buttonClass}>
          <Download className="h-3.5 w-3.5 text-[#D97706]" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-xl border border-[#E4DDD0] bg-[#FFFEFC] p-6 shadow-2xl text-[#1C1917]">
              <div className="flex items-start justify-between gap-3 border-b border-[#EFE9DE] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F4C5C] text-[#FAF7F2]">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#1C1917]">
                      Install on iPhone or iPad
                    </h3>
                    <p className="text-[11px] text-[#57534E]">Safari Home Screen App</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install instructions"
                  className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#F3EFE7] hover:text-[#1C1917] transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-4 space-y-3 text-sm text-[#44403C]">
                <li className="flex items-start gap-3 rounded-lg border border-[#EFE9DE] bg-[#F7F3EC] p-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F4C5C] font-mono text-xs font-semibold text-[#FAF7F2]">
                    1
                  </span>
                  <span className="leading-relaxed">
                    Tap the <strong className="inline-flex items-center gap-1 text-[#1C1917]"><Share className="h-3.5 w-3.5 text-[#0F4C5C]" /> Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3 rounded-lg border border-[#EFE9DE] bg-[#F7F3EC] p-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#B45309] font-mono text-xs font-semibold text-[#FAF7F2]">
                    2
                  </span>
                  <span className="leading-relaxed">
                    Scroll down and select <strong className="text-[#1C1917]">Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#0F4C5C] py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#0B3B47] transition-colors cursor-pointer min-h-[40px]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
