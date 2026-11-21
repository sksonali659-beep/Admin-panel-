import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronRight,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  EyeOff,
  Eye,
  Trash2,
  Star,
  Award,
  Save,
} from 'lucide-react';
import { AudienceType, CharacterDoc } from '../types';
import {
  deleteStoryRecord,
  fetchStoriesPage,
  StoryTabFilter,
  updateStoryAction,
} from '../services/dataService';
import { formatIST } from '../utils/adminLogic';
import { ConfirmModal } from './ConfirmModal';

export const StoriesTab: React.FC = () => {
  const [activeFilter, setActiveFilter] = useState<StoryTabFilter>('pending');
  const [stories, setStories] = useState<CharacterDoc[]>([]);
  const [cursor, setCursor] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedStory, setSelectedStory] = useState<CharacterDoc | null>(null);

  const [editTitle, setEditTitle] = useState('');
  const [editAudience, setEditAudience] = useState<AudienceType>('both');
  const [feedback, setFeedback] = useState('');

  const [modalState, setModalState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    inputLabel?: string;
    inputPlaceholder?: string;
    requireInput?: boolean;
    requireKeyword?: string;
    onConfirm: (val: string) => Promise<void>;
  } | null>(null);

  const loadStories = useCallback(
    async (reset = true) => {
      setLoading(true);
      try {
        const res = await fetchStoriesPage(activeFilter, reset ? null : cursor);
        if (reset) {
          setStories(res.items);
        } else {
          setStories((prev) => [...prev, ...res.items]);
        }
        setCursor(res.lastCursor);
        setHasMore(res.hasMore);
      } catch {
        setFeedback('Could not load stories.');
      } finally {
        setLoading(false);
      }
    },
    [activeFilter, cursor]
  );

  useEffect(() => {
    setSelectedStory(null);
    loadStories(true);
  }, [activeFilter]);

  const openStory = (story: CharacterDoc) => {
    setSelectedStory(story);
    setEditTitle(story.title);
    setEditAudience(story.audience || 'both');
    setFeedback('');
  };

  const applyStoryUpdate = async (
    story: CharacterDoc,
    updates: Partial<CharacterDoc>,
    logAction: string,
    logDetails: string
  ) => {
    await updateStoryAction(story.id, updates, logAction, logDetails);
    const next = { ...story, ...updates };
    setSelectedStory(next);
    setStories((prev) => prev.map((s) => (s.id === story.id ? next : s)));
    setFeedback(logDetails);
  };

  if (selectedStory) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-[#1F2126] border border-zinc-800/80 rounded-2xl p-3">
          <button
            type="button"
            onClick={() => {
              setSelectedStory(null);
              loadStories(true);
            }}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] hover:bg-zinc-900 text-zinc-200 text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Stories</span>
          </button>
          <span className="text-xs font-mono text-zinc-400">{selectedStory.id}</span>
        </div>

        {feedback && (
          <div className="rounded-xl bg-[#1F2126] border border-zinc-700 px-4 py-3 text-xs text-zinc-200">
            {feedback}
          </div>
        )}

        {/* Story Metadata & Edit Title/Audience */}
        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-zinc-100">{selectedStory.title}</h2>
              <p className="text-xs text-zinc-400">
                Character: {selectedStory.displayName || '—'} · Genre: {selectedStory.genre || '—'}{' '}
                · Language: {selectedStory.language || '—'}
              </p>
            </div>
            <span className="text-xs font-semibold uppercase text-zinc-300">
              {selectedStory.hidden ? 'HIDDEN' : selectedStory.status}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Creator UID</div>
              <div className="mt-1 font-mono text-zinc-200 truncate">
                {selectedStory.creatorUid || '—'}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Owner ID</div>
              <div className="mt-1 font-mono text-zinc-200 truncate">
                {selectedStory.ownerId || '—'}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3 col-span-2 sm:col-span-1">
              <div className="text-zinc-400">Created At (IST)</div>
              <div className="mt-1 font-mono text-zinc-200">
                {formatIST(selectedStory.createdAt)}
              </div>
            </div>
          </div>

          {selectedStory.rejectReason && (
            <div className="rounded-xl bg-[#0B0B0B] border border-[#E5173F]/40 p-3 text-xs text-zinc-200">
              <span className="font-semibold text-[#E5173F]">Reject reason: </span>
              {selectedStory.rejectReason}
            </div>
          )}

          {/* Edit Title and Audience */}
          <div className="pt-2 border-t border-zinc-800 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-300">Edit Title & Audience</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Story Title</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  aria-label="Story Title"
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#E5173F]"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Audience</label>
                <select
                  value={editAudience}
                  onChange={(e) => setEditAudience(e.target.value as AudienceType)}
                  aria-label="Audience"
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#E5173F]"
                >
                  <option value="both">Both (male & female)</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                if (!editTitle.trim()) return;
                await applyStoryUpdate(
                  selectedStory,
                  { title: editTitle.trim(), audience: editAudience },
                  'edit_story',
                  `Updated title to "${editTitle.trim()}" and audience to "${editAudience}"`
                );
              }}
              className="w-full min-h-[48px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Save title and audience</span>
            </button>
          </div>
        </div>

        {/* Moderation & Curation Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={async () => {
              await applyStoryUpdate(
                selectedStory,
                { status: 'approved', rejectReason: '' },
                'approve_story',
                `Approved story "${selectedStory.title}"`
              );
            }}
            className="min-h-[52px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Approve</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: 'Reject Story',
                description: `Provide a reason for rejecting "${selectedStory.title}".`,
                confirmLabel: 'Reject Story',
                destructive: true,
                inputLabel: 'Reject reason',
                inputPlaceholder: 'Low quality or policy violation',
                requireInput: true,
                onConfirm: async (reason) => {
                  await applyStoryUpdate(
                    selectedStory,
                    { status: 'rejected', rejectReason: reason },
                    'reject_story',
                    `Rejected story "${selectedStory.title}": ${reason}`
                  );
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#E5173F] hover:bg-[#c81235] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <XCircle className="w-4 h-4" />
            <span>Reject</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const nextHidden = !selectedStory.hidden;
              await applyStoryUpdate(
                selectedStory,
                { hidden: nextHidden },
                nextHidden ? 'hide_story' : 'unhide_story',
                `${nextHidden ? 'Hidden' : 'Unhidden'} story "${selectedStory.title}"`
              );
            }}
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            {selectedStory.hidden ? (
              <>
                <Eye className="w-4 h-4 text-emerald-400" />
                <span>Unhide</span>
              </>
            ) : (
              <>
                <EyeOff className="w-4 h-4 text-zinc-300" />
                <span>Hide</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={async () => {
              const nextFeatured = !selectedStory.featured;
              await applyStoryUpdate(
                selectedStory,
                { featured: nextFeatured },
                nextFeatured ? 'mark_featured' : 'unmark_featured',
                `${nextFeatured ? 'Marked' : 'Unmarked'} Featured on "${selectedStory.title}"`
              );
            }}
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Star
              className={`w-4 h-4 ${
                selectedStory.featured ? 'text-amber-400 fill-amber-400' : 'text-zinc-400'
              }`}
            />
            <span>{selectedStory.featured ? 'Unmark Featured' : 'Mark Featured'}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const nextTop50 = !selectedStory.top50;
              await applyStoryUpdate(
                selectedStory,
                { top50: nextTop50 },
                nextTop50 ? 'mark_top50' : 'unmark_top50',
                `${nextTop50 ? 'Marked' : 'Unmarked'} Top 50 on "${selectedStory.title}"`
              );
            }}
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Award
              className={`w-4 h-4 ${selectedStory.top50 ? 'text-emerald-400' : 'text-zinc-400'}`}
            />
            <span>{selectedStory.top50 ? 'Unmark Top 50' : 'Mark Top 50'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: 'Delete Story',
                description: `Permanently delete story "${selectedStory.title}" (${selectedStory.id})?`,
                confirmLabel: 'Delete Story',
                destructive: true,
                requireKeyword: 'DELETE',
                onConfirm: async () => {
                  const oldSummary = `"${selectedStory.title}" (status=${selectedStory.status}, audience=${selectedStory.audience})`;
                  await deleteStoryRecord(selectedStory.id, oldSummary);
                  setStories((prev) => prev.filter((s) => s.id !== selectedStory.id));
                  setSelectedStory(null);
                  setFeedback(`Deleted story "${selectedStory.title}"`);
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-[#E5173F]/50 hover:bg-[#E5173F]/20 text-[#E5173F] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>
        </div>

        <ConfirmModal
          open={Boolean(modalState)}
          title={modalState?.title || ''}
          description={modalState?.description || ''}
          confirmLabel={modalState?.confirmLabel}
          destructive={modalState?.destructive}
          inputLabel={modalState?.inputLabel}
          inputPlaceholder={modalState?.inputPlaceholder}
          requireInput={modalState?.requireInput}
          requireKeyword={modalState?.requireKeyword}
          onCancel={() => setModalState(null)}
          onConfirm={async (val) => {
            const m = modalState;
            setModalState(null);
            if (m) await m.onConfirm(val);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 4 Filter Tabs: Pending, Approved, Rejected, Hidden */}
      <div className="grid grid-cols-4 gap-1.5 p-1.5 bg-[#1F2126] rounded-2xl border border-zinc-800/80">
        {(['pending', 'approved', 'rejected', 'hidden'] as StoryTabFilter[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveFilter(tab)}
            className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold capitalize transition-colors ${
              activeFilter === tab
                ? 'bg-[#E5173F] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#1F2126] border border-zinc-700 px-4 py-3 text-xs text-zinc-200">
          {feedback}
        </div>
      )}

      {loading && stories.length === 0 ? (
        <div className="rounded-2xl bg-[#1F2126] p-8 text-center text-sm text-zinc-400">
          Loading stories...
        </div>
      ) : stories.length === 0 ? (
        <div className="rounded-2xl bg-[#1F2126] p-8 text-center text-sm text-zinc-400">
          No {activeFilter} stories found.
        </div>
      ) : (
        <div className="space-y-2.5">
          {stories.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => openStory(st)}
              className="w-full min-h-[68px] rounded-2xl bg-[#1F2126] border border-zinc-800/80 hover:border-zinc-700 p-4 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-100 truncate">{st.title}</span>
                  {st.featured && (
                    <span className="text-xs font-semibold text-amber-400">· Featured</span>
                  )}
                  {st.top50 && (
                    <span className="text-xs font-semibold text-emerald-400">· Top 50</span>
                  )}
                </div>
                <div className="mt-1 text-xs text-zinc-400 truncate">
                  <span>{st.displayName}</span>
                  <span className="mx-1.5">·</span>
                  <span>{st.genre}</span>
                  <span className="mx-1.5">·</span>
                  <span>{st.language}</span>
                  <span className="mx-1.5">·</span>
                  <span>Audience: {st.audience}</span>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-zinc-500 shrink-0" />
            </button>
          ))}

          {hasMore && (
            <button
              type="button"
              disabled={loading}
              onClick={() => loadStories(false)}
              className="w-full min-h-[48px] rounded-2xl bg-[#1F2126] border border-zinc-800 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors"
            >
              {loading ? 'Loading...' : 'Load more'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
