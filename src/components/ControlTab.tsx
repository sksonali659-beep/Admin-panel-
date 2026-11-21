import React, { useState, useEffect } from 'react';
import {
  Save,
  AlertOctagon,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
} from 'lucide-react';
import { AppConfig, FeatureFlags } from '../types';
import { saveAppConfig } from '../services/dataService';
import {
  applyPanicMode,
  FEATURE_KEYS,
  FEATURE_LABELS,
  formatIST,
} from '../utils/adminLogic';
import { ConfirmModal } from './ConfirmModal';

interface ControlTabProps {
  config: AppConfig;
  existsInDb: boolean;
}

export const ControlTab: React.FC<ControlTabProps> = ({ config, existsInDb }) => {
  const [draft, setDraft] = useState<AppConfig>(config);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [newModelInput, setNewModelInput] = useState('');
  const [spinPrizesInput, setSpinPrizesInput] = useState(config.rewards.spinPrizes.join(', '));
  const [panicModalOpen, setPanicModalOpen] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setDraft(config);
      setSpinPrizesInput(config.rewards.spinPrizes.join(', '));
    }
  }, [config, dirty]);

  const updateDraft = (updater: (prev: AppConfig) => AppConfig) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
    setFeedback('');
  };

  const handleToggleFeature = (key: keyof FeatureFlags) => {
    updateDraft((prev) => ({
      ...prev,
      features: {
        ...prev.features,
        [key]: !prev.features[key],
      },
    }));
  };

  const moveFallbackModel = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= draft.limits.fallbackModels.length) return;
    updateDraft((prev) => {
      const arr = [...prev.limits.fallbackModels];
      const temp = arr[index];
      arr[index] = arr[nextIdx];
      arr[nextIdx] = temp;
      return {
        ...prev,
        limits: {
          ...prev.limits,
          fallbackModels: arr,
        },
      };
    });
  };

  const addFallbackModel = () => {
    const clean = newModelInput.trim();
    if (!clean) return;
    updateDraft((prev) => ({
      ...prev,
      limits: {
        ...prev.limits,
        fallbackModels: [...prev.limits.fallbackModels, clean],
      },
    }));
    setNewModelInput('');
  };

  const removeFallbackModel = (index: number) => {
    updateDraft((prev) => ({
      ...prev,
      limits: {
        ...prev.limits,
        fallbackModels: prev.limits.fallbackModels.filter((_, i) => i !== index),
      },
    }));
  };

  const handleSpinPrizesChange = (raw: string) => {
    setSpinPrizesInput(raw);
    const parsed = raw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0);
    updateDraft((prev) => ({
      ...prev,
      rewards: {
        ...prev.rewards,
        spinPrizes: parsed,
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback('');
    try {
      await saveAppConfig(draft, 'Saved Control settings to config/app');
      setDirty(false);
      setFeedback('Saved config/app.');
    } catch {
      setFeedback('Could not save config/app.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Unsaved changes & Panic Bar */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-100">App Control (config/app)</h2>
            <p className="text-xs text-zinc-400">
              {existsInDb
                ? `Last saved: ${formatIST(config.updatedAt)}`
                : 'Showing defaults — press Save to create config/app'}
            </p>
          </div>
          {dirty && (
            <span
              data-testid="unsaved-changes-badge"
              className="text-xs font-semibold text-amber-400"
            >
              Unsaved changes
            </span>
          )}
        </div>

        {/* Panic Button */}
        <button
          type="button"
          onClick={() => setPanicModalOpen(true)}
          className="w-full min-h-[52px] px-4 rounded-xl bg-[#E5173F]/20 border border-[#E5173F] hover:bg-[#E5173F]/30 text-[#E5173F] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <AlertOctagon className="w-5 h-5" />
          <span>Panic: Turn off everything expensive</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#1F2126] border border-zinc-700 px-4 py-3 text-xs text-zinc-200">
          {feedback}
        </div>
      )}

      {/* Maintenance, Banner, Popup */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Maintenance */}
        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-100">Maintenance mode</span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.maintenance.enabled}
              aria-label="Toggle Maintenance mode"
              onClick={() =>
                updateDraft((p) => ({
                  ...p,
                  maintenance: { ...p.maintenance, enabled: !p.maintenance.enabled },
                }))
              }
              className={`min-h-[44px] min-w-[68px] px-3 rounded-xl text-xs font-bold transition-colors ${
                draft.maintenance.enabled
                  ? 'bg-[#E5173F] text-white'
                  : 'bg-[#0B0B0B] text-zinc-400 border border-zinc-800'
              }`}
            >
              {draft.maintenance.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Maintenance message</label>
            <input
              type="text"
              value={draft.maintenance.message}
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  maintenance: { ...p.maintenance, message: e.target.value },
                }))
              }
              aria-label="Maintenance message"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#E5173F]"
            />
          </div>
        </div>

        {/* Announcement Banner */}
        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-100">Announcement banner</span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.banner.enabled}
              aria-label="Toggle Announcement banner"
              onClick={() =>
                updateDraft((p) => ({
                  ...p,
                  banner: { ...p.banner, enabled: !p.banner.enabled },
                }))
              }
              className={`min-h-[44px] min-w-[68px] px-3 rounded-xl text-xs font-bold transition-colors ${
                draft.banner.enabled
                  ? 'bg-[#E5173F] text-white'
                  : 'bg-[#0B0B0B] text-zinc-400 border border-zinc-800'
              }`}
            >
              {draft.banner.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Banner text</label>
            <input
              type="text"
              value={draft.banner.text}
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  banner: { ...p.banner, text: e.target.value },
                }))
              }
              placeholder="Announcement shown at top of app"
              aria-label="Banner text"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#E5173F]"
            />
          </div>
        </div>

        {/* Popup Message */}
        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-100">Popup message</span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.popup.enabled}
              aria-label="Toggle Popup message"
              onClick={() =>
                updateDraft((p) => ({
                  ...p,
                  popup: { ...p.popup, enabled: !p.popup.enabled },
                }))
              }
              className={`min-h-[44px] min-w-[68px] px-3 rounded-xl text-xs font-bold transition-colors ${
                draft.popup.enabled
                  ? 'bg-[#E5173F] text-white'
                  : 'bg-[#0B0B0B] text-zinc-400 border border-zinc-800'
              }`}
            >
              {draft.popup.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Popup text</label>
            <input
              type="text"
              value={draft.popup.text}
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  popup: { ...p.popup, text: e.target.value },
                }))
              }
              placeholder="Dialog notice text"
              aria-label="Popup text"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#E5173F]"
            />
          </div>
        </div>
      </div>

      {/* Feature Switches */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-zinc-100">Feature Switches</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {FEATURE_KEYS.map((key) => {
            const active = draft.features[key];
            return (
              <div
                key={key}
                className="flex items-center justify-between rounded-xl bg-[#0B0B0B] border border-zinc-800/80 px-3.5 py-2.5"
              >
                <div>
                  <div className="text-xs font-semibold text-zinc-100">{FEATURE_LABELS[key]}</div>
                  <div className="text-[11px] font-mono text-zinc-400">{key}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={`Toggle feature ${key}`}
                  onClick={() => handleToggleFeature(key)}
                  className={`min-h-[44px] min-w-[64px] px-3 rounded-xl text-xs font-bold transition-colors ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  {active ? 'ON' : 'OFF'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* AI Limits & Fallback Model Order */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-4">
        <h3 className="text-sm font-semibold text-zinc-100">AI Limits & Fallback Models</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex items-center justify-between rounded-xl bg-[#0B0B0B] border border-zinc-800 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-zinc-200">AI Daily Limit Enabled</span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.limits.aiLimitEnabled}
              aria-label="Toggle AI Daily Limit"
              onClick={() =>
                updateDraft((p) => ({
                  ...p,
                  limits: { ...p.limits, aiLimitEnabled: !p.limits.aiLimitEnabled },
                }))
              }
              className={`min-h-[44px] min-w-[64px] px-3 rounded-xl text-xs font-bold ${
                draft.limits.aiLimitEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
              }`}
            >
              {draft.limits.aiLimitEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              AI Daily Limit (default 60)
            </label>
            <input
              type="number"
              value={draft.limits.aiDailyLimit}
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  limits: { ...p.limits, aiDailyLimit: Number(e.target.value) || 0 },
                }))
              }
              aria-label="AI Daily Limit number"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm font-mono text-zinc-100 focus:outline-none focus:border-[#E5173F]"
            />
          </div>
        </div>

        {/* Fallback Models Order */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-zinc-300">Fallback Model Order</div>
          <div className="space-y-2">
            {draft.limits.fallbackModels.map((model, idx) => (
              <div
                key={`${model}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0B0B] border border-zinc-800 px-3 py-2"
              >
                <span className="text-xs font-mono text-zinc-100 truncate">
                  {idx + 1}. {model}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveFallbackModel(idx, -1)}
                    aria-label={`Move ${model} up`}
                    className="min-h-[44px] min-w-[44px] rounded-lg bg-[#1F2126] disabled:opacity-30 flex items-center justify-center text-zinc-200"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.limits.fallbackModels.length - 1}
                    onClick={() => moveFallbackModel(idx, 1)}
                    aria-label={`Move ${model} down`}
                    className="min-h-[44px] min-w-[44px] rounded-lg bg-[#1F2126] disabled:opacity-30 flex items-center justify-center text-zinc-200"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFallbackModel(idx)}
                    aria-label={`Remove ${model}`}
                    className="min-h-[44px] min-w-[44px] rounded-lg bg-[#1F2126] text-[#E5173F] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={newModelInput}
              onChange={(e) => setNewModelInput(e.target.value)}
              placeholder="Add fallback model ID..."
              aria-label="New fallback model ID"
              className="flex-1 min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-xs font-mono text-zinc-100 focus:outline-none focus:border-[#E5173F]"
            />
            <button
              type="button"
              onClick={addFallbackModel}
              className="min-h-[48px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-100 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>

      {/* Rewards Section */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-4">
        <h3 className="text-sm font-semibold text-zinc-100">Rewards & Goodies</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Starting Coins (default 500)
            </label>
            <input
              type="number"
              value={draft.rewards.startingCoins}
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  rewards: { ...p.rewards, startingCoins: Number(e.target.value) || 0 },
                }))
              }
              aria-label="Starting Coins"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Spin Prizes (comma-separated numbers)
            </label>
            <input
              type="text"
              value={spinPrizesInput}
              onChange={(e) => handleSpinPrizesChange(e.target.value)}
              aria-label="Spin Prizes"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </div>
        </div>

        {/* 7 Streak Values */}
        <div>
          <label className="block text-xs text-zinc-400 mb-1.5">
            7-Day Streak Rewards (Days 1 to 7)
          </label>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {draft.rewards.streak.map((val, idx) => (
              <div key={idx}>
                <span className="block text-[11px] text-zinc-400 mb-1">Day {idx + 1}</span>
                <input
                  type="number"
                  value={val}
                  aria-label={`Streak Day ${idx + 1}`}
                  onChange={(e) => {
                    const nextNum = Number(e.target.value) || 0;
                    updateDraft((p) => {
                      const nextStreak = [...p.rewards.streak];
                      nextStreak[idx] = nextNum;
                      return {
                        ...p,
                        rewards: { ...p.rewards, streak: nextStreak },
                      };
                    });
                  }}
                  className="w-full min-h-[44px] px-2.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-xs font-mono text-zinc-100 text-center"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Goodies */}
        <div>
          <div className="text-xs text-zinc-400 mb-1.5">Goodies Coin Values</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(
              [
                ['chaiBreak', 'Chai Break'],
                ['morningBoost', 'Morning Boost'],
                ['quizWinner', 'Quiz Winner'],
                ['storyFinisher', 'Story Finisher'],
                ['weekendSurprise', 'Weekend Surprise'],
              ] as const
            ).map(([gKey, gLabel]) => (
              <div key={gKey}>
                <label className="block text-[11px] text-zinc-400 mb-1">{gLabel}</label>
                <input
                  type="number"
                  value={draft.rewards.goodies[gKey]}
                  aria-label={gLabel}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      rewards: {
                        ...p.rewards,
                        goodies: {
                          ...p.rewards.goodies,
                          [gKey]: Number(e.target.value) || 0,
                        },
                      },
                    }))
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-xs font-mono text-zinc-100"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Support Contact Config */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-zinc-100">Support Contact</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Support Link</label>
            <input
              type="text"
              value={draft.support.link}
              aria-label="Support Link"
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  support: { ...p.support, link: e.target.value },
                }))
              }
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Support Email</label>
            <input
              type="email"
              value={draft.support.email}
              aria-label="Support Email"
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  support: { ...p.support, email: e.target.value },
                }))
              }
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
        </div>
      </div>

      {/* Big Save Button */}
      <button
        type="button"
        disabled={saving}
        onClick={handleSave}
        className="w-full min-h-[56px] rounded-2xl bg-[#E5173F] hover:bg-[#c81235] disabled:opacity-50 text-white font-bold text-base flex items-center justify-center gap-2 shadow-lg transition-colors"
      >
        <Save className="w-5 h-5" />
        <span>{saving ? 'Saving...' : 'Save'}</span>
      </button>

      <ConfirmModal
        open={panicModalOpen}
        title="Turn off everything expensive"
        description="Switch OFF imageGeneration, natok, and autoStory immediately?"
        confirmLabel="Turn Off Expensive Features"
        destructive={true}
        requireKeyword="PANIC"
        onCancel={() => setPanicModalOpen(false)}
        onConfirm={async () => {
          setPanicModalOpen(false);
          const oldState = `imageGeneration=${draft.features.imageGeneration}, natok=${draft.features.natok}, autoStory=${draft.features.autoStory}`;
          const next = applyPanicMode(draft);
          const newState = `imageGeneration=${next.features.imageGeneration}, natok=${next.features.natok}, autoStory=${next.features.autoStory}`;
          setDraft(next);
          setDirty(true);
          await saveAppConfig(
            next,
            `PANIC: old=(${oldState}) -> new=(${newState})`
          );
          setDirty(false);
          setFeedback('Panic mode applied: imageGeneration, natok, and autoStory are now OFF.');
        }}
      />
    </div>
  );
};
