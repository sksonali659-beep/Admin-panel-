import { AppConfig, FeatureFlags, PaymentDoc, UserDoc } from '../types';

export const FEATURE_KEYS: (keyof FeatureFlags)[] = [
  'chat',
  'voice',
  'voiceCall',
  'studio',
  'games',
  'spin',
  'storyMode',
  'autoStory',
  'natok',
  'imageGeneration',
  'search',
  'store',
  'sounds',
];

export const FEATURE_LABELS: Record<keyof FeatureFlags, string> = {
  chat: 'Chat',
  voice: 'Voice Replies',
  voiceCall: 'Voice Call',
  studio: 'Creator Studio',
  games: 'Mini Games',
  spin: 'Daily Spin',
  storyMode: 'Story Mode',
  autoStory: 'Auto Story (Expensive)',
  natok: 'Natok Drama (Expensive)',
  imageGeneration: 'Image Generation (Expensive)',
  search: 'Explore & Search',
  store: 'Coin Store',
  sounds: 'Ambient Sounds',
};

export function getDefaultAppConfig(): AppConfig {
  return {
    subscriptionMode: false,
    inviteMode: false,
    maintenance: {
      enabled: false,
      message: 'Kahani is undergoing scheduled maintenance. Back shortly.',
    },
    banner: {
      enabled: false,
      text: '',
    },
    popup: {
      enabled: false,
      text: '',
    },
    features: {
      chat: true,
      voice: true,
      voiceCall: true,
      studio: true,
      games: true,
      spin: true,
      storyMode: true,
      autoStory: true,
      natok: true,
      imageGeneration: true,
      search: true,
      store: true,
      sounds: true,
    },
    limits: {
      aiLimitEnabled: true,
      aiDailyLimit: 60,
      fallbackModels: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'],
    },
    rewards: {
      startingCoins: 500,
      streak: [20, 30, 40, 50, 60, 70, 100],
      spinPrizes: [10, 25, 50, 75, 100, 200],
      goodies: {
        chaiBreak: 25,
        morningBoost: 30,
        quizWinner: 50,
        storyFinisher: 40,
        weekendSurprise: 100,
      },
    },
    money: {
      upiId: '',
      payeeName: '',
      paymentNote: 'Kahani Premium Subscription',
      freeDailyMessages: 25,
      coinCostPerMessage: 2,
      plans: [
        {
          id: 'monthly_plus',
          name: 'Kahani Plus Monthly',
          priceInr: 149,
          days: 30,
          benefits: ['Unlimited messages', 'Voice calls unlocked', 'No daily limits'],
          premiumOnlyFeatures: ['voiceCall', 'imageGeneration'],
        },
        {
          id: 'quarterly_pro',
          name: 'Kahani Pro 90 Days',
          priceInr: 349,
          days: 90,
          benefits: ['Unlimited messages', 'All expensive AI features', 'Priority response'],
          premiumOnlyFeatures: ['voiceCall', 'imageGeneration', 'natok', 'autoStory'],
        },
      ],
    },
    support: {
      link: 'https://t.me/kahanisupport',
      email: 'support@kahani.app',
    },
    updatedAt: null,
  };
}

