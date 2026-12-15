import React from 'react';
import { CalendarClock, MonitorPlay, ShieldCheck, Tv, WifiOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PWAInstallButton } from '../PWAInstallButton';
import { Button, Card } from '../ui/Primitives';

export const LoginView: React.FC<{ onOpenPlayer: () => void }> = ({ onOpenPlayer }) => {
  const { signInWithGoogle, authError, loading } = useAuth();

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Branded Visual Panel */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-[#0A2C34] px-6 py-8 text-[#FAF7F2] sm:px-10 lg:col-span-6 lg:px-14 lg:py-12">
        {/* Subtle Architectural Grid & Warm Amber Accent Geometry */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(250,247,242,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(250,247,242,0.08) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border border-[#F59E0B]/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full border border-[#5EEAD4]/15"
        />

        <header className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#147D87] via-[#0F4C5C] to-[#D97706] text-white shadow-md">
              <Tv className="h-5 w-5" />
            </div>
            <span className="font-display text-base font-semibold tracking-tight text-white whitespace-nowrap">
              BistroScreen Signage CMS
            </span>
          </div>
          <div className="flex items-center gap-2.5 lg:hidden">
            <PWAInstallButton variant="dark" />
          </div>
        </header>

        <div className="relative z-10 my-12 max-w-xl space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-[#FBBF24]">
              Hospitality Display Network
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
              Orchestrate dining room screens from one calm console.
            </h1>
            <p className="max-w-lg text-sm text-[#CBE0E4] leading-relaxed">
              Manage menu photography, promotional videos, daypart schedules, and live Android
              kiosk displays across every restaurant outlet.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 border-t border-white/12 pt-7">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FBBF24]">
                <CalendarClock className="h-4 w-4 shrink-0" />
                <span>Daypart Scheduling</span>
              </div>
              <p className="mt-1.5 text-xs text-[#B7D1D6] leading-relaxed">
                Switch Breakfast, Lunch, and Dinner playlists automatically in local outlet time.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#5EEAD4]">
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>Offline Kiosk Cache</span>
              </div>
              <p className="mt-1.5 text-xs text-[#B7D1D6] leading-relaxed">
                Screens verify checksums and keep playing smoothly even when Wi-Fi drops.
              </p>
            </div>
          </div>
        </div>

        <footer className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-5 text-xs text-[#9BBCC2]">
          <span>BistroScreen Digital Signage Platform · Timezone Asia/Male</span>
          <div className="hidden lg:flex items-center gap-2.5">
            <PWAInstallButton variant="dark" />
          </div>
        </footer>
      </section>

      {/* Right Sign-In Panel */}
      <section className="flex flex-col justify-between px-6 py-8 sm:px-10 lg:col-span-6 lg:px-14 lg:py-12">
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onOpenPlayer}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD5C7] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F5F0E8] hover:border-[#C9BFAF] transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]"
          >
            <MonitorPlay className="h-3.5 w-3.5 text-[#0F4C5C]" />
            Open Kiosk Player
          </button>
        </div>

        <main className="mx-auto my-auto w-full max-w-md py-10">
          <Card className="border-[#E4DDD0] bg-[#FFFEFC] p-8 shadow-[0_12px_32px_-16px_rgba(28,25,23,0.12)]">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]">
              <ShieldCheck className="h-5.5 w-5.5" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight text-[#1C1917]">
              Restaurant Signage Control
            </h2>
            <p className="mt-2 text-sm text-[#57534E] leading-relaxed">
              Sign in with your authorized Google workspace account to manage restaurant media,
              playlists, schedules, and Android kiosk displays.
            </p>

            {authError && (
              <div className="mt-5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#9F1239]">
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
                className="w-full rounded-lg border border-[#DDD5C7] bg-[#F7F3EC] px-4 py-2.5 text-sm font-medium text-[#1C1917] hover:bg-[#EFE9DF] transition-colors cursor-pointer min-h-[40px]"
              >
                Launch Kiosk Display Mode
              </button>
            </div>

            <p className="mt-6 border-t border-[#EFE9DE] pt-4 text-xs text-[#78716C] leading-relaxed">
              First authorized user automatically receives Super Admin privileges. Kiosk screens pair
              separately via six-character device codes.
            </p>
          </Card>
        </main>

        <div className="text-center text-xs text-[#78716C] lg:text-right">
          Authorized Team Access Only
        </div>
      </section>
    </div>
  );
};
