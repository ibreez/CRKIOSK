import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Film,
  GripVertical,
  Image as ImageIcon,
  ListVideo,
  Play,
  Plus,
  Save,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  SLIDE_TRANSITIONS,
  getTransitionMeta,
  normalizeTransitionType,
  type SlideTransitionType,
} from '../../lib/transitions';
import { cn, formatDuration } from '../../lib/utils';
import type { MediaAsset, PlaylistRecord } from '../../types/signage';
import { SignageSlideStage } from '../player/SignageSlideStage';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
} from '../ui/Primitives';

interface DraftItem {
  localKey: string;
  media: MediaAsset;
  durationSec: number | null;
  playToCompletion: boolean;
  transitionType: SlideTransitionType | null;
}

export const PlaylistsView: React.FC<{
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onQuickPublish: (playlistId: string) => void;
}> = ({ onToast, onQuickPublish }) => {
  const { apiFetch, outlets } = useAuth();
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Editor state for selected playlist
  const [editName, setEditName] = useState('');
  const [editOutletId, setEditOutletId] = useState<string>('');
  const [editDefaultDuration, setEditDefaultDuration] = useState(10);
  const [editTransition, setEditTransition] = useState<SlideTransitionType>('fade');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Drag state
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newOutletId, setNewOutletId] = useState('');
  const [newDuration, setNewDuration] = useState(10);
  const [newTransition, setNewTransition] = useState<SlideTransitionType>('fade');

  const [deleteTarget, setDeleteTarget] = useState<PlaylistRecord | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [plRes, mediaRes] = await Promise.all([
        apiFetch<{ playlists: PlaylistRecord[] }>('/api/admin/playlists'),
        apiFetch<{ items: MediaAsset[] }>('/api/admin/media'),
      ]);
      setPlaylists(plRes.playlists);
      setMediaAssets(mediaRes.items);
      if (!selectedPlaylistId && plRes.playlists.length > 0) {
        setSelectedPlaylistId(plRes.playlists[0].id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load playlists', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onToast, selectedPlaylistId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || null;

  useEffect(() => {
    if (!selectedPlaylist) return;
    setEditName(selectedPlaylist.name);
    setEditOutletId(selectedPlaylist.outletId || '');
    setEditDefaultDuration(selectedPlaylist.defaultImageDurationSec || 10);
    setEditTransition(normalizeTransitionType(selectedPlaylist.transitionType, 'fade'));
    setDraftItems(
      selectedPlaylist.items.map((it, idx) => ({
        localKey: `${it.id}-${idx}`,
        media: it.media,
        durationSec: it.durationSec,
        playToCompletion: it.playToCompletion,
        transitionType: it.transitionType,
      }))
    );
    setDirty(false);
  }, [selectedPlaylist]);

  // Live preview timer for images
  useEffect(() => {
    if (!previewOpen || !previewPlaying || draftItems.length === 0) return;
    const current = draftItems[previewIndex];
    if (!current) return;
    if (current.media.mediaType === 'video') return; // video advances via onEnded

    const sec = current.durationSec || editDefaultDuration || 10;
    const timer = window.setTimeout(() => {
      setPreviewIndex((prev) => (prev + 1) % draftItems.length);
    }, sec * 1000);
    return () => window.clearTimeout(timer);
  }, [previewOpen, previewPlaying, previewIndex, draftItems, editDefaultDuration]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ playlist: PlaylistRecord }>('/api/admin/playlists', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          outletId: newOutletId || null,
          defaultImageDurationSec: Number(newDuration),
          transitionType: newTransition,
        }),
      });
      setCreateOpen(false);
      setNewName('');
      onToast(`Created playlist "${res.playlist.name}".`, 'success');
      setSelectedPlaylistId(res.playlist.id);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create playlist', 'error');
    }
  };

  const handleSavePlaylist = async () => {
    if (!selectedPlaylist) return;
    setSaving(true);
    try {
      await apiFetch(`/api/admin/playlists/${selectedPlaylist.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          outletId: editOutletId || null,
          defaultImageDurationSec: Number(editDefaultDuration),
          transitionType: editTransition,
        }),
      });

      await apiFetch(`/api/admin/playlists/${selectedPlaylist.id}/items`, {
        method: 'PUT',
        body: JSON.stringify({
          items: draftItems.map((it) => ({
            mediaId: it.media.id,
            durationSec: it.media.mediaType === 'image' ? it.durationSec : null,
            playToCompletion: it.media.mediaType === 'video' ? true : false,
            transitionType: it.transitionType,
          })),
        }),
      });

      onToast('Playlist saved and version incremented.', 'success');
      setDirty(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save playlist', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (pl: PlaylistRecord) => {
    try {
      const res = await apiFetch<{ playlist: PlaylistRecord }>(
        `/api/admin/playlists/${pl.id}/duplicate`,
        { method: 'POST' }
      );
      onToast(`Duplicated "${pl.name}".`, 'success');
      setSelectedPlaylistId(res.playlist.id);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to duplicate playlist', 'error');
    }
  };

  const handleDeletePlaylist = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/admin/playlists/${deleteTarget.id}`, { method: 'DELETE' });
      onToast(`Deleted "${deleteTarget.name}".`, 'success');
      if (selectedPlaylistId === deleteTarget.id) setSelectedPlaylistId(null);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const addMediaToDraft = (asset: MediaAsset) => {
    setDraftItems((prev) => [
      ...prev,
      {
        localKey: `${asset.id}-${Date.now()}-${Math.random()}`,
        media: asset,
        durationSec: asset.mediaType === 'image' ? editDefaultDuration : null,
        playToCompletion: asset.mediaType === 'video',
        transitionType: null,
      },
    ]);
    setDirty(true);
  };

  const moveDraftItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= draftItems.length || fromIndex === toIndex) return;
    const copy = [...draftItems];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    setDraftItems(copy);
    setDirty(true);
  };

  const removeDraftItem = (index: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== index));
    setDirty(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917]">
            Playlists & Playback Order
          </h2>
          <p className="mt-1 text-xs text-[#57534E]">
            Configure continuous loops of menu photography and promotional videos with custom display
            durations and transitions.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New Playlist
        </Button>
      </div>

      {loading && playlists.length === 0 ? (
        <div className="h-72 animate-pulse rounded-xl border border-[#E4DDD0] bg-[#FFFEFC]" />
      ) : playlists.length === 0 ? (
        <EmptyState
          icon={<ListVideo className="h-6 w-6" />}
          title="No playlists created"
          description="Create your first playlist (for example, Breakfast Menu or Dinner Specials) and add uploaded media."
          action={
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              Create First Playlist
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Playlist List */}
          <Card className="lg:col-span-3 overflow-hidden self-start">
            <div className="border-b border-[#EFE9DE] bg-[#F7F3EC] px-4 py-3 text-xs font-semibold text-[#1C1917]">
              All Playlists ({playlists.length})
            </div>
            <ul className="divide-y divide-[#EFE9DE]">
              {playlists.map((pl) => {
                const active = pl.id === selectedPlaylistId;
                return (
                  <li
                    key={pl.id}
                    className={cn(
                      'flex items-center justify-between gap-2 px-4 py-3 cursor-pointer transition-colors',
                      active ? 'bg-[#0F4C5C]/8' : 'hover:bg-[#FAF7F2]'
                    )}
                    onClick={() => setSelectedPlaylistId(pl.id)}
                  >
                    <div className="min-w-0">
                      <p
                        className={cn(
                          'truncate text-sm font-medium',
                          active ? 'text-[#0F4C5C]' : 'text-[#1C1917]'
                        )}
                      >
                        {pl.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#57534E] tabular-nums">
                        v{pl.currentVersion} · {pl.itemCount} items ·{' '}
                        {formatDuration(pl.totalDurationSec)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicate(pl);
                        }}
                        title="Duplicate playlist"
                        className="rounded-lg p-1 text-[#78716C] hover:bg-[#EFE9DF] hover:text-[#1C1917] transition-colors cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(pl);
                        }}
                        title="Delete playlist"
                        className="rounded-lg p-1 text-[#78716C] hover:bg-[#FFF1F2] hover:text-[#BE123C] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          {/* Center Column: Playlist Editor & Timeline */}
          {selectedPlaylist && (
            <Card className="lg:col-span-5 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE9DE] pb-4">
                <div>
                  <span className="font-mono text-xs text-[#B45309] tabular-nums">
                    Version {selectedPlaylist.currentVersion}
                  </span>
                  <h3 className="text-base font-semibold text-[#1C1917]">{editName}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={draftItems.length === 0}
                    onClick={() => {
                      setPreviewIndex(0);
                      setPreviewPlaying(true);
                      setPreviewOpen(true);
                    }}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Preview
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onQuickPublish(selectedPlaylist.id)}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Publish
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!dirty || saving}
                    onClick={handleSavePlaylist}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              </div>

              {/* Playlist Settings */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Playlist Name
                  </label>
                  <Input
                    value={editName}
                    onChange={(e) => {
                      setEditName(e.target.value);
                      setDirty(true);
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">Outlet</label>
                  <Select
                    value={editOutletId}
                    onChange={(e) => {
                      setEditOutletId(e.target.value);
                      setDirty(true);
                    }}
                  >
                    <option value="">All Outlets (Global)</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Default Image Duration (sec)
                  </label>
                  <Input
                    type="number"
                    min={2}
                    max={300}
                    value={editDefaultDuration}
                    onChange={(e) => {
                      setEditDefaultDuration(Number(e.target.value));
                      setDirty(true);
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Slide Transition
                  </label>
                  <Select
                    value={editTransition}
                    onChange={(e) => {
                      setEditTransition(normalizeTransitionType(e.target.value, 'fade'));
                      setDirty(true);
                    }}
                  >
                    {SLIDE_TRANSITIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                  <p className="mt-1 text-[11px] text-[#57534E]">
                    {getTransitionMeta(editTransition).description}
                  </p>
                </div>
              </div>

              {/* Drag-and-Drop Timeline */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs text-[#57534E]">
                  <span className="font-medium text-[#44403C]">
                    Playback Sequence ({draftItems.length} items)
                  </span>
                  <span>Drag to reorder</span>
                </div>

                {draftItems.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#D6CFC2] bg-[#F7F3EC] px-4 py-8 text-center text-xs text-[#57534E]">
                    Add photos or videos from the Media Picker on the right.
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {draftItems.map((item, idx) => (
                      <li
                        key={item.localKey}
                        draggable
                        onDragStart={() => setDragIndex(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIndex !== null) moveDraftItem(dragIndex, idx);
                          setDragIndex(null);
                        }}
                        className="flex items-center gap-3 rounded-lg border border-[#E4DDD0] bg-[#F7F3EC] p-2.5 transition-colors hover:border-[#C9BFAF] hover:bg-white"
                      >
                        <GripVertical className="h-4 w-4 shrink-0 text-[#78716C] cursor-grab" />
                        <span className="w-5 font-mono text-xs text-[#78716C] tabular-nums">
                          {idx + 1}.
                        </span>
                        <div className="h-10 w-14 shrink-0 overflow-hidden rounded-md bg-[#0A2C34] flex items-center justify-center">
                          {item.media.thumbnailUrl || item.media.mediaType === 'image' ? (
                            <img
                              src={item.media.thumbnailUrl || item.media.previewUrl}
                              alt={item.media.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Film className="h-4 w-4 text-[#9BBCC2]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-[#1C1917]">
                            {item.media.title}
                          </p>
                          <p className="text-[11px] text-[#57534E]">
                            {item.media.mediaType === 'video'
                              ? `Video · Plays to completion (${formatDuration(item.media.durationSec)})`
                              : 'Image slide'}
                          </p>
                        </div>

                        <select
                          value={item.transitionType || ''}
                          onChange={(e) => {
                            const val = e.target.value
                              ? normalizeTransitionType(e.target.value, 'fade')
                              : null;
                            setDraftItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, transitionType: val } : row
                              )
                            );
                            setDirty(true);
                          }}
                          aria-label="Slide transition override"
                          title="Slide transition (optional override)"
                          className="max-w-[132px] truncate rounded-lg border border-[#DDD5C7] bg-white px-2 py-1 text-[11px] text-[#1C1917] focus:border-[#0F4C5C] focus:outline-none cursor-pointer"
                        >
                          <option value="">Default ({getTransitionMeta(editTransition).label})</option>
                          {SLIDE_TRANSITIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        {item.media.mediaType === 'image' && (
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="number"
                              min={2}
                              max={300}
                              value={item.durationSec ?? editDefaultDuration}
                              onChange={(e) => {
                                const val = Math.max(2, Number(e.target.value) || 10);
                                setDraftItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, durationSec: val } : row
                                  )
                                );
                                setDirty(true);
                              }}
                              aria-label="Slide duration seconds"
                              className="w-14 rounded-lg border border-[#DDD5C7] bg-white px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-[#0F4C5C] focus:outline-none"
                            />
                            <span className="text-[11px] text-[#78716C]">s</span>
                          </div>
                        )}

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveDraftItem(idx, idx - 1)}
                            disabled={idx === 0}
                            className="rounded-lg p-1 text-[#57534E] hover:bg-[#EFE9DF] disabled:opacity-30 cursor-pointer"
                            aria-label="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveDraftItem(idx, idx + 1)}
                            disabled={idx === draftItems.length - 1}
                            className="rounded-lg p-1 text-[#57534E] hover:bg-[#EFE9DF] disabled:opacity-30 cursor-pointer"
                            aria-label="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeDraftItem(idx)}
                            className="rounded-lg p-1 text-[#78716C] hover:bg-[#FFF1F2] hover:text-[#BE123C] cursor-pointer"
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          )}

          {/* Right Column: Media Asset Picker */}
          <Card className="lg:col-span-4 overflow-hidden self-start">
            <div className="border-b border-[#EFE9DE] bg-[#F7F3EC] px-4 py-3 text-xs font-semibold text-[#1C1917]">
              Add from Media Library ({mediaAssets.length})
            </div>
            {mediaAssets.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#57534E]">
                Upload images or videos in the Media Library first.
              </div>
            ) : (
              <ul className="max-h-[540px] divide-y divide-[#EFE9DE] overflow-y-auto">
                {mediaAssets.map((asset) => (
                  <li
                    key={asset.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-[#FAF7F2]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-14 shrink-0 overflow-hidden rounded-md bg-[#0A2C34] flex items-center justify-center">
                        {asset.thumbnailUrl || asset.mediaType === 'image' ? (
                          <img
                            src={asset.thumbnailUrl || asset.previewUrl}
                            alt={asset.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="h-4 w-4 text-[#9BBCC2]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[#1C1917]">{asset.title}</p>
                        <p className="text-[11px] text-[#57534E]">
                          {asset.mediaType.toUpperCase()} · {asset.category}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!selectedPlaylist}
                      onClick={() => addMediaToDraft(asset)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Create Playlist Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Playlist"
      >
        <form onSubmit={handleCreatePlaylist} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#44403C] mb-1">Playlist Name</label>
            <Input
              placeholder="e.g. Lunch Buffet Promotions"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#44403C] mb-1">Outlet</label>
            <Select value={newOutletId} onChange={(e) => setNewOutletId(e.target.value)}>
              <option value="">All Outlets</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#44403C] mb-1">
                Default Image Duration (s)
              </label>
              <Input
                type="number"
                min={2}
                max={300}
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#44403C] mb-1">Transition</label>
              <Select
                value={newTransition}
                onChange={(e) => setNewTransition(normalizeTransitionType(e.target.value, 'fade'))}
              >
                {SLIDE_TRANSITIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create Playlist
            </Button>
          </div>
        </form>
      </Modal>

      {/* Playlist Preview Player Modal */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={`Preview: ${editName}`}
        subtitle={`Slide ${previewIndex + 1} of ${draftItems.length} · ${
          getTransitionMeta(draftItems[previewIndex]?.transitionType || editTransition).label
        }`}
        maxWidth="max-w-4xl"
      >
        {draftItems[previewIndex] && (
          <div className="space-y-4">
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
              <SignageSlideStage
                slide={{
                  slideKey: `${draftItems[previewIndex].localKey}-${previewIndex}`,
                  mediaType: draftItems[previewIndex].media.mediaType,
                  src: draftItems[previewIndex].media.previewUrl,
                  title: draftItems[previewIndex].media.title,
                }}
                transitionType={normalizeTransitionType(
                  draftItems[previewIndex].transitionType || editTransition,
                  'fade'
                )}
                fit="contain"
                videoControls
                paused={!previewPlaying}
                onVideoEnded={() => {
                  if (previewPlaying) {
                    setPreviewIndex((prev) => (prev + 1) % draftItems.length);
                  }
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#57534E]">
              <span className="truncate">
                {draftItems[previewIndex].media.title} ·{' '}
                {getTransitionMeta(draftItems[previewIndex].transitionType || editTransition).label} ·{' '}
                <strong className={previewPlaying ? 'text-[#0F766E]' : 'text-[#57534E]'}>
                  {previewPlaying ? 'Playing' : 'Stopped'}
                </strong>
              </span>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant={previewPlaying ? 'outline' : 'primary'}
                  disabled={previewPlaying}
                  onClick={() => setPreviewPlaying(true)}
                >
                  <Play className="h-3.5 w-3.5" />
                  Play
                </Button>
                <Button
                  size="sm"
                  variant={previewPlaying ? 'danger' : 'outline'}
                  disabled={!previewPlaying}
                  onClick={() => setPreviewPlaying(false)}
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPreviewIndex((prev) => (prev - 1 + draftItems.length) % draftItems.length)
                  }
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPreviewIndex((prev) => (prev + 1) % draftItems.length)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Playlist"
        description={`Delete playlist "${deleteTarget?.name}"? Schedules referencing this playlist will become inactive.`}
        confirmLabel="Delete Playlist"
        onConfirm={handleDeletePlaylist}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
