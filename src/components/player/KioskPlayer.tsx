import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Delete, Maximize2, Play, RefreshCw, Square, Tv, Wifi, WifiOff } from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useScreenWakeLock } from '../../hooks/useScreenWakeLock';
import {
  clearAllKioskMediaCache,
  clearKioskCredentials,
  estimateStorageUsageMb,
  getCachedManifest,
  getCachedMediaObjectUrl,
  getKioskCredentials,
  getStoredDeviceCode,
  saveKioskCredentials,
  setStoredDeviceCode,
  sha256HexFromBuffer,
  synchronizeManifestAtomically,
  type KioskCredentials,
} from '../../services/kioskCache';
import type { DeviceManifestPayload, ManifestMediaItem, ManifestPlaylist } from '../../services/manifest';
import { resolveActiveScheduleForDevice } from '../../services/scheduler';
import { normalizeTransitionType } from '../../lib/transitions';
import { PWAInstallButton } from '../PWAInstallButton';
import { Button, Card, Input } from '../ui/Primitives';
import { SignageSlideStage } from './SignageSlideStage';

export const KioskPlayer: React.FC<{ onExitKiosk: () => void }> = ({ onExitKiosk }) => {
  const isOnline = useOnlineStatus();
  const wakeLockStatus = useScreenWakeLock(true);
  const [credentials, setCredentials] = useState<KioskCredentials | null>(null);
  const [booting, setBooting] = useState(true);

  // Pairing UI state
  const [deviceCode, setDeviceCode] = useState('');
  const [pairingCode, setPairingCode] = useState('');
  const [manualDeviceCode, setManualDeviceCode] = useState('');
  const [manualPairingCode, setManualPairingCode] = useState('');
  const [pairingError, setPairingError] = useState<string | null>(null);

  // Active manifest & playback state
  const [manifest, setManifest] = useState<DeviceManifestPayload | null>(null);
  const [activePlaylist, setActivePlaylist] = useState<ManifestPlaylist | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});

  // Sync & Socket telemetry (never rendered during normal playback)
  const [socketConnected, setSocketConnected] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [lastSyncText, setLastSyncText] = useState<string>('Never');
  const [storageStats, setStorageStats] = useState<{ usedMb: number; availableMb: number } | null>(null);

  // Hidden 5-tap admin menu & playback state
  const tapTimestampsRef = useRef<number[]>([]);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [isPlaybackStopped, setIsPlaybackStopped] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('bistroscreen_kiosk_stopped') === '1';
    } catch {
      return false;
    }
  });

  const socketRef = useRef<Socket | null>(null);
  const syncInFlightRef = useRef(false);
  const objectUrlsRef = useRef<string[]>([]);
  const activePlaylistRef = useRef<ManifestPlaylist | null>(null);
  const currentIndexRef = useRef(0);
  const lastSyncedManifestVersionRef = useRef<string | null>(null);
  const lastSyncSucceededRef = useRef(false);
  const [mediaReloadNonce, setMediaReloadNonce] = useState(0);

  const setStoppedState = useCallback((stopped: boolean) => {
    setIsPlaybackStopped(stopped);
    try {
      if (stopped) {
        window.localStorage.setItem('bistroscreen_kiosk_stopped', '1');
      } else {
        window.localStorage.removeItem('bistroscreen_kiosk_stopped');
      }
    } catch {
      // Ignore storage quota / privacy mode restrictions
    }
  }, []);

  useEffect(() => {
    activePlaylistRef.current = activePlaylist;
  }, [activePlaylist]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      for (const u of objectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
    };
  }, []);

  // Load saved credentials + cached manifest immediately for instant offline startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [creds, cached, storedCode] = await Promise.all([
          getKioskCredentials(),
          getCachedManifest(),
          getStoredDeviceCode(),
        ]);
        if (!mounted) return;
        setDeviceCode(creds?.deviceCode || storedCode);
        if (creds) setCredentials(creds);
        if (cached) setManifest(cached);
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-register unpaired device & poll claim-token until admin approves
  useEffect(() => {
    if (booting || credentials) return;
    let cancelled = false;
    let currentPairCode = pairingCode;
    let currentDevCode = deviceCode;

    const registerIfNeeded = async () => {
      try {
        const res = await fetch('/api/player/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceCode: currentDevCode || undefined,
            androidVersion: navigator.userAgent.slice(0, 75),
            screenResolution: `${window.screen.width}x${window.screen.height}`,
            orientation: window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait',
            appVersion: 'PWA-1.0.0',
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        if (data.deviceCode) {
          currentDevCode = data.deviceCode;
          setDeviceCode(data.deviceCode);
          await setStoredDeviceCode(data.deviceCode);
        }
        if (data.pairingCode) {
          currentPairCode = data.pairingCode;
          setPairingCode(data.pairingCode);
        }
      } catch {
        // Offline while unpaired; retry on next poll tick
      }
    };

    const pollClaim = async () => {
      if (!currentDevCode || !currentPairCode) {
        await registerIfNeeded();
        return;
      }
      try {
        const res = await fetch('/api/player/claim-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceCode: currentDevCode, pairingCode: currentPairCode }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (res.ok && data.claimed && data.deviceToken) {
          const creds: KioskCredentials = {
            deviceId: data.deviceId,
            deviceCode: data.deviceCode,
            deviceName: data.deviceName,
            deviceToken: data.deviceToken,
          };
          await saveKioskCredentials(creds);
          setCredentials(creds);
          setPairingError(null);
        }
      } catch {
        // Ignore transient offline errors
      }
    };

    registerIfNeeded();
    const interval = window.setInterval(pollClaim, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [booting, credentials, deviceCode, pairingCode]);

  const handleManualPairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPairingError(null);
    try {
      const code = manualDeviceCode.trim().toUpperCase();
      const pair = manualPairingCode.trim().toUpperCase();
      const res = await fetch('/api/player/claim-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceCode: code, pairingCode: pair }),
      });
      const data = await res.json();
      if (!res.ok || !data.claimed || !data.deviceToken) {
        throw new Error(data.error || 'Device not yet approved or pairing code invalid.');
      }
      const creds: KioskCredentials = {
        deviceId: data.deviceId,
        deviceCode: data.deviceCode,
        deviceName: data.deviceName,
        deviceToken: data.deviceToken,
      };
      await setStoredDeviceCode(code);
      await saveKioskCredentials(creds);
      setCredentials(creds);
    } catch (err) {
      setPairingError(err instanceof Error ? err.message : 'Pairing failed');
    }
  };

  // Report sync status via Socket.IO or HTTP fallback
  const reportSyncStatus = useCallback(
    async (
      creds: KioskCredentials,
      payload: {
        publishJobId?: string;
        playlistId?: string;
        targetVersion: number;
        status: 'started' | 'downloading' | 'verifying' | 'completed' | 'failed';
        filesTotal?: number;
        filesDownloaded?: number;
        bytesDownloaded?: number;
        errorMessage?: string;
      }
    ) => {
      if (socketRef.current?.connected) {
        socketRef.current.emit('device:sync_status', payload);
      } else {
        await fetch('/api/player/sync-status', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${creds.deviceToken}`,
          },
          body: JSON.stringify(payload),
        }).catch(() => undefined);
      }
    },
    []
  );

  // Sync manifest atomically without interrupting current playback
  const syncManifest = useCallback(
    async (publishJobId?: string, forceReport = false) => {
      if (!credentials || syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSyncingNow(true);

      let targetPlaylistId: string | undefined;
      let targetVersion = 0;

      try {
        const res = await fetch('/api/player/manifest', {
          headers: { Authorization: `Bearer ${credentials.deviceToken}` },
          cache: 'no-store',
        });

        if (res.status === 401) {
          // Token was revoked by administrator
          await clearKioskCredentials();
          setCredentials(null);
          return;
        }
        if (!res.ok) {
          throw new Error(`Manifest fetch returned ${res.status}`);
        }

        const nextManifest = (await res.json()) as DeviceManifestPayload;
        const targetPl = nextManifest.effective.playlistId
          ? nextManifest.playlistsById[nextManifest.effective.playlistId]
          : null;
        targetPlaylistId = targetPl?.id;
        targetVersion = targetPl?.version ?? 0;

        const manifestChanged =
          nextManifest.manifestVersion !== lastSyncedManifestVersionRef.current;

        const stats = await synchronizeManifestAtomically(
          nextManifest,
          (prog) => {
            reportSyncStatus(credentials, {
              publishJobId,
              playlistId: targetPlaylistId,
              targetVersion,
              status: 'downloading',
              ...prog,
            });
          },
          credentials.deviceToken
        );

        // Always commit manifest so cached items and online streams play immediately
        setManifest(nextManifest);

        if (stats.failedCount > 0) {
          lastSyncSucceededRef.current = false;
          setLastSyncText('Partial (Online)');
          await reportSyncStatus(credentials, {
            publishJobId,
            playlistId: targetPlaylistId,
            targetVersion,
            status: 'failed',
            filesTotal: stats.filesTotal,
            filesDownloaded: stats.filesDownloaded,
            bytesDownloaded: stats.bytesDownloaded,
            errorMessage: stats.errors
              .map((e) => `${e.title}: ${e.error}`)
              .join('; ')
              .slice(0, 480),
          });
        } else {
          const shouldReportCompleted =
            forceReport ||
            Boolean(publishJobId) ||
            manifestChanged ||
            !lastSyncSucceededRef.current ||
            stats.filesDownloaded > 0;

          lastSyncedManifestVersionRef.current = nextManifest.manifestVersion;
          lastSyncSucceededRef.current = true;
          setLastSyncText(new Date().toLocaleTimeString());

          if (shouldReportCompleted) {
            await reportSyncStatus(credentials, {
              publishJobId,
              playlistId: targetPlaylistId,
              targetVersion,
              status: 'completed',
              filesTotal: stats.filesTotal,
              filesDownloaded: stats.filesDownloaded,
              bytesDownloaded: stats.bytesDownloaded,
            });
          }
        }
      } catch (err) {
        lastSyncSucceededRef.current = false;
        await reportSyncStatus(credentials, {
          publishJobId,
          playlistId: targetPlaylistId,
          targetVersion,
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : 'Sync failed',
        });
      } finally {
        syncInFlightRef.current = false;
        setSyncingNow(false);
        estimateStorageUsageMb().then(setStorageStats);
      }
    },
    [credentials, reportSyncStatus]
  );

  // Resolve cached media object URLs whenever manifest changes
  useEffect(() => {
    if (!manifest) return;
    let active = true;
    (async () => {
      const nextMap: Record<string, string> = {};
      for (const pl of Object.values(manifest.playlistsById)) {
        for (const item of pl.items) {
          if (!nextMap[item.mediaId]) {
            const cachedUrl = await getCachedMediaObjectUrl(item.mediaId);
            if (cachedUrl) {
              objectUrlsRef.current.push(cachedUrl);
              nextMap[item.mediaId] = cachedUrl;
            } else {
              nextMap[item.mediaId] = item.downloadUrl;
            }
          }
        }
      }
      if (active) setResolvedUrls(nextMap);
    })();
    return () => {
      active = false;
    };
  }, [manifest]);

  // Evaluate schedule locally (works completely offline in Asia/Male timezone!)
  const evaluateSchedule = useCallback(() => {
    if (!manifest) {
      setActivePlaylist(null);
      return;
    }
    const resolved = resolveActiveScheduleForDevice({
      deviceId: manifest.device.id,
      outletId: manifest.device.outletId,
      assignedPlaylistId: manifest.device.assignedPlaylistId,
      emergencyPlaylistId: manifest.device.emergencyPlaylistId,
      emergencyExpiresAt: manifest.device.emergencyExpiresAt,
      schedules: manifest.schedules,
      fallbackTimezone: manifest.timezone || 'Asia/Male',
    });

    const chosen = resolved.playlistId ? manifest.playlistsById[resolved.playlistId] || null : null;
    setActivePlaylist((prev) => {
      if (prev?.id === chosen?.id && prev?.version === chosen?.version) {
        return prev;
      }
      setCurrentIndex(0);
      return chosen;
    });
  }, [manifest]);

  useEffect(() => {
    evaluateSchedule();
    const timer = window.setInterval(evaluateSchedule, 15000);
    return () => window.clearInterval(timer);
  }, [evaluateSchedule]);

  // Execute remote device commands
  const executeCommand = useCallback(
    async (cmd: { commandId: string; commandType: string; payload?: Record<string, unknown> }) => {
      if (!credentials) return;
      let status: 'acknowledged' | 'failed' = 'acknowledged';
      let resultMessage = 'Executed';
      let shouldReloadAfterAck = false;

      try {
        if (
          cmd.commandType === 'sync' ||
          cmd.commandType === 'change_playlist' ||
          cmd.commandType === 'emergency_promo' ||
          cmd.commandType === 'clear_emergency'
        ) {
          await syncManifest(undefined, true);
        } else if (cmd.commandType === 'restart_playback') {
          setStoppedState(false);
          setCurrentIndex(0);
          setMediaReloadNonce((n) => n + 1);
        } else if (cmd.commandType === 'stop_playback') {
          setStoppedState(true);
          resultMessage = 'Playback stopped';
        } else if (cmd.commandType === 'resume_playback') {
          setStoppedState(false);
          resultMessage = 'Playback resumed';
        } else if (cmd.commandType === 'clear_cache') {
          await clearAllKioskMediaCache();
          lastSyncedManifestVersionRef.current = null;
          lastSyncSucceededRef.current = false;
          await syncManifest(undefined, true);
        } else if (cmd.commandType === 'reboot_app') {
          shouldReloadAfterAck = true;
          resultMessage = 'Reloading kiosk application';
        } else if (cmd.commandType === 'test_command') {
          resultMessage = String(cmd.payload?.message || 'Test command acknowledged');
        }
      } catch (err) {
        status = 'failed';
        resultMessage = err instanceof Error ? err.message : 'Command execution failed';
      }

      if (socketRef.current?.connected) {
        socketRef.current.emit('device:command_ack', {
          commandId: cmd.commandId,
          status,
          resultMessage,
        });
      } else {
        await fetch(`/api/player/commands/${cmd.commandId}/ack`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${credentials.deviceToken}`,
          },
          body: JSON.stringify({ status, resultMessage }),
        }).catch(() => undefined);
      }

      if (shouldReloadAfterAck) {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
          await reg?.update().catch(() => undefined);
        }
        window.location.reload();
      }
    },
    [credentials, setStoppedState, syncManifest]
  );

  // Connect Socket.IO (when supported) + HTTP fallback polling + Heartbeat
  useEffect(() => {
    if (!credentials) return;

    let cancelled = false;
    let socket: Socket | null = null;
    let hbInterval: number | null = null;

    const runHttpPollCycle = async () => {
      const storage = await estimateStorageUsageMb();
      if (storage) setStorageStats(storage);
      const pl = activePlaylistRef.current;
      const idx = currentIndexRef.current;
      const currentItemTitle = pl?.items[idx]?.title;

      const hbPayload = {
        currentMediaItem: currentItemTitle,
        currentPlaylistVersion: pl?.version ?? 0,
        availableStorageMb: storage?.availableMb,
        usedStorageMb: storage?.usedMb,
        screenResolution: `${window.screen.width}x${window.screen.height}`,
        orientation: window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait',
        appVersion: 'PWA-1.0.0',
      };

      if (socket?.connected) {
        socket.emit('device:heartbeat', hbPayload);
      } else if (navigator.onLine) {
        await fetch('/api/player/heartbeat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${credentials.deviceToken}`,
          },
          body: JSON.stringify(hbPayload),
        }).catch(() => undefined);

        let syncedViaCommand = false;
        const cmdRes = await fetch('/api/player/commands', {
          headers: { Authorization: `Bearer ${credentials.deviceToken}` },
        }).catch(() => null);
        if (cmdRes?.ok) {
          const cmdData = await cmdRes.json();
          for (const cmd of cmdData.commands || []) {
            if (
              cmd.commandType === 'sync' ||
              cmd.commandType === 'change_playlist' ||
              cmd.commandType === 'emergency_promo' ||
              cmd.commandType === 'clear_emergency' ||
              cmd.commandType === 'clear_cache'
            ) {
              syncedViaCommand = true;
            }
            await executeCommand({
              commandId: cmd.id,
              commandType: cmd.commandType,
              payload: cmd.payload,
            });
          }
        }
        if (!syncedViaCommand) {
          await syncManifest();
        }
      }
    };

    (async () => {
      let realtimeSupported = true;
      try {
        const healthRes = await fetch('/api/health', { cache: 'no-store' });
        if (healthRes.ok) {
          const health = (await healthRes.json()) as { realtime?: boolean };
          realtimeSupported = health.realtime !== false;
        }
      } catch {
        realtimeSupported = false;
      }

      if (cancelled) return;

      if (realtimeSupported) {
        socket = io({
          path: '/socket.io',
          auth: {
            role: 'device',
            deviceToken: credentials.deviceToken,
          },
          reconnection: true,
          reconnectionDelay: 2000,
        });

        socketRef.current = socket;

        socket.on('connect', () => {
          setSocketConnected(true);
          syncManifest();
        });

        socket.on('disconnect', () => {
          setSocketConnected(false);
        });

        socket.on('playlist:publish', (payload: { publishJobId?: string }) => {
          syncManifest(payload?.publishJobId);
        });

        socket.on(
          'device:command',
          (cmd: { commandId: string; commandType: string; payload?: Record<string, unknown> }) => {
            executeCommand(cmd);
          }
        );

        socket.on('device:token_revoked', async () => {
          await clearKioskCredentials();
          setCredentials(null);
          setManifest(null);
        });
      }

      // Initial sync & heartbeat
      await runHttpPollCycle();

      // Poll every 15s in serverless mode, or 30s when Socket.IO is active
      hbInterval = window.setInterval(runHttpPollCycle, realtimeSupported ? 30000 : 15000);
    })();

    return () => {
      cancelled = true;
      if (hbInterval !== null) window.clearInterval(hbInterval);
      socket?.disconnect();
      socketRef.current = null;
    };
  }, [credentials, executeCommand, syncManifest]);

  // Slide advancement for images
  const playlistItems = useMemo(() => activePlaylist?.items || [], [activePlaylist]);
  const currentItem: ManifestMediaItem | null = playlistItems[currentIndex] || null;
  const nextItem: ManifestMediaItem | null =
    playlistItems.length > 1 ? playlistItems[(currentIndex + 1) % playlistItems.length] : null;

  const advanceSlide = useCallback(() => {
    if (playlistItems.length === 0) return;
    setCurrentIndex((prev) => (prev + 1) % playlistItems.length);
  }, [playlistItems.length]);

  useEffect(() => {
    if (!currentItem || currentItem.mediaType === 'video' || isPlaybackStopped) return;
    const sec = currentItem.durationSec || activePlaylist?.defaultImageDurationSec || 10;
    const timer = window.setTimeout(advanceSlide, sec * 1000);
    return () => window.clearTimeout(timer);
  }, [currentItem, activePlaylist?.defaultImageDurationSec, advanceSlide, isPlaybackStopped]);

  const openPinPrompt = useCallback(() => {
    setPinInput('');
    setPinError(null);
    setPinPromptOpen(true);
  }, []);

  // Intercept Back / Escape attempts while paired so kiosk cannot be exited without PIN
  useEffect(() => {
    if (!credentials) return;
    const onBackAttempt = () => {
      if (!adminMenuOpen) {
        openPinPrompt();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pinPromptOpen && !adminMenuOpen) {
        e.preventDefault();
        openPinPrompt();
      }
    };
    window.addEventListener('bistroscreen:kiosk-back-attempt', onBackAttempt);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('bistroscreen:kiosk-back-attempt', onBackAttempt);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [adminMenuOpen, credentials, openPinPrompt, pinPromptOpen]);

  // Hidden 5-tap gesture in top-right corner
  const handleSecretCornerTap = () => {
    const now = Date.now();
    const recent = tapTimestampsRef.current.filter((t) => now - t < 4000);
    recent.push(now);
    tapTimestampsRef.current = recent;
    if (recent.length >= 5) {
      tapTimestampsRef.current = [];
      openPinPrompt();
    }
  };

  const verifyPinCode = async (rawPin: string) => {
    const cleaned = rawPin.replace(/\D/g, '').trim();
    if (!cleaned) {
      setPinError('Enter administrator PIN');
      return;
    }
    try {
      const enteredHash = await sha256HexFromBuffer(new TextEncoder().encode(cleaned).buffer);
      const expectedHash = manifest?.security?.kioskPinSha256;
      const fallbackHash = await sha256HexFromBuffer(new TextEncoder().encode('2580').buffer);
      if (enteredHash === (expectedHash || fallbackHash)) {
        setPinInput('');
        setPinError(null);
        setPinPromptOpen(false);
        setAdminMenuOpen(true);
      } else {
        setPinError('Incorrect administrator PIN');
      }
    } catch {
      setPinError('Unable to verify PIN');
    }
  };

  const handlePinVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyPinCode(pinInput);
  };

  const appendPinDigit = (digit: string) => {
    setPinError(null);
    setPinInput((prev) => (prev.length >= 8 ? prev : `${prev}${digit}`));
  };

  const requestFullscreen = () => {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => undefined);
    }
  };

  if (booting) {
    return <div className="fixed inset-0 bg-black" />;
  }

  // Pairing Screen (shown only when device is not yet paired)
  if (!credentials) {
    return (
      <div className="min-h-screen bg-[#081E24] text-[#FAF7F2] flex flex-col justify-between p-6">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#17858F] via-[#0F4C5C] to-[#D97706] text-white shadow-sm">
              <Tv className="h-5 w-5" />
            </div>
            <span className="font-display text-base font-semibold tracking-tight text-white">
              BistroScreen Kiosk Player
            </span>
          </div>
          <div className="flex items-center gap-3">
            <PWAInstallButton variant="dark" />
            <Button variant="outline" size="sm" onClick={onExitKiosk}>
              Admin CMS
            </Button>
          </div>
        </header>

        <main className="mx-auto my-auto w-full max-w-xl py-10">
          <Card className="border-[#1C424B] bg-[#0D2B33] p-8 text-[#FAF7F2] shadow-2xl">
            <h1 className="font-display text-xl font-semibold tracking-tight text-white">
              Pair This Display
            </h1>
            <p className="mt-1.5 text-xs text-[#B7D1D6] leading-relaxed">
              Approve this display inside the Admin CMS under <strong>Devices</strong> using the
              pairing code below. Once approved, playback starts automatically and caches media for
              offline use.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#1C424B] bg-[#081E24] p-4">
                <p className="text-xs text-[#9BBCC2]">Device ID</p>
                <p className="mt-1 font-mono text-lg font-semibold text-white">
                  {deviceCode || 'Generating...'}
                </p>
              </div>
              <div className="rounded-xl border border-[#1C424B] bg-[#081E24] p-4">
                <p className="text-xs text-[#9BBCC2]">Pairing Code</p>
                <p className="mt-1 font-mono text-2xl font-bold tracking-widest text-[#FBBF24]">
                  {pairingCode || '••••••'}
                </p>
              </div>
            </div>

            <form
              onSubmit={handleManualPairSubmit}
              className="mt-6 space-y-3 border-t border-[#1C424B] pt-5"
            >
              <p className="text-xs font-medium text-[#D2E3E6]">
                Or connect to a pre-registered device code:
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  placeholder="Device ID (e.g. KSK-1A2B3C)"
                  value={manualDeviceCode}
                  onChange={(e) => setManualDeviceCode(e.target.value)}
                  className="border-[#24525D] bg-[#081E24] text-white placeholder:text-[#7FA7AE]"
                />
                <Input
                  placeholder="Pairing Code"
                  value={manualPairingCode}
                  onChange={(e) => setManualPairingCode(e.target.value)}
                  className="border-[#24525D] bg-[#081E24] text-white placeholder:text-[#7FA7AE]"
                />
              </div>
              {pairingError && <p className="text-xs text-[#FDA4AF]">{pairingError}</p>}
              <Button type="submit" variant="primary" size="sm">
                Connect Pre-Registered Display
              </Button>
            </form>
          </Card>
        </main>

        <footer className="text-center text-xs text-[#7FA7AE]">
          Android PWA Kiosk Mode · Offline Cache Enabled
        </footer>
      </div>
    );
  }

  // Fullscreen Playback Surface (Zero UI chrome, zero touch buttons, zero cursor, hidden 5-tap corner)
  return (
    <div
      onClick={() => {
        if (!pinPromptOpen && !adminMenuOpen && !document.fullscreenElement) {
          requestFullscreen();
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 bg-black select-none overflow-hidden ${
        pinPromptOpen || adminMenuOpen ? '' : 'kiosk-cursor-hidden kiosk-surface-locked'
      }`}
    >
      {/* Hidden 5-tap Admin Access Hotspot (Top-Right Corner) */}
      <div
        role="presentation"
        aria-hidden="true"
        onPointerDown={(e) => {
          if (!e.isPrimary) return;
          e.stopPropagation();
          handleSecretCornerTap();
        }}
        className="fixed right-0 top-0 z-40 h-24 w-24 select-none [-webkit-tap-highlight-color:transparent]"
      />

      {/* Preload next image invisibly so transitions have zero black gap */}
      {nextItem && nextItem.mediaType === 'image' && (
        <img
          src={resolvedUrls[nextItem.mediaId] || nextItem.downloadUrl}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          className="hidden"
        />
      )}

      {isPlaybackStopped ? (
        <div className="pointer-events-none flex h-full w-full flex-col items-center justify-center bg-black p-8 text-center select-none">
          <Tv className="h-10 w-10 text-slate-800" />
          <p className="mt-3 text-xs font-medium tracking-wider uppercase text-slate-700">
            Playback Stopped · Standby
          </p>
        </div>
      ) : currentItem ? (
        <SignageSlideStage
          slide={{
            slideKey: `${currentItem.itemId}-${currentIndex}-${mediaReloadNonce}`,
            mediaType: currentItem.mediaType,
            src: resolvedUrls[currentItem.mediaId] || currentItem.downloadUrl,
            title: currentItem.title,
          }}
          transitionType={normalizeTransitionType(
            currentItem.transitionType || activePlaylist?.transitionType,
            'fade'
          )}
          fit="cover"
          paused={isPlaybackStopped}
          onVideoEnded={advanceSlide}
          onMediaError={() => {
            if (playlistItems.length > 1) {
              advanceSlide();
            } else {
              window.setTimeout(() => setMediaReloadNonce((n) => n + 1), 4000);
            }
          }}
        />
      ) : (
        <div className="pointer-events-none flex h-full w-full flex-col items-center justify-center text-center text-slate-500 p-8">
          <Tv className="h-12 w-12 text-slate-700" />
          <p className="mt-4 text-sm font-medium text-slate-400">
            {credentials.deviceName} ({credentials.deviceCode})
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {syncingNow
              ? 'Synchronizing assigned playlist...'
              : 'Waiting for playlist assignment or scheduled campaign.'}
          </p>
        </div>
      )}

      {/* Hidden PIN Verification Modal with Touch Keypad */}
      {pinPromptOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#081E24]/92 p-4 cursor-default select-none backdrop-blur-xs"
        >
          <Card className="w-full max-w-sm border-[#1C424B] bg-[#0D2B33] p-6 text-[#FAF7F2] shadow-2xl">
            <h2 className="font-display text-base font-semibold text-white">
              Kiosk Administrator PIN
            </h2>
            <p className="mt-1 text-xs text-[#9BBCC2]">
              Enter PIN to access Play/Stop controls, diagnostics, or exit kiosk mode.
            </p>
            <form onSubmit={handlePinVerify} className="mt-4 space-y-3">
              <Input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                placeholder="Enter PIN (default 2580)"
                value={pinInput}
                onChange={(e) => {
                  setPinError(null);
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8));
                }}
                className="border-[#24525D] bg-[#081E24] text-white text-center font-mono text-lg tracking-[0.35em]"
              />

              {/* Touch-friendly 0-9 keypad for fullscreen tablets/phones */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => appendPinDigit(digit)}
                    className="h-11 rounded-lg border border-[#24525D] bg-[#123842] font-mono text-base font-semibold text-white active:scale-95 hover:bg-[#174854] transition-colors cursor-pointer"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setPinError(null);
                    setPinInput('');
                  }}
                  className="h-11 rounded-lg border border-[#24525D] bg-[#081E24] text-xs font-medium text-[#CBE0E4] active:scale-95 hover:bg-[#123842] transition-colors cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => appendPinDigit('0')}
                  className="h-11 rounded-lg border border-[#24525D] bg-[#123842] font-mono text-base font-semibold text-white active:scale-95 hover:bg-[#174854] transition-colors cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  aria-label="Backspace"
                  onClick={() => {
                    setPinError(null);
                    setPinInput((prev) => prev.slice(0, -1));
                  }}
                  className="flex h-11 items-center justify-center rounded-lg border border-[#24525D] bg-[#081E24] text-[#CBE0E4] active:scale-95 hover:bg-[#123842] transition-colors cursor-pointer"
                >
                  <Delete className="h-4 w-4" />
                </button>
              </div>

              {pinError && <p className="text-xs text-[#FDA4AF] text-center">{pinError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPinInput('');
                    setPinError(null);
                    setPinPromptOpen(false);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Unlock
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Hidden Kiosk Admin Diagnostics Menu */}
      {adminMenuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#081E24]/92 p-4 cursor-default backdrop-blur-xs"
        >
          <Card className="w-full max-w-md border-[#1C424B] bg-[#0D2B33] p-6 text-[#FAF7F2] space-y-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#1C424B] pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  {credentials.deviceName}
                </h2>
                <p className="font-mono text-xs text-[#9BBCC2]">{credentials.deviceCode}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                {isOnline ? (
                  <>
                    <Wifi className="h-3.5 w-3.5 text-[#5EEAD4]" />
                    <span className="text-[#5EEAD4]">
                      {socketConnected ? 'Connected (Live)' : 'Online (Polling)'}
                    </span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5 text-[#FBBF24]" />
                    <span className="text-[#FBBF24]">Offline Playback</span>
                  </>
                )}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-[#1C424B] bg-[#081E24] p-3">
                <p className="text-[#9BBCC2]">Current Playlist</p>
                <p className="mt-1 font-medium text-white truncate">
                  {activePlaylist ? `${activePlaylist.name} (v${activePlaylist.version})` : 'None'}
                </p>
              </div>
              <div className="rounded-lg border border-[#1C424B] bg-[#081E24] p-3">
                <p className="text-[#9BBCC2]">Playback Status</p>
                <p className="mt-1 font-mono font-semibold text-[#FBBF24]">
                  {isPlaybackStopped ? 'Stopped' : 'Playing'}
                </p>
              </div>
              <div className="rounded-lg border border-[#1C424B] bg-[#081E24] p-3">
                <p className="text-[#9BBCC2]">Last Sync</p>
                <p className="mt-1 font-mono text-white">{lastSyncText}</p>
              </div>
              <div className="rounded-lg border border-[#1C424B] bg-[#081E24] p-3">
                <p className="text-[#9BBCC2]">Cache Used</p>
                <p className="mt-1 font-mono text-white">
                  {storageStats ? `${storageStats.usedMb} MB` : '—'}
                </p>
              </div>
              <div className="col-span-2 rounded-lg border border-[#1C424B] bg-[#081E24] p-3 flex items-center justify-between">
                <span className="text-[#9BBCC2]">Screen Wake Lock</span>
                <span className="font-mono text-white">
                  {wakeLockStatus === 'wake-lock'
                    ? 'Active (Native Wake Lock)'
                    : wakeLockStatus === 'video-fallback'
                      ? 'Active (Playback Keep-Awake)'
                      : wakeLockStatus === 'pending-gesture'
                        ? 'Tap screen once to activate'
                        : 'Inactive'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={isPlaybackStopped ? 'primary' : 'outline'}
                size="sm"
                disabled={!isPlaybackStopped}
                onClick={() => {
                  setStoppedState(false);
                  setAdminMenuOpen(false);
                }}
              >
                <Play className="h-3.5 w-3.5" />
                Play
              </Button>
              <Button
                type="button"
                variant={!isPlaybackStopped ? 'danger' : 'outline'}
                size="sm"
                disabled={isPlaybackStopped}
                onClick={() => {
                  setStoppedState(true);
                  setAdminMenuOpen(false);
                }}
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={syncingNow || !isOnline}
                onClick={() => syncManifest()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {syncingNow ? 'Syncing...' : 'Manual Sync'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={requestFullscreen}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Fullscreen
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await clearAllKioskMediaCache();
                  await syncManifest();
                }}
              >
                Clear Cache
              </Button>
            </div>

            <div className="flex items-center justify-between border-t border-[#1C424B] pt-4">
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={async () => {
                  await clearAllKioskMediaCache();
                  await clearKioskCredentials();
                  setStoppedState(false);
                  setCredentials(null);
                  setManifest(null);
                  setAdminMenuOpen(false);
                }}
              >
                Unpair Device
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAdminMenuOpen(false)}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onExitKiosk}
                >
                  Exit Kiosk
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
