import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Search,
  Download,
  RotateCcw,
} from 'lucide-react';
import {
  AppConfig,
  ContentStatus,
  FeatureFlags,
  PaymentDoc,
  PaymentSummaryStats,
  PlanConfig,
} from '../types';
import {
  approvePaymentUtr,
  fetchAllPaymentsInPagesOf200,
  fetchPaymentsPage,
  fetchPaymentSummaryStats,
  markPaymentRefunded,
  rejectPaymentUtr,
  saveAppConfig,
  writeAdminLog,
} from '../services/dataService';
import {
  areAllFourChecksTicked,
  buildPaymentsCsv,
  canApprovePayment,
  FEATURE_KEYS,
  FEATURE_LABELS,
  formatIST,
  FourVerifyChecks,
  maskEmailInList,
} from '../utils/adminLogic';
import { ConfirmModal } from './ConfirmModal';

interface MoneyTabProps {
  config: AppConfig;
}

const DEFAULT_FOUR_CHECKS: FourVerifyChecks = {
  utrMatches: false,
  amountMatches: false,
  noteShowsCode: false,
  senderNameRight: false,
};

export const MoneyTab: React.FC<MoneyTabProps> = ({ config }) => {
  const [draft, setDraft] = useState<AppConfig>(config);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  // CHANGE confirmation modal for UPI ID / Payee name changes
  const [changePayeeModalOpen, setChangePayeeModalOpen] = useState(false);
  const [changeKeywordInput, setChangeKeywordInput] = useState('');

  // SUBSCRIBE confirmation modal for turning Subscription mode ON
  const [subscribeModalOpen, setSubscribeModalOpen] = useState(false);

  // Payments list state
  const [paymentFilter, setPaymentFilter] = useState<ContentStatus>('pending');
  const [paymentSearchInput, setPaymentSearchInput] = useState('');
  const [appliedPaymentSearch, setAppliedPaymentSearch] = useState('');
  const [payments, setPayments] = useState<PaymentDoc[]>([]);
  const [cursor, setCursor] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingPayments, setLoadingPayments] = useState(false);

  // Summary stats at top of Payments list
  const [summaryStats, setSummaryStats] = useState<PaymentSummaryStats>({
    todayApprovedInr: 0,
    monthApprovedInr: 0,
    pendingCount: 0,
  });

  // CSV export state
  const [exportingCsv, setExportingCsv] = useState(false);

  // Per-payment 4 verification checkboxes & optional approve note
  const [verifyChecksByUtr, setVerifyChecksByUtr] = useState<Record<string, FourVerifyChecks>>({});
  const [approveNoteByUtr, setApproveNoteByUtr] = useState<Record<string, string>>({});

  // Reject payment modal state
  const [rejectTarget, setRejectTarget] = useState<PaymentDoc | null>(null);

  // Refund noted modal state
  const [refundTarget, setRefundTarget] = useState<PaymentDoc | null>(null);
  const [refundNote, setRefundNote] = useState('');
  const [refundRemoveDays, setRefundRemoveDays] = useState(true);
  const [refundSubmitting, setRefundSubmitting] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setDraft(config);
    }
  }, [config, dirty]);

  const updateDraft = (updater: (prev: AppConfig) => AppConfig) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
    setFeedback('');
  };

  const loadSummary = useCallback(async () => {
    try {
      const stats = await fetchPaymentSummaryStats();
      setSummaryStats(stats);
    } catch {
      // Keep previous summary on transient error
    }
  }, []);

  const loadPayments = useCallback(
    async (reset = true, searchVal = appliedPaymentSearch) => {
      setLoadingPayments(true);
      try {
        const res = await fetchPaymentsPage(
          paymentFilter,
          searchVal,
          reset ? null : cursor
        );
        if (reset) {
          setPayments(res.items);
        } else {
          setPayments((prev) => [...prev, ...res.items]);
        }
        setCursor(res.lastCursor);
        setHasMore(res.hasMore);
      } catch {
        setFeedback('Could not load payments.');
      } finally {
        setLoadingPayments(false);
      }
    },
    [paymentFilter, cursor, appliedPaymentSearch]
  );

  useEffect(() => {
    loadPayments(true, appliedPaymentSearch);
    loadSummary();
  }, [paymentFilter, appliedPaymentSearch]);

  const handlePaymentSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedPaymentSearch(paymentSearchInput.trim());
  };

  const handlePlanChange = (index: number, updater: (p: PlanConfig) => PlanConfig) => {
    updateDraft((prev) => {
      const nextPlans = prev.money.plans.map((p, idx) => (idx === index ? updater(p) : p));
      return {
        ...prev,
        money: {
          ...prev.money,
          plans: nextPlans,
        },
      };
    });
  };

  const handleAddPlan = () => {
    updateDraft((prev) => ({
      ...prev,
      money: {
        ...prev.money,
        plans: [
          ...prev.money.plans,
          {
            id: `plan_${Date.now()}`,
            name: 'New Plan',
            priceInr: 99,
            days: 30,
            benefits: ['Unlimited stories'],
            premiumOnlyFeatures: ['voiceCall'],
          },
        ],
      },
    }));
  };

  const handleRemovePlan = (index: number) => {
    updateDraft((prev) => ({
      ...prev,
      money: {
        ...prev.money,
        plans: prev.money.plans.filter((_, idx) => idx !== index),
      },
    }));
  };

  const togglePremiumFeatureInAllPlans = (featureKey: keyof FeatureFlags) => {
    updateDraft((prev) => {
      const firstPlanFeatures = prev.money.plans[0]?.premiumOnlyFeatures || [];
      const alreadyHas = firstPlanFeatures.includes(featureKey);
      const nextFeatures = alreadyHas
        ? firstPlanFeatures.filter((f) => f !== featureKey)
        : [...firstPlanFeatures, featureKey];

      return {
        ...prev,
        money: {
          ...prev.money,
          plans: prev.money.plans.map((pl) => ({
            ...pl,
            premiumOnlyFeatures: nextFeatures,
          })),
        },
      };
    });
  };

  const executeSaveMoneyConfig = async (includePayeeChangeLog: boolean) => {
    setSaving(true);
    setFeedback('');
    try {
      const oldUpi = config.money.upiId || '';
      const newUpi = draft.money.upiId || '';
      const oldPayee = config.money.payeeName || '';
      const newPayee = draft.money.payeeName || '';

      await saveAppConfig(draft, 'Saved Money & Subscription settings to config/app');

      if (includePayeeChangeLog) {
        const changes: string[] = [];
        if (oldUpi !== newUpi) {
          changes.push(`UPI ID changed from "${oldUpi}" to "${newUpi}"`);
        }
        if (oldPayee !== newPayee) {
          changes.push(`Payee name changed from "${oldPayee}" to "${newPayee}"`);
        }
        if (changes.length > 0) {
          await writeAdminLog(
            'change_payee_config',
            'config',
            'app',
            changes.join('; ')
          );
        }
      }

      setDirty(false);
      setFeedback('Saved Money & Subscription settings.');
    } catch {
      setFeedback('Could not save Money settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMoney = async () => {
    const upiChanged = (draft.money.upiId || '') !== (config.money.upiId || '');
    const payeeChanged = (draft.money.payeeName || '') !== (config.money.payeeName || '');
    if (upiChanged || payeeChanged) {
      setChangeKeywordInput('');
      setChangePayeeModalOpen(true);
      return;
    }
    await executeSaveMoneyConfig(false);
  };

  const getMatchedConfigPlan = (pay: PaymentDoc): PlanConfig | undefined => {
    return (
      draft.money.plans.find((pl) => pl.id === pay.planId) ||
      draft.money.plans.find((pl) => pl.name === pay.planName)
    );
  };

  const toggleCheckForUtr = (utr: string, key: keyof FourVerifyChecks) => {
    setVerifyChecksByUtr((prev) => {
      const current = prev[utr] || DEFAULT_FOUR_CHECKS;
      return {
        ...prev,
        [utr]: {
          ...current,
          [key]: !current[key],
        },
      };
    });
  };

  const handleApprovePayment = async (pay: PaymentDoc) => {
    const checks = verifyChecksByUtr[pay.utr] || DEFAULT_FOUR_CHECKS;
    if (!areAllFourChecksTicked(checks) || !canApprovePayment(pay)) {
      return;
    }
    const matchedPlan = getMatchedConfigPlan(pay);
    const planDays = matchedPlan?.days || 30;
    const note = approveNoteByUtr[pay.utr] || '';
    try {
      await approvePaymentUtr(pay, planDays, note);
      setFeedback(`Approved UTR ${pay.utr} (+${planDays} days premium).`);
      loadPayments(true, appliedPaymentSearch);
      loadSummary();
    } catch (err: any) {
      setFeedback(err?.message || 'Could not approve payment.');
    }
  };

  const handleDownloadPaymentsCsv = async () => {
    setExportingCsv(true);
    setFeedback('');
    try {
      const allPayments = await fetchAllPaymentsInPagesOf200();
      const csvText = buildPaymentsCsv(allPayments);
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `kahani_payments_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedback(`Downloaded CSV for ${allPayments.length} payments.`);
    } catch {
      setFeedback('Could not export payments CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleConfirmRefund = async () => {
    if (!refundTarget || !refundNote.trim()) return;
    setRefundSubmitting(true);
    try {
      const matchedPlan = getMatchedConfigPlan(refundTarget);
      const planDays = refundTarget.grantedDays || matchedPlan?.days || 30;
      await markPaymentRefunded(
        refundTarget,
        refundNote.trim(),
        refundRemoveDays,
        planDays
      );
      setFeedback(
        `Refund noted for UTR ${refundTarget.utr}${
          refundRemoveDays ? ` (-${planDays} days premium removed)` : ''
        }.`
      );
      setRefundTarget(null);
      setRefundNote('');
      loadPayments(true, appliedPaymentSearch);
      loadSummary();
    } catch (err: any) {
      setFeedback(err?.message || 'Could not record refund.');
    } finally {
      setRefundSubmitting(false);
    }
  };

  const currentPremiumFeatures = draft.money.plans[0]?.premiumOnlyFeatures || [];

  return (
    <div className="space-y-4">
      {/* Master Switch: Subscription mode */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-100">Subscription mode</h2>
            <p className="text-xs text-zinc-400">Master switch for plans and paid checkout</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.subscriptionMode}
            aria-label="Toggle Subscription mode"
            onClick={() => {
              if (!draft.subscriptionMode) {
                setSubscribeModalOpen(true);
              } else {
                updateDraft((p) => ({ ...p, subscriptionMode: false }));
              }
            }}
            className={`min-h-[48px] min-w-[78px] px-4 rounded-xl text-xs font-bold transition-colors ${
              draft.subscriptionMode
                ? 'bg-[#E5173F] text-white'
                : 'bg-[#0B0B0B] text-zinc-400 border border-zinc-800'
            }`}
          >
            {draft.subscriptionMode ? 'ON' : 'OFF'}
          </button>
        </div>

        {draft.subscriptionMode && (
          <div
            data-testid="subscription-mode-warning"
            className="rounded-xl bg-[#E5173F]/15 border border-[#E5173F] px-3.5 py-3 flex items-center gap-2.5 text-xs font-semibold text-zinc-100"
          >
            <AlertTriangle className="w-4 h-4 text-[#E5173F] shrink-0" />
            <span>Users can now see plans and prices</span>
          </div>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#1F2126] border border-zinc-700 px-4 py-3 text-xs text-zinc-200">
          {feedback}
        </div>
      )}

      {/* UPI, Payee Name & Messaging Economy Settings */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-zinc-100">UPI & Message Quotas</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">UPI ID</label>
            <input
              type="text"
              value={draft.money.upiId}
              placeholder="merchant@upi"
              aria-label="UPI ID"
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  money: { ...p.money, upiId: e.target.value },
                }))
              }
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Payee name</label>
            <input
              type="text"
              value={draft.money.payeeName || ''}
              placeholder="Kahani Media"
              aria-label="Payee name"
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  money: { ...p.money, payeeName: e.target.value },
                }))
              }
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Payment Note</label>
            <input
              type="text"
              value={draft.money.paymentNote}
              aria-label="Payment Note"
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  money: { ...p.money, paymentNote: e.target.value },
                }))
              }
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Free Daily Messages</label>
            <input
              type="number"
              value={draft.money.freeDailyMessages}
              aria-label="Free Daily Messages"
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  money: { ...p.money, freeDailyMessages: Number(e.target.value) || 0 },
                }))
              }
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Coin Cost Per Message</label>
            <input
              type="number"
              value={draft.money.coinCostPerMessage}
              aria-label="Coin Cost Per Message"
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  money: { ...p.money, coinCostPerMessage: Number(e.target.value) || 0 },
                }))
              }
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </div>
        </div>

        <p
          data-testid="upi-red-notice"
          className="text-xs font-semibold text-[#E5173F]"
        >
          Users will pay to this UPI ID. Only change it if you are sure.
        </p>
      </div>

      {/* Which Features Are Premium-Only */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">Premium-Only Features</h3>
          <p className="text-xs text-zinc-400">
            Select which features require an active subscription when Subscription mode is ON
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {FEATURE_KEYS.map((fKey) => {
            const isPremiumOnly = currentPremiumFeatures.includes(fKey);
            return (
              <button
                key={fKey}
                type="button"
                onClick={() => togglePremiumFeatureInAllPlans(fKey)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold text-left flex items-center justify-between border transition-colors ${
                  isPremiumOnly
                    ? 'bg-[#E5173F]/20 border-[#E5173F] text-zinc-100'
                    : 'bg-[#0B0B0B] border-zinc-800 text-zinc-400'
                }`}
              >
                <span className="truncate">{FEATURE_LABELS[fKey]}</span>
                <span className="font-mono text-[10px] ml-1.5">
                  {isPremiumOnly ? 'PRO' : 'FREE'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Plans Editor */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100">Subscription Plans Editor</h3>
          <button
            type="button"
            onClick={handleAddPlan}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 hover:bg-zinc-900"
          >
            <Plus className="w-4 h-4 text-[#E5173F]" />
            <span>Add plan</span>
          </button>
        </div>

        <div className="space-y-3">
          {draft.money.plans.map((plan, idx) => (
            <div
              key={plan.id || idx}
              className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-3.5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Plan Name</label>
                  <input
                    type="text"
                    value={plan.name}
                    aria-label={`Plan ${idx + 1} name`}
                    onChange={(e) =>
                      handlePlanChange(idx, (p) => ({ ...p, name: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#1F2126] border border-zinc-800 text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Price (INR)</label>
                  <input
                    type="number"
                    value={plan.priceInr}
                    aria-label={`Plan ${idx + 1} price in rupees`}
                    onChange={(e) =>
                      handlePlanChange(idx, (p) => ({
                        ...p,
                        priceInr: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#1F2126] border border-zinc-800 text-xs font-mono text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Duration (Days)</label>
                  <input
                    type="number"
                    value={plan.days}
                    aria-label={`Plan ${idx + 1} duration days`}
                    onChange={(e) =>
                      handlePlanChange(idx, (p) => ({
                        ...p,
                        days: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#1F2126] border border-zinc-800 text-xs font-mono text-zinc-100"
                  />
                </div>
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    Benefits (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={plan.benefits.join(', ')}
                    aria-label={`Plan ${idx + 1} benefits`}
                    onChange={(e) =>
                      handlePlanChange(idx, (p) => ({
                        ...p,
                        benefits: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#1F2126] border border-zinc-800 text-xs text-zinc-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleRemovePlan(idx)}
                  aria-label={`Remove plan ${plan.name}`}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#1F2126] border border-zinc-800 text-[#E5173F] flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSaveMoney}
          className="w-full min-h-[52px] rounded-xl bg-[#E5173F] hover:bg-[#c81235] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Money Settings'}</span>
        </button>
      </div>

      {/* Payments Verification Queue */}
      <div className="rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-zinc-100">Payments (12-Digit UTR)</h3>
          <button
            type="button"
            disabled={exportingCsv}
            onClick={handleDownloadPaymentsCsv}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-800 hover:bg-zinc-900 text-xs font-semibold text-zinc-100 flex items-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4 text-[#E5173F]" />
            <span>{exportingCsv ? 'Exporting...' : 'Download payments CSV'}</span>
          </button>
        </div>

        {/* Payments Summary at Top */}
        <div
          data-testid="payments-summary-bar"
          className="grid grid-cols-3 gap-2.5"
        >
          <div className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-3">
            <div className="text-[11px] text-zinc-400">Today&apos;s Approved</div>
            <div className="mt-1 text-sm sm:text-base font-bold font-mono text-emerald-400 tabular-nums">
              ₹{summaryStats.todayApprovedInr}
            </div>
          </div>
          <div className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-3">
            <div className="text-[11px] text-zinc-400">This Month&apos;s Approved</div>
            <div className="mt-1 text-sm sm:text-base font-bold font-mono text-emerald-400 tabular-nums">
              ₹{summaryStats.monthApprovedInr}
            </div>
          </div>
          <div className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-3">
            <div className="text-[11px] text-zinc-400">Pending Payments</div>
            <div className="mt-1 text-sm sm:text-base font-bold font-mono text-amber-400 tabular-nums">
              {summaryStats.pendingCount}
            </div>
          </div>
        </div>

        {/* Search by UTR or payment code */}
        <form onSubmit={handlePaymentSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={paymentSearchInput}
              onChange={(e) => setPaymentSearchInput(e.target.value)}
              placeholder="Search by 12-digit UTR or payment code..."
              aria-label="Search payments by UTR or payment code"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#E5173F]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-[#E5173F] hover:bg-[#c81235] text-white text-xs font-semibold shrink-0"
          >
            Search
          </button>
          {appliedPaymentSearch && (
            <button
              type="button"
              onClick={() => {
                setPaymentSearchInput('');
                setAppliedPaymentSearch('');
              }}
              className="min-h-[44px] px-3 rounded-xl bg-[#0B0B0B] border border-zinc-800 text-zinc-300 text-xs font-medium shrink-0"
            >
              Clear
            </button>
          )}
        </form>

        {/* Status Filter Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1.5 bg-[#0B0B0B] rounded-xl border border-zinc-800">
          {(['pending', 'approved', 'rejected'] as ContentStatus[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setPaymentFilter(st)}
              className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold capitalize transition-colors ${
                paymentFilter === st
                  ? 'bg-[#E5173F] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {loadingPayments && payments.length === 0 ? (
          <div className="p-6 text-center text-sm text-zinc-400">Loading payments...</div>
        ) : payments.length === 0 ? (
          <div className="p-6 text-center text-sm text-zinc-400">
            No {paymentFilter} payments found.
          </div>
        ) : (
          <div className="space-y-3">
            {payments.map((pay) => {
              const matchedPlan = getMatchedConfigPlan(pay);
              const configPlanPrice = matchedPlan?.priceInr ?? pay.amountInr;
              const priceMismatch =
                matchedPlan !== undefined && Number(pay.amountInr) !== Number(configPlanPrice);
              const checks = verifyChecksByUtr[pay.utr] || DEFAULT_FOUR_CHECKS;
              const allChecked = areAllFourChecksTicked(checks);

              return (
                <div
                  key={pay.utr}
                  data-testid={`payment-card-${pay.utr}`}
                  className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-zinc-100 font-mono">
                        UTR: {pay.utr}
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-200 font-medium">
                        {pay.userName || 'Unknown User'}{' '}
                        <span className="text-zinc-400 font-mono">
                          ({pay.userEmail ? maskEmailInList(pay.userEmail) : pay.uid || pay.userId})
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {pay.refunded && (
                        <span className="text-xs font-bold text-[#E5173F]">
                          REFUNDED
                        </span>
                      )}
                      <span className="text-xs font-semibold uppercase text-zinc-400">
                        {pay.status}
                      </span>
                    </div>
                  </div>

                  {/* Detailed Payment Card Fields */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-lg bg-[#1F2126] p-2.5">
                      <div className="text-zinc-400">Plan</div>
                      <div className="mt-0.5 font-semibold text-zinc-100">
                        {pay.planName || pay.planId}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#1F2126] p-2.5">
                      <div className="text-zinc-400">Amount Entered</div>
                      <div className="mt-0.5 font-mono font-bold text-emerald-400">
                        INR {pay.amountInr}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#1F2126] p-2.5">
                      <div className="text-zinc-400">Plan Price in Config</div>
                      <div className="mt-0.5 font-mono font-bold text-zinc-100">
                        INR {configPlanPrice}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#1F2126] p-2.5">
                      <div className="text-zinc-400">Payment Code</div>
                      <div className="mt-0.5 font-mono font-semibold text-zinc-100">
                        {pay.paymentCode || '—'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#1F2126] p-2.5">
                      <div className="text-zinc-400">Name User Typed</div>
                      <div className="mt-0.5 font-semibold text-zinc-100">
                        {pay.senderName || '—'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#1F2126] p-2.5">
                      <div className="text-zinc-400">Time (IST)</div>
                      <div className="mt-0.5 font-mono text-zinc-200">
                        {formatIST(pay.createdAt)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#1F2126] p-2.5 col-span-2">
                      <div className="text-zinc-400">User Payment History</div>
                      <div className="mt-0.5 font-mono text-zinc-200 flex flex-wrap items-center gap-2">
                        <span className="text-emerald-400">
                          Approved: {pay.userApprovedCount ?? 0}
                        </span>
                        <span>·</span>
                        <span
                          className={
                            (pay.userRejectedCount ?? 0) >= 3
                              ? 'text-[#E5173F] font-bold'
                              : 'text-zinc-300'
                          }
                        >
                          Rejected: {pay.userRejectedCount ?? 0}
                        </span>
                        <span>·</span>
                        <span className="text-amber-400">
                          Pending: {pay.userPendingCount ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Red Warning when Amount Differs from Config Plan Price */}
                  {priceMismatch && (
                    <div
                      data-testid={`amount-mismatch-${pay.utr}`}
                      className="rounded-lg bg-[#E5173F]/15 border border-[#E5173F] px-3 py-2 text-xs font-bold text-[#E5173F] flex items-center gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Amount does not match the plan price</span>
                    </div>
                  )}

                  {pay.note && (
                    <p className="text-xs text-zinc-400">
                      <span className="font-semibold text-zinc-300">Note: </span>
                      {pay.note}
                    </p>
                  )}

                  {pay.refunded && (
                    <div className="rounded-lg bg-[#E5173F]/10 border border-[#E5173F]/40 px-3 py-2 text-xs text-zinc-200 space-y-1">
                      <div className="font-bold text-[#E5173F]">
                        Refund noted ({formatIST(pay.refundedAt)})
                      </div>
                      {pay.refundNote && <div>Reason: {pay.refundNote}</div>}
                    </div>
                  )}

                  {pay.status === 'pending' && (
                    <div className="space-y-3 pt-1">
                      <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2.5 text-xs text-amber-200 font-bold leading-relaxed">
                        Check the money in your own bank or UPI app. Do not trust a screenshot, a message or a call. Never refund a &apos;wrong transfer&apos; before the money is really in your account and your bank confirms it.
                      </div>

                      {/* 4 Required Verification Checkboxes */}
                      <div className="rounded-xl bg-[#1F2126] border border-zinc-800 p-3 space-y-2">
                        <label className="flex items-center gap-2.5 min-h-[36px] text-xs text-zinc-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checks.utrMatches}
                            onChange={() => toggleCheckForUtr(pay.utr, 'utrMatches')}
                            className="w-4 h-4 accent-[#E5173F] rounded"
                          />
                          <span>UTR matches my UPI or bank history</span>
                        </label>
                        <label className="flex items-center gap-2.5 min-h-[36px] text-xs text-zinc-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checks.amountMatches}
                            onChange={() => toggleCheckForUtr(pay.utr, 'amountMatches')}
                            className="w-4 h-4 accent-[#E5173F] rounded"
                          />
                          <span>Amount matches exactly</span>
                        </label>
                        <label className="flex items-center gap-2.5 min-h-[36px] text-xs text-zinc-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checks.noteShowsCode}
                            onChange={() => toggleCheckForUtr(pay.utr, 'noteShowsCode')}
                            className="w-4 h-4 accent-[#E5173F] rounded"
                          />
                          <span>Note shows the payment code</span>
                        </label>
                        <label className="flex items-center gap-2.5 min-h-[36px] text-xs text-zinc-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checks.senderNameRight}
                            onChange={() => toggleCheckForUtr(pay.utr, 'senderNameRight')}
                            className="w-4 h-4 accent-[#E5173F] rounded"
                          />
                          <span>Sender name looks right</span>
                        </label>
                      </div>

                      <div>
                        <input
                          type="text"
                          value={approveNoteByUtr[pay.utr] || ''}
                          onChange={(e) =>
                            setApproveNoteByUtr((prev) => ({
                              ...prev,
                              [pay.utr]: e.target.value,
                            }))
                          }
                          placeholder="Optional review note..."
                          aria-label={`Optional approval note for UTR ${pay.utr}`}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#1F2126] border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={!canApprovePayment(pay) || !allChecked}
                          onClick={() => handleApprovePayment(pay)}
                          className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Approve</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setRejectTarget(pay)}
                          className="min-h-[48px] px-4 rounded-xl bg-[#E5173F] hover:bg-[#c81235] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {pay.status === 'approved' && !pay.refunded && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRefundTarget(pay);
                          setRefundNote('');
                          setRefundRemoveDays(true);
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1F2126] border border-zinc-700 hover:border-[#E5173F] text-zinc-100 text-xs font-semibold flex items-center gap-2 transition-colors"
                      >
                        <RotateCcw className="w-4 h-4 text-[#E5173F]" />
                        <span>Refund noted</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {hasMore && (
              <button
                type="button"
                disabled={loadingPayments}
                onClick={() => loadPayments(false, appliedPaymentSearch)}
                className="w-full min-h-[48px] rounded-xl bg-[#0B0B0B] border border-zinc-800 text-sm font-semibold text-zinc-200 hover:bg-zinc-900"
              >
                {loadingPayments ? 'Loading...' : 'Load more'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Confirmation Modal for Turning Subscription Mode ON (Requires typing SUBSCRIBE) */}
      <ConfirmModal
        open={subscribeModalOpen}
        title="Turn Subscription Mode ON"
        description="Turning Subscription mode ON makes plans and prices visible to users immediately."
        confirmLabel="Turn ON Subscription Mode"
        destructive={true}
        requireKeyword="SUBSCRIBE"
        onCancel={() => setSubscribeModalOpen(false)}
        onConfirm={async () => {
          setSubscribeModalOpen(false);
          const oldMode = draft.subscriptionMode;
          const next = { ...draft, subscriptionMode: true };
          setDraft(next);
          setDirty(true);
          await saveAppConfig(
            next,
            `Subscription mode changed: old=${oldMode} -> new=true`
          );
          setDirty(false);
          setFeedback('Subscription mode turned ON and saved.');
        }}
      />

      {/* Confirmation Modal for Changing UPI ID or Payee Name (Requires typing CHANGE) */}
      {changePayeeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-payee-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#1F2126] border border-zinc-800 p-5 space-y-4">
            <h3
              id="change-payee-modal-title"
              className="text-lg font-semibold text-zinc-100"
            >
              Confirm UPI / Payee Change
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              You are changing the UPI ID ({config.money.upiId || '—'} →{' '}
              {draft.money.upiId || '—'}) or Payee name ({config.money.payeeName || '—'} →{' '}
              {draft.money.payeeName || '—'}). Users will pay to this UPI ID.
            </p>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Type <span className="font-mono font-bold text-[#E5173F]">CHANGE</span> to
                confirm
              </label>
              <input
                type="text"
                value={changeKeywordInput}
                onChange={(e) => setChangeKeywordInput(e.target.value)}
                placeholder="CHANGE"
                aria-label="Type CHANGE to confirm UPI or Payee change"
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-700 text-zinc-100 text-sm font-mono focus:outline-none focus:border-[#E5173F]"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setChangePayeeModalOpen(false)}
                className="flex-1 min-h-[48px] rounded-xl bg-zinc-800 text-zinc-200 font-medium text-sm hover:bg-zinc-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={changeKeywordInput.trim() !== 'CHANGE'}
                onClick={async () => {
                  setChangePayeeModalOpen(false);
                  await executeSaveMoneyConfig(true);
                }}
                className="flex-1 min-h-[48px] rounded-xl bg-[#E5173F] hover:bg-[#c81235] disabled:opacity-40 text-white font-semibold text-sm transition-colors"
              >
                Confirm Change
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Payment Modal */}
      <ConfirmModal
        open={Boolean(rejectTarget)}
        title="Reject Payment"
        description={
          rejectTarget
            ? `Reject 12-digit UTR ${rejectTarget.utr} (INR ${rejectTarget.amountInr})?`
            : ''
        }
        confirmLabel="Reject Payment"
        destructive={true}
        inputLabel="Rejection reason"
        inputPlaceholder="UTR not matching or invalid amount"
        requireInput={true}
        onCancel={() => setRejectTarget(null)}
        onConfirm={async (note) => {
          const target = rejectTarget;
          setRejectTarget(null);
          if (target) {
            await rejectPaymentUtr(target, note);
            setFeedback(`Rejected UTR ${target.utr}`);
            loadPayments(true, appliedPaymentSearch);
            loadSummary();
          }
        }}
      />

      {/* Refund Noted Modal */}
      {refundTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="refund-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#1F2126] border border-zinc-800 p-5 space-y-4">
            <h3 id="refund-modal-title" className="text-lg font-semibold text-zinc-100">
              Refund noted (UTR {refundTarget.utr})
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Record that INR {refundTarget.amountInr} was refunded in your bank or UPI app to{' '}
              {refundTarget.userName ||
                (refundTarget.userEmail ? maskEmailInList(refundTarget.userEmail) : refundTarget.uid)}
              .
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Refund note
              </label>
              <input
                type="text"
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
                placeholder="Returned via UPI reference..."
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0B0B0B] border border-zinc-700 text-zinc-100 text-sm focus:outline-none focus:border-[#E5173F]"
              />
            </div>

            <label className="flex items-center gap-2.5 min-h-[40px] text-xs text-zinc-100 cursor-pointer">
              <input
                type="checkbox"
                checked={refundRemoveDays}
                onChange={(e) => setRefundRemoveDays(e.target.checked)}
                className="w-4 h-4 accent-[#E5173F] rounded"
              />
              <span>Remove the premium days this payment gave</span>
            </label>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={refundSubmitting}
                onClick={() => setRefundTarget(null)}
                className="flex-1 min-h-[48px] rounded-xl bg-zinc-800 text-zinc-200 font-medium text-sm hover:bg-zinc-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={refundSubmitting || !refundNote.trim()}
                onClick={handleConfirmRefund}
                className="flex-1 min-h-[48px] rounded-xl bg-[#E5173F] hover:bg-[#c81235] disabled:opacity-40 text-white font-semibold text-sm transition-colors"
              >
                {refundSubmitting ? 'Saving...' : 'Record Refund'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
