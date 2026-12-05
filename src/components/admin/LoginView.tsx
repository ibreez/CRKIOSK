import React from 'react';
import { MonitorPlay, ShieldCheck, Tv } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PWAInstallButton } from '../PWAInstallButton';
import { Button, Card } from '../ui/Primitives';

export const LoginView: React.FC<{ onOpenPlayer: () => void }> = ({ onOpenPlayer }) => {
  const { signInWithGoogle, authError, loading } = useAuth();

  return (
    <div className="min-h-screen bg-[#0B0F17] bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.14),transparent_55%)] flex flex-col justify-between px-4 py-8 sm:px-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/30">
            <Tv className="h-4.5 w-4.5" />
          </div>
          <span className="font-display text-base font-semibold tracking-tight text-white">
            BistroScreen Signage CMS
          </span>
        </div>
        <div className="flex items-center gap-3">
          <PWAInstallButton variant="dark" />
          <button
            type="button"
            onClick={onOpenPlayer}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MonitorPlay className="h-3.5 w-3.5 text-blue-400" />
            Open Kiosk Player
          </button>
        </div>
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-12">
        <Card className="border-white/10 bg-[#121722] p-8 text-zinc-100 shadow-2xl">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/12 text-blue-400">
            <ShieldCheck className="h-5.5 w-5.5" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-white">
            Restaurant Signage Control
          </h1>
          <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
            Sign in with your authorized Google workspace account to manage restaurant media,
            playlists, schedules, and Android kiosk displays.
          </p>

          {authError && (
            <div className="mt-5 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200">
              {authError}
            </div>
          )}

          <div className="mt-6 space-y-3">
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              onClick={signInWithGoogle}
              disabled={loading}
            >
              Sign in with Google
            </Button>

            <button
              type="button"
              onClick={onOpenPlayer}
              className="w-full rounded-xl border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/[0.10] transition-colors cursor-pointer"
            >
              Launch Kiosk Display Mode
            </button>
          </div>

          <p className="mt-6 border-t border-white/10 pt-4 text-xs text-zinc-400 leading-relaxed">
            First authorized user automatically receives Super Admin privileges. Kiosk screens pair
            separately via six-character device codes.
          </p>
        </Card>
      </main>

      <footer className="mx-auto w-full max-w-5xl text-center text-xs text-zinc-500">
        BistroScreen Digital Signage Platform · Timezone Asia/Male
      </footer>
    </div>
  );
};