export function mergeWithDefaultConfig(raw?: Partial<AppConfig> | null): AppConfig {
  const def = getDefaultAppConfig();
  if (!raw) return def;

  const streakArr = Array.isArray(raw.rewards?.streak) && raw.rewards!.streak.length === 7
    ? raw.rewards!.streak.map(Number)
    : def.rewards.streak;

  return {
    subscriptionMode: typeof raw.subscriptionMode === 'boolean' ? raw.subscriptionMode : def.subscriptionMode,
    inviteMode: typeof raw.inviteMode === 'boolean' ? raw.inviteMode : Boolean(def.inviteMode),
    maintenance: {
      enabled: Boolean(raw.maintenance?.enabled ?? def.maintenance.enabled),
      message: String(raw.maintenance?.message ?? def.maintenance.message),
    },
    banner: {
      enabled: Boolean(raw.banner?.enabled ?? def.banner.enabled),
      text: String(raw.banner?.text ?? def.banner.text),
    },
    popup: {
      enabled: Boolean(raw.popup?.enabled ?? def.popup.enabled),
      text: String(raw.popup?.text ?? def.popup.text),
    },
    features: {
      ...def.features,
      ...(raw.features || {}),
    },
    limits: {
      aiLimitEnabled: Boolean(raw.limits?.aiLimitEnabled ?? def.limits.aiLimitEnabled),
      aiDailyLimit: Number(raw.limits?.aiDailyLimit ?? def.limits.aiDailyLimit),
      fallbackModels: Array.isArray(raw.limits?.fallbackModels)
        ? raw.limits!.fallbackModels.map(String)
        : def.limits.fallbackModels,
    },
    rewards: {
      startingCoins: Number(raw.rewards?.startingCoins ?? def.rewards.startingCoins),
      streak: streakArr,
      spinPrizes: Array.isArray(raw.rewards?.spinPrizes)
        ? raw.rewards!.spinPrizes.map(Number)
        : def.rewards.spinPrizes,
      goodies: {
        chaiBreak: Number(raw.rewards?.goodies?.chaiBreak ?? def.rewards.goodies.chaiBreak),
        morningBoost: Number(raw.rewards?.goodies?.morningBoost ?? def.rewards.goodies.morningBoost),
        quizWinner: Number(raw.rewards?.goodies?.quizWinner ?? def.rewards.goodies.quizWinner),
        storyFinisher: Number(raw.rewards?.goodies?.storyFinisher ?? def.rewards.goodies.storyFinisher),
        weekendSurprise: Number(raw.rewards?.goodies?.weekendSurprise ?? def.rewards.goodies.weekendSurprise),
      },
    },
    money: {
      upiId: String(raw.money?.upiId ?? def.money.upiId),
      payeeName: String(raw.money?.payeeName ?? def.money.payeeName),
      paymentNote: String(raw.money?.paymentNote ?? def.money.paymentNote),
      freeDailyMessages: Number(raw.money?.freeDailyMessages ?? def.money.freeDailyMessages),
      coinCostPerMessage: Number(raw.money?.coinCostPerMessage ?? def.money.coinCostPerMessage),
      plans: Array.isArray(raw.money?.plans)
        ? raw.money!.plans.map((p, idx) => ({
            id: String(p.id || `plan_${idx + 1}`),
            name: String(p.name || 'Unnamed Plan'),
            priceInr: Number(p.priceInr || 0),
            days: Number(p.days || 30),
            benefits: Array.isArray(p.benefits) ? p.benefits.map(String) : [],
            premiumOnlyFeatures: Array.isArray(p.premiumOnlyFeatures)
              ? p.premiumOnlyFeatures.map(String)
              : [],
          }))
        : def.money.plans,
    },
    support: {
      link: String(raw.support?.link ?? def.support.link),
      email: String(raw.support?.email ?? def.support.email),
    },
    updatedAt: raw.updatedAt ?? null,
  };
}

export function applyPanicMode(config: AppConfig): AppConfig {
  return {
    ...config,
    features: {
      ...config.features,
      imageGeneration: false,
      natok: false,
      autoStory: false,
    },
  };
}

/**
 * Returns the Date object representing 00:00:00.000 IST (UTC+05:30) of the current IST calendar day.
 */
export function getMidnightIST(now: Date = new Date()): Date {
  const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffsetMs);
  istTime.setUTCHours(0, 0, 0, 0);
  return new Date(istTime.getTime() - istOffsetMs);
}

/**
 * Returns the Date object representing 00:00:00.000 IST on the 1st of the current IST calendar month.
 */
export function getStartOfMonthIST(now: Date = new Date()): Date {
  const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffsetMs);
  istTime.setUTCDate(1);
  istTime.setUTCHours(0, 0, 0, 0);
  return new Date(istTime.getTime() - istOffsetMs);
}

export function toDateSafe(val: any): Date | null {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val?.toDate === 'function') {
    const d = val.toDate();
    return d instanceof Date && !isNaN(d.getTime()) ? d : null;
  }
  if (typeof val?.seconds === 'number') {
    return new Date(val.seconds * 1000);
  }
  if (typeof val === 'number' || typeof val === 'string') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatIST(val: any, includeSeconds = false): string {
  const date = toDateSafe(val);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: true,
  }).format(date) + ' IST';
}

export function calculatePremiumUntilFromNow(days: number, now: Date = new Date()): Date {
  const validDays = Math.max(1, Math.floor(Number(days) || 0));
  return new Date(now.getTime() + validDays * 24 * 60 * 60 * 1000);
}

/**
 * Sets the user's premiumUntil to the later of (currentPremiumUntil, now) plus planDaysFromConfig.
 */
export function calculateExtendedPremiumUntil(
  currentPremiumUntil: any,
  planDaysFromConfig: number,
  now: Date = new Date()
): Date {
  const validDays = Math.max(1, Math.floor(Number(planDaysFromConfig) || 0));
  const existingDate = toDateSafe(currentPremiumUntil);
  const baseMs = existingDate && existingDate.getTime() > now.getTime()
    ? existingDate.getTime()
    : now.getTime();
  return new Date(baseMs + validDays * 24 * 60 * 60 * 1000);
}

/**
 * Removes the granted premium days from currentPremiumUntil during a refund.
 */
