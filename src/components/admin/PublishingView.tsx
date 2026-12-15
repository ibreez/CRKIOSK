import React, { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Send, Square } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn, formatRelativeTime } from '../../lib/utils';
import type { DeviceInfo, PlaylistRecord, PublishJobRecord } from '../../types/signage';
import { Button, Card, EmptyState, Input, Select, StatusLabel } from '../ui/Primitives';

export const PublishingView: React.FC<{
  preselectedPlaylistId?: string | null;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  socketTick: number;
}> = ({ preselectedPlaylistId, onToast, socketTick }) => {
  const { apiFetch } = useAuth();
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [jobs, setJobs] = useState<PublishJobRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPlaylistId, setSelectedPlaylistId] = useState(preselectedPlaylistId || '');
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState('');
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (preselectedPlaylistId) setSelectedPlaylistId(preselectedPlaylistId);
  }, [preselectedPlaylistId]);

  const loadAll = useCallback(async () => {
    try {
      const [plRes, devRes, jobRes] = await Promise.all([
        apiFetch<{ playlists: PlaylistRecord[] }>('/api/admin/playlists'),
        apiFetch<{ devices: DeviceInfo[] }>('/api/admin/devices'),
        apiFetch<{ jobs: PublishJobRecord[] }>('/api/admin/publish/jobs'),
      ]);
      setPlaylists(plRes.playlists);
      setDevices(devRes.devices.filter((d) => d.pairingStatus === 'approved'));
      setJobs(jobRes.jobs);
      if (!selectedPlaylistId && plRes.playlists[0]) {
        setSelectedPlaylistId(plRes.playlists[0].id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load publishing workspace', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onToast, selectedPlaylistId]);

  useEffect(() => {
    loadAll();
  }, [loadAll, socketTick]);

  const toggleDevice = (id: string) => {
    const next = new Set(selectedDeviceIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedDeviceIds(next);
  };

  const selectAllDevices = () => {
    if (selectedDeviceIds.size === devices.length) {
      setSelectedDeviceIds(new Set());
    } else {
      setSelectedDeviceIds(new Set(devices.map((d) => d.id)));
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlaylistId) {
      onToast('Select a playlist to publish.', 'error');
      return;
    }
    if (selectedDeviceIds.size === 0) {
      onToast('Select at least one approved kiosk display.', 'error');
      return;
    }

    setPublishing(true);
    try {
      const res = await apiFetch<{ playlistVersion: number }>('/api/admin/publish', {
        method: 'POST',
        body: JSON.stringify({
          playlistId: selectedPlaylistId,
          deviceIds: Array.from(selectedDeviceIds),
          assignAsDefault: true,
          notes: notes.trim() || undefined,
        }),
      });
      onToast(
        `Published playlist v${res.playlistVersion} to ${selectedDeviceIds.size} display(s).`,
        'success'
      );
      setNotes('');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Publish failed', 'error');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917]">
          Remote Publishing & Rollout
        </h2>
        <p className="mt-1 text-xs text-[#57534E]">
          Push new playlist versions over Socket.IO. Kiosks download only changed files, verify
          SHA-256 checksums, and switch atomically without black gaps.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Publish Form */}
        <Card className="lg:col-span-5 p-5 self-start">
          <h3 className="text-sm font-semibold text-[#1C1917] border-b border-[#EFE9DE] pb-3">
            Deploy Playlist to Displays
          </h3>
          <form onSubmit={handlePublish} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#44403C] mb-1">
                Select Playlist
              </label>
              <Select
                value={selectedPlaylistId}
                onChange={(e) => setSelectedPlaylistId(e.target.value)}
                required
              >
                <option value="">Choose playlist...</option>
                {playlists.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (v{p.currentVersion} · {p.itemCount} items)
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[#44403C]">
                  Target Approved Devices ({selectedDeviceIds.size}/{devices.length})
                </label>
                {devices.length > 0 && (
                  <button
                    type="button"
                    onClick={selectAllDevices}
                    className="text-xs font-medium text-[#0F4C5C] hover:text-[#0B3B47] cursor-pointer"
                  >
                    {selectedDeviceIds.size === devices.length ? 'Clear all' : 'Select all'}
                  </button>
                )}
              </div>

              {devices.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#D6CFC2] bg-[#F7F3EC] p-4 text-xs text-[#57534E]">
                  No approved kiosk devices available. Pair and approve a display in Devices first.
                </div>
              ) : (
                <ul className="max-h-56 divide-y divide-[#EFE9DE] overflow-y-auto rounded-lg border border-[#E4DDD0]">
                  {devices.map((d) => {
                    const checked = selectedDeviceIds.has(d.id);
                    return (
                      <li
                        key={d.id}
                        onClick={() => toggleDevice(d.id)}
                        className={cn(
                          'flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors cursor-pointer',
                          checked ? 'bg-[#0F4C5C]/8' : 'hover:bg-[#FAF7F2]'
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {checked ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-[#0F4C5C]" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-[#78716C]" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#1C1917]">{d.name}</p>
                            <p className="font-mono text-[11px] text-[#57534E]">
                              {d.deviceCode}
                              {d.outletName ? ` · ${d.outletName}` : ''}
                            </p>
                          </div>
                        </div>
                        <StatusLabel state={d.isOnline ? 'online' : 'offline'} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#44403C] mb-1">
                Campaign Notes (Optional)
              </label>
              <Input
                placeholder="e.g. Weekend Chef Special Launch"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={300}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={publishing || devices.length === 0}
            >
              <Send className="h-4 w-4" />
              {publishing ? 'Dispatching Update...' : 'Publish Now'}
            </Button>
          </form>
        </Card>

        {/* Publish Job History */}
        <Card className="lg:col-span-7 overflow-hidden">
          <div className="border-b border-[#EFE9DE] bg-[#F7F3EC] px-5 py-4 text-sm font-semibold text-[#1C1917]">
            Live Synchronization & Campaign History
          </div>
          {loading && jobs.length === 0 ? (
            <div className="p-6 text-xs text-[#57534E]">Loading publish jobs...</div>
          ) : jobs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Send className="h-5 w-5" />}
                title="No publish campaigns yet"
                description="Select a playlist and target devices on the left to deploy your first live campaign."
              />
            </div>
          ) : (
            <ul className="divide-y divide-[#EFE9DE]">
              {jobs.map((job) => (
                <li key={job.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#1C1917]">
                        {job.playlistName}{' '}
                        <span className="font-mono text-xs text-[#B45309] tabular-nums">
                          v{job.playlistVersion}
                        </span>
                      </p>
                      <p className="text-xs text-[#57534E]">
                        {formatRelativeTime(job.createdAt)}
                        {job.notes ? ` · ${job.notes}` : ''}
                      </p>
                    </div>
                    <StatusLabel
                      state={
                        job.status === 'completed'
                          ? 'synced'
                          : job.status === 'failed'
                            ? 'error'
                            : 'syncing'
                      }
                      label={job.status}
                    />
                  </div>

                  {job.deviceLogs.length > 0 && (
                    <div className="rounded-lg border border-[#EFE9DE] bg-[#F7F3EC] divide-y divide-[#EFE9DE]">
                      {job.deviceLogs.map((dl) => (
                        <div
                          key={dl.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                        >
                          <div>
                            <span className="font-medium text-[#1C1917]">{dl.deviceName}</span>{' '}
                            <span className="font-mono text-[11px] text-[#57534E]">
                              {dl.deviceCode}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            {dl.filesTotal > 0 && (
                              <span className="font-mono text-[11px] text-[#57534E] tabular-nums">
                                {dl.filesDownloaded}/{dl.filesTotal} files
                              </span>
                            )}
                            <StatusLabel
                              state={
                                dl.status === 'completed'
                                  ? 'synced'
                                  : dl.status === 'failed'
                                    ? 'error'
                                    : 'syncing'
                              }
                              label={dl.status}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
};
