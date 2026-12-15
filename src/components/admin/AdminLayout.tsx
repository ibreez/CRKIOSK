import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Image as ImageIcon,
  LayoutDashboard,
  ListVideo,
  LogOut,
  Menu,
  Monitor,
  MonitorPlay,
  Send,
  Settings,
  Tv,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import type { AdminSection } from '../../types/signage';
import { PWAInstallButton } from '../PWAInstallButton';

interface NavItem {
  id: AdminSection;
  label: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'media', label: 'Media Library', icon: <ImageIcon className="h-4 w-4" /> },
  { id: 'playlists', label: 'Playlists', icon: <ListVideo className="h-4 w-4" /> },
  { id: 'scheduling', label: 'Scheduling', icon: <CalendarClock className="h-4 w-4" /> },
  { id: 'devices', label: 'Devices', icon: <Monitor className="h-4 w-4" /> },
  { id: 'publishing', label: 'Publishing', icon: <Send className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
];

export const AdminLayout: React.FC<{
  activeSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  onOpenPlayer: () => void;
  children: React.ReactNode;
}> = ({ activeSection, onSelectSection, onOpenPlayer, children }) => {
  const { authUser, signOut, timezone } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [maleClock, setMaleClock] = useState('');

  useEffect(() => {
    const updateClock = () => {
      try {
        const tz = timezone || 'Asia/Male';
        const ianaTz = tz.toLowerCase() === 'asia/male' ? 'Indian/Maldives' : tz;
        const formatted = new Intl.DateTimeFormat('en-GB', {
          timeZone: ianaTz,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          day: '2-digit',
          month: 'short',
          hour12: false,
        }).format(new Date());
        setMaleClock(formatted);
      } catch {
        setMaleClock(new Date().toLocaleTimeString());
      }
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, [timezone]);

  const currentTitle = NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Overview';

  const SidebarContent = (
    <div className="flex h-full flex-col rounded-2xl bg-[#0A2C34] text-[#D2E3E6] shadow-[0_12px_32px_-16px_rgba(10,44,52,0.55)] border border-[#14434E]">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#17858F] via-[#0F4C5C] to-[#D97706] text-white shadow-sm">
            <Tv className="h-4.5 w-4.5" />
          </div>
          <span className="font-display truncate text-sm font-semibold tracking-tight text-[#FAF7F2] whitespace-nowrap">
            BistroScreen CMS
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-[#9BBCC2] hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-5 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const active = item.id === activeSection;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileOpen(false);
              }}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap min-h-[42px]',
                active
                  ? 'bg-white/14 text-[#FAF7F2] shadow-xs ring-1 ring-white/15'
                  : 'text-[#B2CCD0] hover:bg-white/[0.07] hover:text-[#FAF7F2]'
              )}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className={cn('shrink-0', active ? 'text-[#FBBF24]' : 'text-[#7FA7AE]')}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </span>
              {active && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FBBF24]"
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3.5 space-y-2.5">
        <button
          type="button"
          onClick={onOpenPlayer}
          className="flex w-full items-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-xs font-medium text-[#FAF7F2] hover:bg-white/[0.12] transition-colors cursor-pointer min-h-[40px]"
        >
          <MonitorPlay className="h-4 w-4 text-[#FBBF24] shrink-0" />
          <span className="truncate">Open Kiosk Player</span>
        </button>

        {authUser && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/15 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#FAF7F2]">
                {authUser.displayName || authUser.email}
              </p>
              <p className="truncate text-[11px] text-[#9BBCC2] capitalize">
                {authUser.roleName.replace('_', ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={signOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-[#9BBCC2] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#FAF7F2] text-[#1C1917]">
      {/* Desktop Rounded Dark-Teal Sidebar */}
      <aside className="hidden w-[272px] shrink-0 lg:block lg:p-3 lg:pr-0">
        <div className="sticky top-3 h-[calc(100vh-1.5rem)]">{SidebarContent}</div>
      </aside>

      {/* Mobile Slide-Out Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex p-2.5 lg:hidden">
          <div
            className="fixed inset-0 bg-[#1C1917]/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[84vw]">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-6 border-b border-[#E4DDD0] bg-[#FAF7F2]/92 px-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-[#57534E] hover:bg-[#EFE9DF] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden text-[#78716C] sm:inline whitespace-nowrap">Signage</span>
              <span className="hidden text-[#C9BFAF] sm:inline">/</span>
              <h1 className="truncate font-display text-base font-semibold text-[#1C1917]">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline-block font-mono text-xs text-[#57534E] tabular-nums whitespace-nowrap">
              {timezone} · {maleClock}
            </span>
            <PWAInstallButton />
            <button
              type="button"
              onClick={onOpenPlayer}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C5C] px-3.5 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#0B3B47] transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] shadow-xs"
            >
              <MonitorPlay className="h-3.5 w-3.5 text-[#FBBF24]" />
              <span className="hidden sm:inline">Kiosk Player</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-8">{children}</main>
      </div>
    </div>
  );
};