export function calculateRefundedPremiumUntil(
  currentPremiumUntil: any,
  daysToRemove: number,
  now: Date = new Date()
): Date | null {
  const existingDate = toDateSafe(currentPremiumUntil);
  if (!existingDate) return null;
  const validDays = Math.max(0, Math.floor(Number(daysToRemove) || 0));
  const nextMs = existingDate.getTime() - validDays * 24 * 60 * 60 * 1000;
  if (nextMs <= now.getTime()) return null;
  return new Date(nextMs);
}

export function isValidUtr(utr: string): boolean {
  return /^\d{12}$/.test(utr.trim());
}

export function canApprovePayment(payment: Pick<PaymentDoc, 'status' | 'utr'>): boolean {
  return payment.status === 'pending' && isValidUtr(payment.utr);
}

export interface FourVerifyChecks {
  utrMatches: boolean;
  amountMatches: boolean;
  noteShowsCode: boolean;
  senderNameRight: boolean;
}

export function areAllFourChecksTicked(checks?: FourVerifyChecks | null): boolean {
  if (!checks) return false;
  return Boolean(
    checks.utrMatches &&
      checks.amountMatches &&
      checks.noteShowsCode &&
      checks.senderNameRight
  );
}

export function formatAuthError(error: any): { code: string; instruction: string } {
  const rawCode = typeof error?.code === 'string' ? error.code : 'auth/sign-in-failed';
  switch (rawCode) {
    case 'auth/unauthorized-domain':
      return {
        code: rawCode,
        instruction: 'Add this domain to Firebase Console > Authentication > Settings > Authorized domains.',
      };
    case 'auth/popup-closed-by-user':
      return {
        code: rawCode,
        instruction: 'Keep the Google sign-in window open until sign-in finishes.',
      };
    case 'auth/popup-blocked':
      return {
        code: rawCode,
        instruction: 'Allow popups for this site in your browser and tap Sign in again.',
      };
    case 'auth/network-request-failed':
      return {
        code: rawCode,
        instruction: 'Check your internet connection and try again.',
      };
    default:
      return {
        code: rawCode,
        instruction: 'Try signing in again with your authorized Google account.',
      };
  }
}

/**
 * Masks an email address in lists so only the first 2 letters and the domain are shown
 * (e.g. "aarav.verma@example.in" -> "aa***@example.in").
 * Full email is only shown on the user's detail page.
 */
export function maskEmailInList(email?: string | null): string {
  const raw = String(email ?? '').trim();
  if (!raw) return '—';
  const atIndex = raw.indexOf('@');
  if (atIndex === -1) {
    return raw.length <= 2 ? raw : `${raw.slice(0, 2)}***`;
  }
  const local = raw.slice(0, atIndex);
  const domain = raw.slice(atIndex); // includes '@'
  const firstTwo = local.slice(0, 2);
  return `${firstTwo}***${domain}`;
}

export function escapeCsvCell(value: string): string {
  const safeVal = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (safeVal.includes(',') || safeVal.includes('"') || safeVal.includes('\n')) {
    return `"${safeVal.replace(/"/g, '""')}"`;
  }
  return safeVal;
}

export function buildUsersCsv(users: UserDoc[]): string {
  const headers = [
    'name',
    'email',
    'language',
    'gender',
    'createdAt',
    'lastActive',
    'banned',
    'premiumUntil',
  ];
  const rows = users.map((u) => [
    escapeCsvCell(String(u.name ?? '')),
    escapeCsvCell(String(u.email ?? '')),
    escapeCsvCell(String(u.language ?? '')),
    escapeCsvCell(String(u.gender ?? 'unspecified')),
    escapeCsvCell(u.createdAt ? formatIST(u.createdAt) : ''),
    escapeCsvCell(u.lastActive ? formatIST(u.lastActive) : ''),
    escapeCsvCell(u.banned ? 'true' : 'false'),
    escapeCsvCell(u.premiumUntil ? formatIST(u.premiumUntil) : ''),
  ].join(','));
  return [headers.join(','), ...rows].join('\n');
}

export function buildPaymentsCsv(payments: PaymentDoc[]): string {
  const headers = [
    'UTR',
    'user',
    'plan',
    'amount',
    'status',
    'createdAt',
    'reviewedAt',
  ];
  const rows = payments.map((p) => {
    const userDisplay = p.userEmail || p.userName || p.uid || p.userId || '';
    const planDisplay = p.planName || p.planId || '';
    return [
      escapeCsvCell(String(p.utr ?? '')),
      escapeCsvCell(String(userDisplay)),
      escapeCsvCell(String(planDisplay)),
      escapeCsvCell(String(p.amountInr ?? 0)),
      escapeCsvCell(String(p.status ?? '')),
      escapeCsvCell(p.createdAt ? formatIST(p.createdAt) : ''),
      escapeCsvCell(p.reviewedAt ? formatIST(p.reviewedAt) : ''),
    ].join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}
