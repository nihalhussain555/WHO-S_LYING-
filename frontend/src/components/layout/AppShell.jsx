import React, { useEffect, useState } from "react";
import { Navbar } from "./Navbar";

export function AppShell({ children, hideFooter = false }) {
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0A12] text-[#F8F7FF] relative overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[48rem] h-[28rem] rounded-full bg-[#7C3AED]/12 blur-[140px]" />
        <div className="absolute bottom-0 right-0 w-[30rem] h-[24rem] rounded-full bg-[#A78BFA]/7 blur-[140px]" />
      </div>

      <Navbar installPromptEvent={installPrompt} onInstallPwa={handleInstall} />

      <main className="relative z-10 flex-1 w-full">{children}</main>

      {!hideFooter && (
        <footer className="relative z-10 border-t border-white/5 bg-[#0B0A12]/90 py-8 mt-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#9993AA]">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-[#F8F7FF]">WHO&apos;S LYING?</span>
              <span>•</span>
              <span>TRUST NO ONE. FIND THE LIAR.</span>
            </div>
            <p>Real-time Social Deduction • 2–10 Players • Online &amp; Pass-and-Play</p>
          </div>
        </footer>
      )}
    </div>
  );
}
