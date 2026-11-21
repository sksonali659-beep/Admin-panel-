import React, { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  Flag,
  History,
  Download,
  MoreHorizontal,
  ArrowLeft,
  LogOut,
  CheckCircle2,
  EyeOff,
  Ban,
  Database,
  Users,
  BookOpen,
  CreditCard,
  Shield,
} from 'lucide-react';
import {
  AppConfig,
  DashboardStats,
  HomeSubView,
  LogDoc,
  MainTab,
  ReportDoc,
  ReportStatus,
} from '../types';
import {
  banReportedStoryOwner,
  fetchAllUsersInPagesOf200,
  fetchDashboardStats,
  fetchLastAdminSignIns,
  fetchLatestLogs,
  fetchReportsPage,
  hideReportedStory,
  resolveReportItem,
} from '../services/dataService';
import { buildUsersCsv, formatIST } from '../utils/adminLogic';
import { ConfirmModal } from './ConfirmModal';

interface HomeTabProps {
  config: AppConfig;
  subView: HomeSubView;
  setSubView: (v: HomeSubView) => void;
  onNavigateTab: (t: MainTab) => void;
  sessionReads: number;
  onSignOut: () => void;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  config,
  subView,
  setSubView,
  onNavigateTab,
  sessionReads,
  onSignOut,
}) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(new Date());
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const [pullOffset, setPullOffset] = useState(0);

  // Reports state
  const [reportFilter, setReportFilter] = useState<ReportStatus>('pending');
  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [reportCursor, setReportCursor] = useState<any | null>(null);
  const [hasMoreReports, setHasMoreReports] = useState(false);
  const [loadingReports, setLoadingReports] = useState(false);

  // Logs state
  const [logs, setLogs] = useState<LogDoc[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Security last 10 admin sign-ins state
  const [signInLogs, setSignInLogs] = useState<LogDoc[]>([]);

  // Export state
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ count: number; pages: number } | null>(
    null
  );

  // Confirm modal
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [feedback, setFeedback] = useState<string>('');

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const data = await fetchDashboardStats();
      setStats(data);
      setLastRefreshedAt(new Date());
    } catch {
      setFeedback('Could not load dashboard metrics.');
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (subView === 'dashboard') {
      loadStats();
    }
  }, [subView, loadStats]);

  const loadReports = useCallback(
    async (reset = true) => {
      setLoadingReports(true);
      try {
        const res = await fetchReportsPage(reportFilter, reset ? null : reportCursor);
        if (reset) {
          setReports(res.items);
        } else {
          setReports((prev) => [...prev, ...res.items]);
        }
        setReportCursor(res.lastCursor);
        setHasMoreReports(res.hasMore);
      } catch {
        setFeedback('Could not load reports.');
      } finally {
        setLoadingReports(false);
      }
    },
    [reportFilter, reportCursor]
  );

  useEffect(() => {
    if (subView === 'reports') {
      loadReports(true);
    }
  }, [subView, reportFilter]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const list = await fetchLatestLogs();
      setLogs(list);
    } catch {
      setFeedback('Could not load logs.');
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    if (subView === 'logs') {
      loadLogs();
    }
    if (subView === 'more') {
      fetchLastAdminSignIns()
        .then((list) => setSignInLogs(list))
        .catch(() => setSignInLogs([]));
    }
  }, [subView, loadLogs]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY <= 5 && subView === 'dashboard') {
      setTouchStartY(e.touches[0].clientY);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY !== null) {
      const delta = e.touches[0].clientY - touchStartY;
      if (delta > 0) {
        setPullOffset(Math.min(80, delta * 0.5));
      }
    }
  };

  const handleTouchEnd = () => {
    if (pullOffset > 50 && !loadingStats) {
      loadStats();
    }
    setTouchStartY(null);
    setPullOffset(0);
  };

  const handleDownloadCsv = async () => {
    setExporting(true);
    setExportProgress({ count: 0, pages: 0 });
    setFeedback('');
    try {
      const allUsers = await fetchAllUsersInPagesOf200((count, pages) => {
        setExportProgress({ count, pages });
      });
      const csv = buildUsersCsv(allUsers);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kahani-users-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback(`Exported ${allUsers.length} users to CSV.`);
    } catch {
      setFeedback('CSV export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  if (subView !== 'dashboard') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 bg-[#1F2126] border border-zinc-800/80 rounded-2xl p-3">
          <button
            type="button"
            onClick={() => setSubView('dashboard')}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] hover:bg-zinc-900 text-zinc-200 text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
          <span className="text-sm font-semibold text-zinc-100 capitalize">{subView}</span>
        </div>

        {feedback && (
          <div className="rounded-xl bg-[#1F2126] border border-zinc-700 px-4 py-3 text-xs text-zinc-200">
            {feedback}
          </div>
        )}

        {/* 6. REPORTS SUB-VIEW */}
        {subView === 'reports' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#1F2126] rounded-2xl border border-zinc-800/80">
              {(['pending', 'resolved'] as ReportStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setReportFilter(st)}
                  className={`min-h-[44px] rounded-xl text-sm font-semibold capitalize transition-colors ${
                    reportFilter === st
                      ? 'bg-[#E5173F] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {loadingReports && reports.length === 0 ? (
              <div className="rounded-2xl bg-[#1F2126] p-8 text-center text-sm text-zinc-400">
                Loading reports...
              </div>
            ) : reports.length === 0 ? (
              <div className="rounded-2xl bg-[#1F2126] p-8 text-center text-sm text-zinc-400">
                No {reportFilter} reports found.
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-zinc-400 font-mono">
                          <span>{rep.targetType.toUpperCase()}</span>
                          <span className="mx-1.5">·</span>
                          <span>Target: {rep.targetId}</span>
                          <span className="mx-1.5">·</span>
                          <span>By: {rep.reporterUid}</span>
                        </div>
                        <p className="mt-1.5 text-sm font-medium text-zinc-100">{rep.reason}</p>
                        {rep.createdAt && (
                          <p className="mt-1 text-xs text-zinc-400">{formatIST(rep.createdAt)}</p>
                        )}
                      </div>
                      <span className="text-xs font-medium text-zinc-400 capitalize">
                        {rep.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                      {rep.status === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await resolveReportItem(rep);
                            setFeedback(`Resolved report ${rep.id}`);
                            loadReports(true);
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-emerald-600/30 transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Resolve</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            title: 'Hide Reported Story',
                            description: `Hide story "${rep.targetId}" and resolve report ${rep.id}?`,
                            confirmLabel: 'Hide Story',
                            onConfirm: async () => {
                              await hideReportedStory(rep);
                              setFeedback(`Hidden story ${rep.targetId}`);
                              loadReports(true);
                            },
                          })
                        }
                        className="min-h-[44px] px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <EyeOff className="w-4 h-4" />
                        <span>Hide story</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            title: 'Ban Story Owner',
                            description: `Ban the owner of "${rep.targetId}" and resolve report ${rep.id}?`,
                            confirmLabel: 'Ban Owner',
                            onConfirm: async () => {
                              await banReportedStoryOwner(rep);
                              setFeedback(`Banned owner of ${rep.targetId}`);
                              loadReports(true);
                            },
                          })
                        }
                        className="min-h-[44px] px-3 rounded-xl bg-[#E5173F]/20 border border-[#E5173F]/40 text-[#E5173F] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#E5173F]/30 transition-colors"
                      >
                        <Ban className="w-4 h-4" />
                        <span>Ban story owner</span>
                      </button>
                    </div>
                  </div>
                ))}

                {hasMoreReports && (
                  <button
                    type="button"
                    disabled={loadingReports}
                    onClick={() => loadReports(false)}
                    className="w-full min-h-[48px] rounded-2xl bg-[#1F2126] border border-zinc-800 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors"
                  >
                    {loadingReports ? 'Loading...' : 'Load more'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* 7. LOGS SUB-VIEW */}
        {subView === 'logs' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs text-zinc-400">Latest 50 admin actions (IST)</span>
              <button
                type="button"
                onClick={loadLogs}
                className="min-h-[44px] px-3 rounded-xl bg-[#1F2126] text-xs font-medium text-zinc-200 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {loadingLogs && logs.length === 0 ? (
              <div className="rounded-2xl bg-[#1F2126] p-8 text-center text-sm text-zinc-400">
                Loading logs...
              </div>
            ) : logs.length === 0 ? (
              <div className="rounded-2xl bg-[#1F2126] p-8 text-center text-sm text-zinc-400">
                No admin logs recorded yet.
              </div>
            ) : (
              <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 divide-y divide-zinc-800/80">
                {logs.map((log) => (
                  <div key={log.id} className="p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#E5173F]">{log.action}</span>
                      <span className="text-zinc-400 font-mono">{formatIST(log.at)}</span>
                    </div>
                    <p className="text-sm text-zinc-200">{log.details}</p>
                    <p className="text-xs text-zinc-400 font-mono">
                      {log.targetType} · {log.targetId}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 8. EXPORT SUB-VIEW */}
        {subView === 'export' && (
          <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-zinc-100">Export Users as CSV</h3>
              <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                Downloads user records in pages of 200 with columns: name, email, language,
                gender, createdAt, lastActive, banned, premiumUntil.
              </p>
            </div>

            {exportProgress && (
              <div className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-3.5 text-xs text-zinc-300 font-mono">
                Loaded {exportProgress.count} users across {exportProgress.pages} page(s) of 200
              </div>
            )}

            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadCsv}
              className="w-full min-h-[52px] rounded-xl bg-[#E5173F] hover:bg-[#c81235] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'Loading pages of 200...' : 'Download users as CSV'}</span>
            </button>
          </div>
        )}

        {/* 9. MORE SUB-VIEW */}
        {subView === 'more' && (
          <div className="space-y-4">
            {/* Security Section */}
            <div
              data-testid="security-section"
              className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-[#E5173F]" />
                <h3 className="text-base font-bold text-zinc-100">Security</h3>
              </div>

              {/* Reminder */}
              <div className="rounded-xl bg-[#0B0B0B] border border-[#E5173F]/40 px-3.5 py-3 text-xs font-semibold text-zinc-100">
                Keep 2-Step Verification on. Never share this app&apos;s link.
              </div>

              {/* Coloured chips: Subscription mode, Maintenance, Invite mode */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    config.subscriptionMode
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                  }`}
                >
                  Subscription mode: {config.subscriptionMode ? 'ON' : 'OFF'}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    config.maintenance.enabled
                      ? 'bg-[#E5173F]/20 text-[#E5173F] border border-[#E5173F]/40'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  Maintenance: {config.maintenance.enabled ? 'ON' : 'OFF'}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    config.inviteMode
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                  }`}
                >
                  Invite mode: {config.inviteMode ? 'ON' : 'OFF'}
                </span>
              </div>

              {/* Reads in this session */}
              <div className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Database className="w-5 h-5 text-[#E5173F]" />
                  <div>
                    <div className="text-sm font-medium text-zinc-100">Reads this session</div>
                    <div className="text-xs text-zinc-400">Firestore document &amp; count reads</div>
                  </div>
                </div>
                <span
                  data-testid="reads-counter"
                  className="text-lg font-mono font-bold text-zinc-100 tabular-nums"
                >
                  {sessionReads}
                </span>
              </div>

              {/* Last 10 admin sign-ins (time) */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-300">
                  Last 10 admin sign-ins (IST)
                </div>
                {signInLogs.length === 0 ? (
                  <div className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-3 text-xs text-zinc-400">
                    Current session active ({formatIST(new Date())})
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#0B0B0B] border border-zinc-800 divide-y divide-zinc-800/80">
                    {signInLogs.slice(0, 10).map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="text-zinc-300 font-medium">
                          Admin sign-in #{idx + 1}
                        </span>
                        <span className="font-mono text-zinc-200">{formatIST(item.at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 divide-y divide-zinc-800/80">
              <div className="p-4 flex items-center justify-between">
                <span className="text-sm font-medium text-zinc-100">Version</span>
                <span className="text-sm font-mono text-zinc-400">1.0.0</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setSubView('reports')}
                className="min-h-[48px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800/80 text-sm font-medium text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
              >
                <Flag className="w-4 h-4 text-[#E5173F]" />
                <span>Reports</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('logs')}
                className="min-h-[48px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800/80 text-sm font-medium text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
              >
                <History className="w-4 h-4 text-[#E5173F]" />
                <span>Logs (Latest 50)</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('export')}
                className="min-h-[48px] px-4 rounded-2xl bg-[#1F2126] border border-zinc-800/80 text-sm font-medium text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
              >
                <Download className="w-4 h-4 text-[#E5173F]" />
                <span>Export CSV</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[52px] rounded-2xl bg-[#E5173F] hover:bg-[#c81235] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>

            <footer className="pt-6 pb-2 text-center">
              <p className="text-xs font-medium text-zinc-400">Developed by Jayed</p>
            </footer>
          </div>
        )}

        <ConfirmModal
          open={Boolean(confirmAction)}
          title={confirmAction?.title || ''}
          description={confirmAction?.description || ''}
          confirmLabel={confirmAction?.confirmLabel}
          onCancel={() => setConfirmAction(null)}
          onConfirm={async () => {
            const act = confirmAction;
            setConfirmAction(null);
            if (act) await act.onConfirm();
          }}
        />
      </div>
    );
  }

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="space-y-4"
    >
      {pullOffset > 10 && (
        <div className="text-center text-xs text-zinc-400 py-1">
          {pullOffset > 50 ? 'Release to refresh...' : 'Pull down to refresh'}
        </div>
      )}

      {/* Top row: App Heading + Status Coloured Chips + Refresh */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-bold tracking-tight text-zinc-100">Kahani Admin</h1>
          <button
            type="button"
            onClick={loadStats}
            disabled={loadingStats}
            aria-label="Refresh dashboard"
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] hover:bg-zinc-900 text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loadingStats ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              config.subscriptionMode
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
            }`}
          >
            Subscription Mode: {config.subscriptionMode ? 'ON' : 'OFF'}
          </span>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              config.maintenance.enabled
                ? 'bg-[#E5173F]/20 text-[#E5173F] border border-[#E5173F]/40'
                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
            }`}
          >
            Maintenance: {config.maintenance.enabled ? 'ON' : 'OFF'}
          </span>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4">
          <div className="text-xs text-zinc-400">Total users</div>
          <div className="mt-1 text-2xl font-bold text-zinc-100 font-mono tabular-nums">
            {loadingStats && !stats ? '—' : stats?.totalUsers ?? 0}
          </div>
        </div>

        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4">
          <div className="text-xs text-zinc-400">New today (IST)</div>
          <div className="mt-1 text-2xl font-bold text-zinc-100 font-mono tabular-nums">
            {loadingStats && !stats ? '—' : stats?.newToday ?? 0}
          </div>
        </div>

        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-zinc-400">Active today (since midnight IST)</div>
          <div className="mt-1 text-2xl font-bold text-emerald-400 font-mono tabular-nums">
            {loadingStats && !stats ? '—' : stats?.activeToday ?? 0}
          </div>
        </div>
      </div>

      {/* Pending Action Queues */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('stories')}
          className="min-h-[68px] rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 flex items-center justify-between text-left hover:border-zinc-700 transition-colors"
        >
          <div>
            <div className="text-xs text-zinc-400">Pending stories</div>
            <div className="mt-1 text-xl font-bold text-zinc-100 font-mono tabular-nums">
              {stats?.pendingStories ?? 0}
            </div>
          </div>
          <BookOpen className="w-5 h-5 text-[#E5173F]" />
        </button>

        <button
          type="button"
          onClick={() => setSubView('reports')}
          className="min-h-[68px] rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 flex items-center justify-between text-left hover:border-zinc-700 transition-colors"
        >
          <div>
            <div className="text-xs text-zinc-400">Pending reports</div>
            <div className="mt-1 text-xl font-bold text-zinc-100 font-mono tabular-nums">
              {stats?.pendingReports ?? 0}
            </div>
          </div>
          <Flag className="w-5 h-5 text-[#E5173F]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('money')}
          className="min-h-[68px] rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 flex items-center justify-between text-left hover:border-zinc-700 transition-colors"
        >
          <div>
            <div className="text-xs text-zinc-400">Pending payments</div>
            <div className="mt-1 text-xl font-bold text-zinc-100 font-mono tabular-nums">
              {stats?.pendingPayments ?? 0}
            </div>
          </div>
          <CreditCard className="w-5 h-5 text-[#E5173F]" />
        </button>
      </div>

      {/* Users by Language & Users by Gender */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">Users by language</h3>
            <Users className="w-4 h-4 text-zinc-400" />
          </div>
          {stats && Object.keys(stats.usersByLanguage).length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(stats.usersByLanguage).map(([lang, count]) => (
                <div
                  key={lang}
                  className="flex items-center justify-between rounded-xl bg-[#0B0B0B] px-3 py-2.5 text-xs"
                >
                  <span className="text-zinc-300">{lang}</span>
                  <span className="font-mono font-semibold text-zinc-100 tabular-nums">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-400">No language breakdown available.</p>
          )}
        </div>

        <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">Users by gender</h3>
            <Users className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-xs text-zinc-400">Male</div>
              <div className="mt-1 text-lg font-bold text-zinc-100 font-mono tabular-nums">
                {stats?.usersByGender.male ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-xs text-zinc-400">Female</div>
              <div className="mt-1 text-lg font-bold text-zinc-100 font-mono tabular-nums">
                {stats?.usersByGender.female ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0B0B] p-3">
              <div className="text-xs text-zinc-400">Unspecified</div>
              <div className="mt-1 text-lg font-bold text-zinc-100 font-mono tabular-nums">
                {stats?.usersByGender.unspecified ?? 0}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Admin Tools inside Home: Reports, Logs, Export, More */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => setSubView('reports')}
          className="min-h-[52px] rounded-2xl bg-[#1F2126] border border-zinc-800/80 px-3.5 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
        >
          <Flag className="w-4 h-4 text-[#E5173F]" />
          <span>Reports</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('logs')}
          className="min-h-[52px] rounded-2xl bg-[#1F2126] border border-zinc-800/80 px-3.5 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
        >
          <History className="w-4 h-4 text-[#E5173F]" />
          <span>Logs</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('export')}
          className="min-h-[52px] rounded-2xl bg-[#1F2126] border border-zinc-800/80 px-3.5 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
        >
          <Download className="w-4 h-4 text-[#E5173F]" />
          <span>Export CSV</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('more')}
          className="min-h-[52px] rounded-2xl bg-[#1F2126] border border-zinc-800/80 px-3.5 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
        >
          <MoreHorizontal className="w-4 h-4 text-[#E5173F]" />
          <span>More</span>
        </button>
      </div>

      <div className="text-right text-xs text-zinc-400 font-mono">
        Updated {formatIST(lastRefreshedAt, true)}
      </div>
    </div>
  );
};
