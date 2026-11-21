import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  ChevronRight,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Plus,
  Minus,
  Crown,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { UserDoc } from '../types';
import {
  deleteUserRecord,
  fetchUsersPage,
  isDemoAutostart,
  updateUserAction,
} from '../services/dataService';
import {
  calculatePremiumUntilFromNow,
  formatIST,
  maskEmailInList,
} from '../utils/adminLogic';
import { ConfirmModal } from './ConfirmModal';
import { Timestamp } from 'firebase/firestore';

export const UsersTab: React.FC = () => {
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [cursor, setCursor] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserDoc | null>(null);
  const [feedback, setFeedback] = useState('');

  const [modalState, setModalState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    inputLabel?: string;
    inputPlaceholder?: string;
    inputType?: 'text' | 'number';
    defaultInputValue?: string;
    requireInput?: boolean;
    requireKeyword?: string;
    onConfirm: (val: string) => Promise<void>;
  } | null>(null);

  const loadUsers = useCallback(
    async (reset = true, queryText = appliedSearch) => {
      setLoading(true);
      try {
        const res = await fetchUsersPage(queryText, reset ? null : cursor);
        if (reset) {
          setUsers(res.items);
        } else {
          setUsers((prev) => [...prev, ...res.items]);
        }
        setCursor(res.lastCursor);
        setHasMore(res.hasMore);
      } catch {
        setFeedback('Could not load users.');
      } finally {
        setLoading(false);
      }
    },
    [appliedSearch, cursor]
  );

  useEffect(() => {
    loadUsers(true, appliedSearch);
  }, [appliedSearch]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const applyLocalAndRemoteUpdate = async (
    user: UserDoc,
    updates: Partial<UserDoc>,
    action: string,
    details: string
  ) => {
    await updateUserAction(user.uid, updates, action, details);
    const updatedUser = { ...user, ...updates };
    setSelectedUser(updatedUser);
    setUsers((prev) => prev.map((u) => (u.uid === user.uid ? updatedUser : u)));
    setFeedback(details);
  };

  if (selectedUser) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-[#1F2126] border border-zinc-800/80 rounded-2xl p-3">
          <button
            type="button"
            onClick={() => setSelectedUser(null)}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] hover:bg-zinc-900 text-zinc-200 text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Users</span>
          </button>
          <span className="text-xs font-mono text-zinc-400">{selectedUser.uid}</span>
        </div>

        {feedback && (
          <div className="rounded-xl bg-[#1F2126] border border-zinc-700 px-4 py-3 text-xs text-zinc-200">
            {feedback}
          </div>
        )}

        {/* All User Fields */}
        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-zinc-100">{selectedUser.name || 'Unnamed'}</h2>
              <p className="text-sm text-zinc-400 font-mono">{selectedUser.email}</p>
            </div>
            <span
              className={`text-xs font-semibold ${
                selectedUser.banned ? 'text-[#E5173F]' : 'text-emerald-400'
              }`}
            >
              {selectedUser.banned ? 'BANNED' : 'ACTIVE'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Coins</div>
              <div className="mt-1 text-base font-bold font-mono text-zinc-100 tabular-nums">
                {selectedUser.coins}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Streak</div>
              <div className="mt-1 text-base font-bold font-mono text-zinc-100 tabular-nums">
                {selectedUser.streak}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Language</div>
              <div className="mt-1 text-sm font-semibold text-zinc-100">
                {selectedUser.language || '—'}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Gender</div>
              <div className="mt-1 text-sm font-semibold text-zinc-100 capitalize">
                {selectedUser.gender || 'unspecified'}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3 col-span-2">
              <div className="text-zinc-400">Premium Until</div>
              <div className="mt-1 text-sm font-mono font-semibold text-zinc-100">
                {selectedUser.premiumUntil ? formatIST(selectedUser.premiumUntil) : 'None'}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Created At (IST)</div>
              <div className="mt-1 text-xs font-mono text-zinc-200">
                {formatIST(selectedUser.createdAt)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Last Active (IST)</div>
              <div className="mt-1 text-xs font-mono text-zinc-200">
                {formatIST(selectedUser.lastActive)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Avatar</div>
              <div className="mt-1 text-xs font-mono text-zinc-300 truncate">
                {selectedUser.avatar || 'None'}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Payments Status</div>
              <div
                className={`mt-1 text-xs font-bold font-mono ${
                  selectedUser.paymentsBlocked ? 'text-[#E5173F]' : 'text-emerald-400'
                }`}
              >
                {selectedUser.paymentsBlocked ? 'BLOCKED' : 'ALLOWED'}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-zinc-400">Rejected Payments</div>
              <div
                className={`mt-1 text-sm font-bold font-mono tabular-nums ${
                  (selectedUser.rejectedPaymentsCount ?? 0) >= 3
                    ? 'text-[#E5173F]'
                    : 'text-zinc-100'
                }`}
              >
                {selectedUser.rejectedPaymentsCount ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3 col-span-2 sm:col-span-1">
              <div className="text-zinc-400">Sound Settings</div>
              <div className="mt-1 text-xs font-mono text-zinc-300 truncate">
                {selectedUser.soundSettings
                  ? JSON.stringify(selectedUser.soundSettings)
                  : 'Default'}
              </div>
            </div>
          </div>
        </div>

        {/* Thumb-friendly User Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              setModalState({
                title: 'Add Coins',
                description: `Add coins to ${selectedUser.name}'s balance (${selectedUser.coins} current).`,
                confirmLabel: 'Add Coins',
                destructive: false,
                inputLabel: 'Coins to add',
                inputPlaceholder: '100',
                inputType: 'number',
                defaultInputValue: '100',
                requireInput: true,
                onConfirm: async (val) => {
                  const amount = Math.floor(Number(val));
                  const nextCoins = selectedUser.coins + amount;
                  await applyLocalAndRemoteUpdate(
                    selectedUser,
                    { coins: nextCoins },
                    'add_coins',
                    `Added ${amount} coins to ${selectedUser.email} (new balance: ${nextCoins})`
                  );
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>Add coins</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: 'Remove Coins',
                description: `Deduct coins from ${selectedUser.name}'s balance (${selectedUser.coins} current).`,
                confirmLabel: 'Remove Coins',
                destructive: true,
                inputLabel: 'Coins to remove',
                inputPlaceholder: '100',
                inputType: 'number',
                defaultInputValue: '100',
                requireInput: true,
                onConfirm: async (val) => {
                  const amount = Math.floor(Number(val));
                  const nextCoins = Math.max(0, selectedUser.coins - amount);
                  await applyLocalAndRemoteUpdate(
                    selectedUser,
                    { coins: nextCoins },
                    'remove_coins',
                    `Removed ${amount} coins from ${selectedUser.email} (new balance: ${nextCoins})`
                  );
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Minus className="w-4 h-4 text-[#E5173F]" />
            <span>Remove coins</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: 'Give Premium for N Days',
                description: `Grant premium access to ${selectedUser.name} starting from today.`,
                confirmLabel: 'Grant Premium',
                destructive: false,
                inputLabel: 'Number of days',
                inputPlaceholder: '30',
                inputType: 'number',
                defaultInputValue: '30',
                requireInput: true,
                onConfirm: async (val) => {
                  const days = Math.floor(Number(val));
                  const untilDate = calculatePremiumUntilFromNow(days);
                  const payloadVal = isDemoAutostart()
                    ? untilDate
                    : Timestamp.fromDate(untilDate);
                  await applyLocalAndRemoteUpdate(
                    selectedUser,
                    { premiumUntil: payloadVal },
                    'give_premium',
                    `Granted ${days} days premium to ${selectedUser.email}`
                  );
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Crown className="w-4 h-4 text-amber-400" />
            <span>Give premium for N days</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: 'Remove Premium',
                description: `Remove active premium subscription from ${selectedUser.name}?`,
                confirmLabel: 'Remove Premium',
                destructive: true,
                onConfirm: async () => {
                  await applyLocalAndRemoteUpdate(
                    selectedUser,
                    { premiumUntil: null },
                    'remove_premium',
                    `Removed premium from ${selectedUser.email}`
                  );
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Crown className="w-4 h-4 text-zinc-400" />
            <span>Remove premium</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: 'Reset Streak',
                description: `Reset ${selectedUser.name}'s streak (${selectedUser.streak} days) back to 0?`,
                confirmLabel: 'Reset Streak',
                destructive: true,
                onConfirm: async () => {
                  await applyLocalAndRemoteUpdate(
                    selectedUser,
                    { streak: 0 },
                    'reset_streak',
                    `Reset streak to 0 for ${selectedUser.email}`
                  );
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4 text-zinc-300" />
            <span>Reset streak</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: selectedUser.banned ? 'Unban User' : 'Ban User',
                description: selectedUser.banned
                  ? `Restore access for ${selectedUser.name} (${selectedUser.email})?`
                  : `Ban ${selectedUser.name} (${selectedUser.email}) from accessing the app?`,
                confirmLabel: selectedUser.banned ? 'Unban User' : 'Ban User',
                destructive: !selectedUser.banned,
                onConfirm: async () => {
                  const nextBanned = !selectedUser.banned;
                  await applyLocalAndRemoteUpdate(
                    selectedUser,
                    { banned: nextBanned },
                    nextBanned ? 'ban_user' : 'unban_user',
                    `${nextBanned ? 'Banned' : 'Unbanned'} user ${selectedUser.email}`
                  );
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            {selectedUser.banned ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Unban</span>
              </>
            ) : (
              <>
                <Ban className="w-4 h-4 text-[#E5173F]" />
                <span>Ban</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: selectedUser.paymentsBlocked ? 'Allow payments' : 'Block payments',
                description: selectedUser.paymentsBlocked
                  ? `Allow ${selectedUser.name} (${selectedUser.email}) to submit payments again?`
                  : `Block ${selectedUser.name} (${selectedUser.email}) from submitting payments?`,
                confirmLabel: selectedUser.paymentsBlocked ? 'Allow payments' : 'Block payments',
                destructive: !selectedUser.paymentsBlocked,
                onConfirm: async () => {
                  const nextBlocked = !selectedUser.paymentsBlocked;
                  await applyLocalAndRemoteUpdate(
                    selectedUser,
                    { paymentsBlocked: nextBlocked },
                    nextBlocked ? 'block_payments' : 'allow_payments',
                    `${nextBlocked ? 'Blocked' : 'Allowed'} payments for user ${selectedUser.email}`
                  );
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 hover:bg-zinc-800 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2 sm:col-span-2 transition-colors"
          >
            {selectedUser.paymentsBlocked ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Allow payments</span>
              </>
            ) : (
              <>
                <Ban className="w-4 h-4 text-[#E5173F]" />
                <span>Block payments</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setModalState({
                title: 'Delete User',
                description: `Permanently delete ${selectedUser.name} (${selectedUser.uid})? This action cannot be undone.`,
                confirmLabel: 'Delete User',
                destructive: true,
                requireKeyword: 'DELETE',
                onConfirm: async () => {
                  const oldSummary = `${selectedUser.name} (coins=${selectedUser.coins}, banned=${selectedUser.banned})`;
                  await deleteUserRecord(selectedUser.uid, oldSummary);
                  setUsers((prev) => prev.filter((u) => u.uid !== selectedUser.uid));
                  setSelectedUser(null);
                  setFeedback(`Deleted user ${selectedUser.uid}`);
                },
              })
            }
            className="min-h-[52px] px-4 rounded-2xl bg-[#E5173F] hover:bg-[#c81235] text-white font-semibold text-sm flex items-center justify-center gap-2 sm:col-span-2 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete user</span>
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
          inputType={modalState?.inputType}
          defaultInputValue={modalState?.defaultInputValue}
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
      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or email prefix..."
            aria-label="Search users by name or email"
            className="w-full min-h-[48px] pl-10 pr-4 rounded-2xl bg-[#1F2126] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#E5173F]"
          />
        </div>
        <button
          type="submit"
          className="min-h-[48px] px-5 rounded-2xl bg-[#E5173F] hover:bg-[#c81235] text-white text-sm font-semibold transition-colors shrink-0"
        >
          Search
        </button>
        {appliedSearch && (
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setAppliedSearch('');
            }}
            className="min-h-[48px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800 text-zinc-300 text-xs font-medium shrink-0"
          >
            Clear
          </button>
        )}
      </form>

      {feedback && (
        <div className="rounded-xl bg-[#1F2126] border border-zinc-700 px-4 py-3 text-xs text-zinc-200">
          {feedback}
        </div>
      )}

      {loading && users.length === 0 ? (
        <div className="rounded-2xl bg-[#1F2126] p-8 text-center text-sm text-zinc-400">
          Loading users...
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-2xl bg-[#1F2126] p-8 text-center text-sm text-zinc-400">
          No users match this query.
        </div>
      ) : (
        <div className="space-y-2.5">
          {users.map((u) => {
            const hasThreeRejected = (u.rejectedPaymentsCount ?? 0) >= 3;
            return (
              <button
                key={u.uid}
                type="button"
                onClick={() => {
                  setFeedback('');
                  setSelectedUser(u);
                }}
                className={`w-full min-h-[68px] rounded-2xl bg-[#1F2126] border p-4 flex items-center justify-between gap-3 text-left transition-colors ${
                  hasThreeRejected
                    ? 'border-[#E5173F] bg-[#E5173F]/10'
                    : 'border-zinc-800/80 hover:border-zinc-700'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm font-semibold truncate ${
                        hasThreeRejected ? 'text-[#E5173F]' : 'text-zinc-100'
                      }`}
                    >
                      {u.name || 'Unnamed'}
                    </span>
                    {hasThreeRejected && (
                      <span
                        data-testid={`flagged-user-${u.uid}`}
                        className="text-xs font-bold text-[#E5173F]"
                      >
                        · {u.rejectedPaymentsCount} REJECTED PAYMENTS
                      </span>
                    )}
                    {u.paymentsBlocked && (
                      <span className="text-xs font-semibold text-[#E5173F]">
                        · PAYMENTS BLOCKED
                      </span>
                    )}
                    {u.banned && (
                      <span className="text-xs font-semibold text-[#E5173F]">· BANNED</span>
                    )}
                    {u.premiumUntil && (
                      <span className="text-xs font-semibold text-amber-400">· PREMIUM</span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-zinc-400 truncate font-mono">
                    <span data-testid={`masked-email-${u.uid}`}>{maskEmailInList(u.email)}</span>
                    <span className="mx-1.5">·</span>
                    <span>{u.coins} coins</span>
                    <span className="mx-1.5">·</span>
                    <span>{u.language}</span>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-zinc-500 shrink-0" />
              </button>
            );
          })}

          {hasMore && (
            <button
              type="button"
              disabled={loading}
              onClick={() => loadUsers(false)}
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
