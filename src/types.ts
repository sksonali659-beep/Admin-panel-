export type GenderType = 'male' | 'female' | 'unspecified';
export type AudienceType = 'male' | 'female' | 'both';
export type ContentStatus = 'pending' | 'approved' | 'rejected';
export type ReportTargetType = 'story' | 'character' | 'message';
export type ReportStatus = 'pending' | 'resolved';

export interface UserDoc {
  uid: string;
  name: string;
  email: string;
  avatar?: string;
  coins: number;
  streak: number;
  language: string;
  gender: GenderType;
  createdAt: any;
  lastActive: any;
  banned: boolean;
  premiumUntil: any | null;
  soundSettings?: Record<string, any>;
  paymentsBlocked?: boolean;
  rejectedPaymentsCount?: number;
}

export interface CharacterDoc {
  id: string;
  title: string;
  displayName: string;
  genre: string;
  language: string;
  audience: AudienceType;
  status: ContentStatus;
  hidden: boolean;
  featured: boolean;
  top50: boolean;
  creatorUid: string;
  ownerId: string;
  rejectReason?: string;
  createdAt: any;
}

export interface PaymentDoc {
  utr: string; // 12 digit UTR number (document ID)
  uid: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  planId: string;
  planName: string;
  amountInr: number;
  paymentCode?: string;
  senderName?: string;
  status: ContentStatus;
  createdAt: any;
  reviewedAt?: any;
  reviewedBy?: string;
  note?: string;
  refunded?: boolean;
  refundedAt?: any;
  refundNote?: string;
  grantedDays?: number;
  userApprovedCount?: number;
  userRejectedCount?: number;
  userPendingCount?: number;
}

export interface PaymentSummaryStats {
  todayApprovedInr: number;
  monthApprovedInr: number;
  pendingCount: number;
}

export interface ReportDoc {
  id: string;
  reporterUid: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  status: ReportStatus;
  createdAt?: any;
}

export interface LogDoc {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  at: any;
}

export interface FeatureFlags {
  chat: boolean;
  voice: boolean;
  voiceCall: boolean;
  studio: boolean;
  games: boolean;
  spin: boolean;
  storyMode: boolean;
  autoStory: boolean;
  natok: boolean;
  imageGeneration: boolean;
  search: boolean;
  store: boolean;
  sounds: boolean;
}

export interface PlanConfig {
  id: string;
  name: string;
  priceInr: number;
  days: number;
  benefits: string[];
  premiumOnlyFeatures: string[];
}

export interface AppConfig {
  subscriptionMode: boolean;
  inviteMode?: boolean;
  maintenance: {
    enabled: boolean;
    message: string;
  };
  banner: {
    enabled: boolean;
    text: string;
  };
  popup: {
    enabled: boolean;
    text: string;
  };
  features: FeatureFlags;
  limits: {
    aiLimitEnabled: boolean;
    aiDailyLimit: number;
    fallbackModels: string[];
  };
  rewards: {
    startingCoins: number;
    streak: number[];
    spinPrizes: number[];
    goodies: {
      chaiBreak: number;
      morningBoost: number;
      quizWinner: number;
      storyFinisher: number;
      weekendSurprise: number;
    };
  };
  money: {
    upiId: string;
    payeeName: string;
    paymentNote: string;
    freeDailyMessages: number;
    coinCostPerMessage: number;
    plans: PlanConfig[];
  };
  support: {
    link: string;
    email: string;
  };
  updatedAt?: any;
}

export interface DashboardStats {
  totalUsers: number;
  newToday: number;
  activeToday: number;
  usersByLanguage: Record<string, number>;
  usersByGender: {
    male: number;
    female: number;
    unspecified: number;
  };
  pendingStories: number;
  pendingReports: number;
  pendingPayments: number;
}

export type MainTab = 'home' | 'users' | 'stories' | 'control' | 'money';
export type HomeSubView = 'dashboard' | 'reports' | 'logs' | 'export' | 'more';
