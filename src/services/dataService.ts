import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getCountFromServer,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AppConfig,
  AudienceType,
  CharacterDoc,
  ContentStatus,
  DashboardStats,
  LogDoc,
  PaymentDoc,
  PaymentSummaryStats,
  ReportDoc,
  ReportStatus,
  UserDoc,
} from '../types';
import {
  calculateExtendedPremiumUntil,
  calculatePremiumUntilFromNow,
  calculateRefundedPremiumUntil,
  canApprovePayment,
  getDefaultAppConfig,
  getMidnightIST,
  getStartOfMonthIST,
  mergeWithDefaultConfig,
  toDateSafe,
} from '../utils/adminLogic';

const PAGE_SIZE = 25;
const EXPORT_PAGE_SIZE = 200;

export function isDemoAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export function isDemoDenied(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('denied') === '1';
}

// Session read counter
let sessionReads = 0;
const readListeners = new Set<(count: number) => void>();

export function getSessionReads(): number {
  return sessionReads;
}

export function incrementReads(amount = 1) {
  sessionReads += Math.max(1, amount);
  readListeners.forEach((cb) => cb(sessionReads));
}

export function subscribeSessionReads(cb: (count: number) => void): () => void {
  readListeners.add(cb);
  cb(sessionReads);
  return () => {
    readListeners.delete(cb);
  };
}

// In-memory state for ?autostart=1 verification
const now = new Date();
const oneHourAgo = new Date(now.getTime() - 1 * 3600 * 1000);
const twoHoursAgo = new Date(now.getTime() - 2 * 3600 * 1000);
const yesterday = new Date(now.getTime() - 28 * 3600 * 1000);

let demoConfig: AppConfig = {
  ...getDefaultAppConfig(),
  money: {
    ...getDefaultAppConfig().money,
    upiId: 'kahani.official@upi',
    payeeName: 'Kahani Digital Media',
  },
};
let demoConfigSubscribers: ((cfg: AppConfig, exists: boolean) => void)[] = [];
let demoConfigExists = true;

let demoUsers: UserDoc[] = [
  {
    uid: 'usr_101',
    name: 'Aarav Verma',
    email: 'aarav.verma@example.in',
    avatar: '',
    coins: 640,
    streak: 5,
    language: 'Hindi',
    gender: 'male',
    createdAt: twoHoursAgo,
    lastActive: now,
    banned: false,
    premiumUntil: null,
    soundSettings: { bgm: true, sfx: true },
    paymentsBlocked: false,
    rejectedPaymentsCount: 0,
  },
  {
    uid: 'usr_102',
    name: 'Ananya Sen',
    email: 'ananya.sen@example.in',
    avatar: '',
    coins: 1250,
    streak: 14,
    language: 'Bengali',
    gender: 'female',
    createdAt: yesterday,
    lastActive: twoHoursAgo,
    banned: false,
    premiumUntil: calculatePremiumUntilFromNow(22, now),
    soundSettings: { bgm: true, sfx: false },
    paymentsBlocked: false,
    rejectedPaymentsCount: 0,
  },
  {
    uid: 'usr_103',
    name: 'Rohan Kulkarni',
    email: 'rohan.k@example.in',
    avatar: '',
    coins: 120,
    streak: 1,
    language: 'Marathi',
    gender: 'male',
    createdAt: yesterday,
    lastActive: yesterday,
    banned: true,
    premiumUntil: null,
    soundSettings: { bgm: false, sfx: false },
    paymentsBlocked: true,
    rejectedPaymentsCount: 3,
  },
  {
    uid: 'usr_104',
    name: 'Meera Nair',
    email: 'meera.nair@example.in',
    avatar: '',
    coins: 500,
    streak: 3,
    language: 'English',
    gender: 'female',
    createdAt: twoHoursAgo,
    lastActive: now,
    banned: false,
    premiumUntil: null,
    paymentsBlocked: false,
    rejectedPaymentsCount: 0,
  },
];

let demoCharacters: CharacterDoc[] = [
  {
    id: 'chr_201',
    title: 'Haveli Ki Raat',
    displayName: 'Thakurain Devika',
    genre: 'Mystery',
    language: 'Hindi',
    audience: 'both',
    status: 'pending',
    hidden: false,
    featured: false,
    top50: false,
    creatorUid: 'usr_101',
    ownerId: 'usr_101',
    createdAt: twoHoursAgo,
  },
  {
    id: 'chr_202',
    title: 'Monsoon in Kolkata',
    displayName: 'Arjun Chatterjee',
    genre: 'Romance',
    language: 'Bengali',
    audience: 'female',
    status: 'approved',
    hidden: false,
    featured: true,
    top50: true,
    creatorUid: 'usr_102',
    ownerId: 'usr_102',
    createdAt: yesterday,
  },
  {
    id: 'chr_203',
    title: 'Shadow Broker Protocol',
    displayName: 'Kabir',
    genre: 'Thriller',
    language: 'English',
    audience: 'male',
    status: 'rejected',
    hidden: false,
    featured: false,
    top50: false,
    creatorUid: 'usr_103',
    ownerId: 'usr_103',
    rejectReason: 'Violates community guidelines on spam text.',
    createdAt: yesterday,
  },
  {
    id: 'chr_204',
    title: 'Secret Diary of Purani Dilli',
    displayName: 'Zoya',
    genre: 'Drama',
    language: 'Hindi',
    audience: 'both',
    status: 'approved',
    hidden: true,
    featured: false,
    top50: false,
    creatorUid: 'usr_104',
    ownerId: 'usr_104',
    createdAt: yesterday,
  },
];

let demoPayments: PaymentDoc[] = [
  {
    utr: '432198765432',
    uid: 'usr_101',
    userId: 'usr_101',
    userName: 'Aarav Verma',
    userEmail: 'aarav.verma@example.in',
    planId: 'monthly_plus',
    planName: 'Kahani Plus Monthly',
    amountInr: 149,
    paymentCode: 'KAH-8841',
    senderName: 'Aarav Kumar Verma',
    status: 'pending',
    createdAt: twoHoursAgo,
  },
  {
    utr: '432198769999',
    uid: 'usr_104',
    userId: 'usr_104',
    userName: 'Meera Nair',
    userEmail: 'meera.nair@example.in',
    planId: 'monthly_plus',
    planName: 'Kahani Plus Monthly',
    amountInr: 120, // Intentionally differs from config plan price 149 to trigger red mismatch warning
    paymentCode: 'KAH-9102',
    senderName: 'Meera R Nair',
    status: 'pending',
    createdAt: oneHourAgo,
  },
  {
    utr: '432198761111',
    uid: 'usr_102',
    userId: 'usr_102',
    userName: 'Ananya Sen',
    userEmail: 'ananya.sen@example.in',
    planId: 'quarterly_pro',
    planName: 'Kahani Pro 90 Days',
    amountInr: 349,
    paymentCode: 'KAH-5510',
    senderName: 'Ananya Sen',
    status: 'approved',
    createdAt: oneHourAgo,
    reviewedAt: oneHourAgo,
    reviewedBy: 'admin_owner',
    grantedDays: 90,
    note: 'Verified in UPI app',
    refunded: false,
  },
  {
    utr: '432198760000',
    uid: 'usr_103',
    userId: 'usr_103',
    userName: 'Rohan Kulkarni',
    userEmail: 'rohan.k@example.in',
    planId: 'monthly_plus',
    planName: 'Kahani Plus Monthly',
    amountInr: 149,
    paymentCode: 'KAH-1001',
    senderName: 'Rohan K',
    status: 'rejected',
    createdAt: yesterday,
    reviewedAt: yesterday,
    reviewedBy: 'admin_owner',
    note: 'UTR not found in bank statement',
  },
  {
    utr: '432198760001',
    uid: 'usr_103',
    userId: 'usr_103',
    userName: 'Rohan Kulkarni',
    userEmail: 'rohan.k@example.in',
    planId: 'monthly_plus',
    planName: 'Kahani Plus Monthly',
    amountInr: 149,
    paymentCode: 'KAH-1002',
    senderName: 'Rohan K',
    status: 'rejected',
    createdAt: yesterday,
    reviewedAt: yesterday,
    reviewedBy: 'admin_owner',
    note: 'Fake UTR submitted',
  },
  {
    utr: '432198760002',
    uid: 'usr_103',
    userId: 'usr_103',
    userName: 'Rohan Kulkarni',
    userEmail: 'rohan.k@example.in',
    planId: 'monthly_plus',
    planName: 'Kahani Plus Monthly',
    amountInr: 149,
    paymentCode: 'KAH-1003',
    senderName: 'Rohan K',
    status: 'rejected',
    createdAt: yesterday,
    reviewedAt: yesterday,
    reviewedBy: 'admin_owner',
    note: 'Duplicate invalid UTR',
  },
];

let demoReports: ReportDoc[] = [
  {
    id: 'rep_301',
    reporterUid: 'usr_102',
    targetType: 'story',
    targetId: 'chr_201',
    reason: 'Misleading story tags and intense cliffhanger spam',
    status: 'pending',
    createdAt: twoHoursAgo,
  },
  {
    id: 'rep_302',
    reporterUid: 'usr_104',
    targetType: 'character',
    targetId: 'chr_203',
    reason: 'Repetitive out-of-character responses',
    status: 'resolved',
    createdAt: yesterday,
  },
];

let demoLogs: LogDoc[] = [
  {
    id: 'log_400',
    action: 'admin_signin',
    targetType: 'session',
    targetId: 'admin',
    details: 'Admin session verified',
    at: now,
  },
  {
    id: 'log_401',
    action: 'payment_approved',
    targetType: 'payment',
    targetId: '432198761111',
    details: 'UTR 432198761111 approved for user usr_102 (+90 days)',
    at: oneHourAgo,
  },
  {
    id: 'log_402',
    action: 'approve_story',
    targetType: 'character',
    targetId: 'chr_202',
    details: 'Approved story "Monsoon in Kolkata"',
    at: yesterday,
  },
];

/**
 * Verify admin access WITHOUT putting any email in code:
 * Try to read 1 document from "logs" collection (query with limit 1).
 * If read succeeds -> return true.
 * If permission-denied -> return false.
 */
export async function verifyAdminByLogsRead(): Promise<boolean> {
  if (isDemoAutostart()) {
    if (isDemoDenied()) return false;
    incrementReads(1);
    return true;
  }

  try {
    const q = query(collection(db, 'logs'), limit(1));
    await getDocs(q);
    incrementReads(1);
    try {
      await addDoc(collection(db, 'logs'), {
        action: 'admin_signin',
        targetType: 'session',
        targetId: auth.currentUser?.uid || 'admin',
        details: 'Admin session verified',
        at: serverTimestamp(),
      });
    } catch {
      // Ignore write error if logs collection only permits reads during probe
    }
    return true;
  } catch (err: any) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '').toLowerCase();
    if (code.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
      return false;
    }
    return false;
  }
}

/**
 * Write an audit log entry to logs/{id} for every admin action.
 */
export async function writeAdminLog(
  action: string,
  targetType: string,
  targetId: string,
  details: string
): Promise<void> {
  if (isDemoAutostart()) {
    demoLogs = [
      {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        action,
        targetType,
        targetId,
        details,
        at: new Date(),
      },
      ...demoLogs,
    ].slice(0, 50);
    return;
  }

  try {
    await addDoc(collection(db, 'logs'), {
      action,
      targetType,
      targetId,
      details,
      at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'logs');
  }
}

/**
 * Single allowed real-time listener on config/app.
 */
export function subscribeAppConfig(
  onUpdate: (config: AppConfig, existsInDb: boolean) => void
): () => void {
  if (isDemoAutostart()) {
    incrementReads(1);
    demoConfigSubscribers.push(onUpdate);
    onUpdate(demoConfig, demoConfigExists);
    return () => {
      demoConfigSubscribers = demoConfigSubscribers.filter((cb) => cb !== onUpdate);
    };
  }

  const ref = doc(db, 'config', 'app');
  const unsub = onSnapshot(
    ref,
    (snap) => {
      incrementReads(1);
      if (snap.exists()) {
        onUpdate(mergeWithDefaultConfig(snap.data() as Partial<AppConfig>), true);
      } else {
        onUpdate(getDefaultAppConfig(), false);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, 'config/app');
      } catch {
        onUpdate(getDefaultAppConfig(), false);
      }
    }
  );
  return unsub;
}

export async function saveAppConfig(
  newConfig: AppConfig,
  logSummary = 'Updated config/app'
): Promise<void> {
  if (isDemoAutostart()) {
    demoConfig = { ...newConfig, updatedAt: new Date() };
    demoConfigExists = true;
    demoConfigSubscribers.forEach((cb) => cb(demoConfig, true));
    await writeAdminLog('save_config', 'config', 'app', logSummary);
    return;
  }

  const ref = doc(db, 'config', 'app');
  try {
    const payload = {
      ...newConfig,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload, { merge: true });
    await writeAdminLog('save_config', 'config', 'app', logSummary);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'config/app');
  }
}

const KNOWN_LANGUAGES = ['Hindi', 'Bengali', 'English', 'Marathi', 'Tamil', 'Telugu', 'Urdu', 'Gujarati'];

async function safeCount(q: any): Promise<number> {
  try {
    const snap = await getCountFromServer(q);
    incrementReads(1);
    return snap.data().count;
  } catch {
    return 0;
  }
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const midnightIST = getMidnightIST();

  if (isDemoAutostart()) {
    incrementReads(6);
    const byLang: Record<string, number> = {};
    const byGender = { male: 0, female: 0, unspecified: 0 };
    let newToday = 0;
    let activeToday = 0;

    for (const u of demoUsers) {
      const lang = u.language || 'Unspecified';
      byLang[lang] = (byLang[lang] || 0) + 1;
      const g = u.gender === 'male' || u.gender === 'female' ? u.gender : 'unspecified';
      byGender[g]++;
      if (u.createdAt && new Date(u.createdAt) >= midnightIST) newToday++;
      if (u.lastActive && new Date(u.lastActive) >= midnightIST) activeToday++;
    }

    return {
      totalUsers: demoUsers.length,
      newToday,
      activeToday,
      usersByLanguage: byLang,
      usersByGender: byGender,
      pendingStories: demoCharacters.filter((c) => c.status === 'pending').length,
      pendingReports: demoReports.filter((r) => r.status === 'pending').length,
      pendingPayments: demoPayments.filter((p) => p.status === 'pending').length,
    };
  }

  const usersCol = collection(db, 'users');
  const charsCol = collection(db, 'characters');
  const reportsCol = collection(db, 'reports');
  const paymentsCol = collection(db, 'payments');
  const midnightTimestamp = Timestamp.fromDate(midnightIST);

  const [
    totalUsers,
    newToday,
    activeToday,
    maleCount,
    femaleCount,
    unspecifiedCount,
    pendingStories,
    pendingReports,
    pendingPayments,
  ] = await Promise.all([
    safeCount(usersCol),
    safeCount(query(usersCol, where('createdAt', '>=', midnightTimestamp))),
    safeCount(query(usersCol, where('lastActive', '>=', midnightTimestamp))),
    safeCount(query(usersCol, where('gender', '==', 'male'))),
    safeCount(query(usersCol, where('gender', '==', 'female'))),
    safeCount(query(usersCol, where('gender', '==', 'unspecified'))),
    safeCount(query(charsCol, where('status', '==', 'pending'))),
    safeCount(query(reportsCol, where('status', '==', 'pending'))),
    safeCount(query(paymentsCol, where('status', '==', 'pending'))),
  ]);

  const langCountsEntries = await Promise.all(
    KNOWN_LANGUAGES.map(async (lang) => {
      const c = await safeCount(query(usersCol, where('language', '==', lang)));
      return [lang, c] as const;
    })
  );

  const usersByLanguage: Record<string, number> = {};
  let accountedLangUsers = 0;
  for (const [lang, count] of langCountsEntries) {
    if (count > 0) {
      usersByLanguage[lang] = count;
      accountedLangUsers += count;
    }
  }
  if (totalUsers > accountedLangUsers) {
    usersByLanguage['Other'] = totalUsers - accountedLangUsers;
  }

  const accountedGender = maleCount + femaleCount + unspecifiedCount;
  const finalUnspecified =
    totalUsers > accountedGender ? unspecifiedCount + (totalUsers - accountedGender) : unspecifiedCount;

  return {
    totalUsers,
    newToday,
    activeToday,
    usersByLanguage,
    usersByGender: {
      male: maleCount,
      female: femaleCount,
      unspecified: finalUnspecified,
    },
    pendingStories,
    pendingReports,
    pendingPayments,
  };
}

export interface PaginatedResult<T> {
  items: T[];
  lastCursor: any | null;
  hasMore: boolean;
}

export async function fetchUsersPage(
  searchQuery: string,
  cursor: QueryDocumentSnapshot<DocumentData> | number | null = null
): Promise<PaginatedResult<UserDoc>> {
  const cleanSearch = searchQuery.trim();

  if (isDemoAutostart()) {
    const startIdx = typeof cursor === 'number' ? cursor : 0;
    const enrichedDemoUsers = demoUsers.map((u) => {
      const rejCount = demoPayments.filter(
        (p) => (p.uid === u.uid || p.userId === u.uid) && p.status === 'rejected'
      ).length;
      return {
        ...u,
        rejectedPaymentsCount: Math.max(u.rejectedPaymentsCount ?? 0, rejCount),
      };
    });
    const filtered = cleanSearch
      ? enrichedDemoUsers.filter(
          (u) =>
            u.name.toLowerCase().startsWith(cleanSearch.toLowerCase()) ||
            u.email.toLowerCase().startsWith(cleanSearch.toLowerCase()) ||
            u.name.toLowerCase().includes(cleanSearch.toLowerCase()) ||
            u.email.toLowerCase().includes(cleanSearch.toLowerCase())
        )
      : enrichedDemoUsers;
    const slice = filtered.slice(startIdx, startIdx + PAGE_SIZE);
    incrementReads(Math.max(1, slice.length));
    const nextIdx = startIdx + slice.length;
    return {
      items: slice,
      lastCursor: nextIdx < filtered.length ? nextIdx : null,
      hasMore: nextIdx < filtered.length,
    };
  }

  const usersCol = collection(db, 'users');
  try {
    let q;
    if (cleanSearch) {
      const field = cleanSearch.includes('@') ? 'email' : 'name';
      q = cursor
        ? query(
            usersCol,
            where(field, '>=', cleanSearch),
            where(field, '<=', cleanSearch + '\uf8ff'),
            orderBy(field),
            startAfter(cursor),
            limit(PAGE_SIZE)
          )
        : query(
            usersCol,
            where(field, '>=', cleanSearch),
            where(field, '<=', cleanSearch + '\uf8ff'),
            orderBy(field),
            limit(PAGE_SIZE)
          );
    } else {
      q = cursor
        ? query(usersCol, startAfter(cursor), limit(PAGE_SIZE))
        : query(usersCol, limit(PAGE_SIZE));
    }

    const snap = await getDocs(q);
    incrementReads(Math.max(1, snap.docs.length));
    const items: UserDoc[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        name: data.name ?? '',
        email: data.email ?? '',
        avatar: data.avatar ?? '',
        coins: Number(data.coins ?? 0),
        streak: Number(data.streak ?? 0),
        language: data.language ?? 'Unspecified',
        gender: data.gender ?? 'unspecified',
        createdAt: data.createdAt ?? null,
        lastActive: data.lastActive ?? null,
        banned: Boolean(data.banned),
        premiumUntil: data.premiumUntil ?? null,
        soundSettings: data.soundSettings ?? {},
        paymentsBlocked: Boolean(data.paymentsBlocked),
        rejectedPaymentsCount: Number(data.rejectedPaymentsCount ?? 0),
      };
    });

    return {
      items,
      lastCursor: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === PAGE_SIZE,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function updateUserAction(
  uid: string,
  updates: Partial<UserDoc>,
  logAction: string,
  logDetails: string
): Promise<void> {
  if (isDemoAutostart()) {
    demoUsers = demoUsers.map((u) => (u.uid === uid ? { ...u, ...updates } : u));
    await writeAdminLog(logAction, 'user', uid, logDetails);
    return;
  }

  try {
    await updateDoc(doc(db, 'users', uid), updates as Record<string, any>);
    await writeAdminLog(logAction, 'user', uid, logDetails);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function deleteUserRecord(uid: string, oldStateSummary: string): Promise<void> {
  const details = `Deleted user ${uid}: old=${oldStateSummary} -> new=deleted`;
  if (isDemoAutostart()) {
    demoUsers = demoUsers.filter((u) => u.uid !== uid);
    await writeAdminLog('delete_user', 'user', uid, details);
    return;
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
    await writeAdminLog('delete_user', 'user', uid, details);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

export type StoryTabFilter = 'pending' | 'approved' | 'rejected' | 'hidden';

export async function fetchStoriesPage(
  filter: StoryTabFilter,
  cursor: QueryDocumentSnapshot<DocumentData> | number | null = null
): Promise<PaginatedResult<CharacterDoc>> {
  if (isDemoAutostart()) {
    const startIdx = typeof cursor === 'number' ? cursor : 0;
    const filtered = demoCharacters.filter((c) => {
      if (filter === 'hidden') return Boolean(c.hidden);
      return c.status === filter && !c.hidden;
    });
    const slice = filtered.slice(startIdx, startIdx + PAGE_SIZE);
    incrementReads(Math.max(1, slice.length));
    const nextIdx = startIdx + slice.length;
    return {
      items: slice,
      lastCursor: nextIdx < filtered.length ? nextIdx : null,
      hasMore: nextIdx < filtered.length,
    };
  }

  const charsCol = collection(db, 'characters');
  try {
    const constraint =
      filter === 'hidden' ? where('hidden', '==', true) : where('status', '==', filter);
    const q = cursor
      ? query(charsCol, constraint, startAfter(cursor), limit(PAGE_SIZE))
      : query(charsCol, constraint, limit(PAGE_SIZE));

    const snap = await getDocs(q);
    incrementReads(Math.max(1, snap.docs.length));
    const items: CharacterDoc[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: data.title ?? '',
        displayName: data.displayName ?? '',
        genre: data.genre ?? '',
        language: data.language ?? '',
        audience: (data.audience as AudienceType) ?? 'both',
        status: (data.status as ContentStatus) ?? 'pending',
        hidden: Boolean(data.hidden),
        featured: Boolean(data.featured),
        top50: Boolean(data.top50),
        creatorUid: data.creatorUid ?? '',
        ownerId: data.ownerId ?? '',
        rejectReason: data.rejectReason ?? '',
        createdAt: data.createdAt ?? null,
      };
    });

    return {
      items,
      lastCursor: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === PAGE_SIZE,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'characters');
  }
}

export async function updateStoryAction(
  id: string,
  updates: Partial<CharacterDoc>,
  logAction: string,
  logDetails: string
): Promise<void> {
  if (isDemoAutostart()) {
    demoCharacters = demoCharacters.map((c) => (c.id === id ? { ...c, ...updates } : c));
    await writeAdminLog(logAction, 'character', id, logDetails);
    return;
  }

  try {
    await updateDoc(doc(db, 'characters', id), updates as Record<string, any>);
    await writeAdminLog(logAction, 'character', id, logDetails);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `characters/${id}`);
  }
}

export async function deleteStoryRecord(id: string, oldStateSummary: string): Promise<void> {
  const details = `Deleted story ${id}: old=${oldStateSummary} -> new=deleted`;
  if (isDemoAutostart()) {
    demoCharacters = demoCharacters.filter((c) => c.id !== id);
    await writeAdminLog('delete_story', 'character', id, details);
    return;
  }

  try {
    await deleteDoc(doc(db, 'characters', id));
    await writeAdminLog('delete_story', 'character', id, details);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `characters/${id}`);
  }
}

// Per-session user & payment stats cache to keep reads low
const userBasicCache = new Map<string, { name: string; email: string }>();

async function enrichPaymentDocs(items: PaymentDoc[]): Promise<PaymentDoc[]> {
  if (isDemoAutostart()) {
    return items.map((p) => {
      const targetUid = p.uid || p.userId;
      const u = demoUsers.find((usr) => usr.uid === targetUid);
      const userPayList = demoPayments.filter(
        (dp) => (dp.uid || dp.userId) === targetUid
      );
      return {
        ...p,
        userName: p.userName || u?.name || 'Unknown User',
        userEmail: p.userEmail || u?.email || '—',
        paymentCode: p.paymentCode || '—',
        senderName: p.senderName || u?.name || '—',
        userApprovedCount: userPayList.filter((dp) => dp.status === 'approved').length,
        userRejectedCount: userPayList.filter((dp) => dp.status === 'rejected').length,
        userPendingCount: userPayList.filter((dp) => dp.status === 'pending').length,
      };
    });
  }

  const payCol = collection(db, 'payments');
  const uniqueUids = Array.from(
    new Set(items.map((p) => p.uid || p.userId).filter(Boolean))
  );

  const userHistoryStats = new Map<
    string,
    { approved: number; rejected: number; pending: number }
  >();

  await Promise.all(
    uniqueUids.map(async (uid) => {
      if (!userBasicCache.has(uid)) {
        try {
          const uSnap = await getDoc(doc(db, 'users', uid));
          incrementReads(1);
          if (uSnap.exists()) {
            const ud = uSnap.data();
            userBasicCache.set(uid, {
              name: ud.name ?? 'Unknown User',
              email: ud.email ?? '—',
            });
          }
        } catch {
          // ignore
        }
      }

      const [approved, rejected, pending] = await Promise.all([
        safeCount(query(payCol, where('uid', '==', uid), where('status', '==', 'approved'))),
        safeCount(query(payCol, where('uid', '==', uid), where('status', '==', 'rejected'))),
        safeCount(query(payCol, where('uid', '==', uid), where('status', '==', 'pending'))),
      ]);
      userHistoryStats.set(uid, { approved, rejected, pending });
    })
  );

  return items.map((p) => {
    const uid = p.uid || p.userId;
    const cachedUser = userBasicCache.get(uid);
    const stats = userHistoryStats.get(uid);
    return {
      ...p,
      userName: p.userName || cachedUser?.name || uid || 'Unknown User',
      userEmail: p.userEmail || cachedUser?.email || '—',
      paymentCode: p.paymentCode || '—',
      senderName: p.senderName || p.userName || cachedUser?.name || '—',
      userApprovedCount: stats?.approved ?? 0,
      userRejectedCount: stats?.rejected ?? 0,
      userPendingCount: stats?.pending ?? 0,
    };
  });
}

function mapRawPaymentDoc(id: string, data: DocumentData): PaymentDoc {
  return {
    utr: id,
    uid: data.uid ?? data.userId ?? '',
    userId: data.userId ?? data.uid ?? '',
    userName: data.userName ?? '',
    userEmail: data.userEmail ?? '',
    planId: data.planId ?? '',
    planName: data.planName ?? '',
    amountInr: Number(data.amountInr ?? 0),
    paymentCode: data.paymentCode ?? data.code ?? '',
    senderName: data.senderName ?? data.typedName ?? data.payerName ?? '',
    status: (data.status as ContentStatus) ?? 'pending',
    createdAt: data.createdAt ?? null,
    reviewedAt: data.reviewedAt ?? null,
    reviewedBy: data.reviewedBy ?? '',
    note: data.note ?? '',
    refunded: Boolean(data.refunded),
    refundedAt: data.refundedAt ?? null,
    refundNote: data.refundNote ?? '',
    grantedDays: typeof data.grantedDays === 'number' ? data.grantedDays : undefined,
  };
}

export async function fetchPaymentsPage(
  statusFilter: ContentStatus,
  searchQuery = '',
  cursor: QueryDocumentSnapshot<DocumentData> | number | null = null
): Promise<PaginatedResult<PaymentDoc>> {
  const cleanSearch = searchQuery.trim();

  if (isDemoAutostart()) {
    const startIdx = typeof cursor === 'number' ? cursor : 0;
    const filtered = demoPayments.filter((p) => {
      if (cleanSearch) {
        const qLower = cleanSearch.toLowerCase();
        return (
          p.utr.toLowerCase().includes(qLower) ||
          (p.paymentCode || '').toLowerCase().includes(qLower)
        );
      }
      return p.status === statusFilter;
    });
    const slice = filtered.slice(startIdx, startIdx + PAGE_SIZE);
    incrementReads(Math.max(1, slice.length));
    const enriched = await enrichPaymentDocs(slice);
    const nextIdx = startIdx + slice.length;
    return {
      items: enriched,
      lastCursor: nextIdx < filtered.length ? nextIdx : null,
      hasMore: nextIdx < filtered.length,
    };
  }

  const payCol = collection(db, 'payments');
  try {
    if (cleanSearch) {
      // Search by 12-digit UTR document ID or paymentCode
      if (/^\d+$/.test(cleanSearch)) {
        const utrSnap = await getDoc(doc(db, 'payments', cleanSearch));
        incrementReads(1);
        if (utrSnap.exists()) {
          const item = mapRawPaymentDoc(utrSnap.id, utrSnap.data());
          const enriched = await enrichPaymentDocs([item]);
          return { items: enriched, lastCursor: null, hasMore: false };
        }
      }
      const codeQuery = query(
        payCol,
        where('paymentCode', '>=', cleanSearch),
        where('paymentCode', '<=', cleanSearch + '\uf8ff'),
        limit(PAGE_SIZE)
      );
      const snap = await getDocs(codeQuery);
      incrementReads(Math.max(1, snap.docs.length));
      const rawItems = snap.docs.map((d) => mapRawPaymentDoc(d.id, d.data()));
      const enriched = await enrichPaymentDocs(rawItems);
      return {
        items: enriched,
        lastCursor: null,
        hasMore: false,
      };
    }

    const q = cursor
      ? query(payCol, where('status', '==', statusFilter), startAfter(cursor), limit(PAGE_SIZE))
      : query(payCol, where('status', '==', statusFilter), limit(PAGE_SIZE));

    const snap = await getDocs(q);
    incrementReads(Math.max(1, snap.docs.length));
    const rawItems = snap.docs.map((d) => mapRawPaymentDoc(d.id, d.data()));
    const items = await enrichPaymentDocs(rawItems);

    return {
      items,
      lastCursor: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === PAGE_SIZE,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payments');
  }
}

export async function fetchPaymentSummaryStats(): Promise<PaymentSummaryStats> {
  const midnightIST = getMidnightIST();
  const monthStartIST = getStartOfMonthIST();

  if (isDemoAutostart()) {
    incrementReads(3);
    let todayApprovedInr = 0;
    let monthApprovedInr = 0;
    let pendingCount = 0;

    for (const p of demoPayments) {
      if (p.status === 'pending') {
        pendingCount++;
      } else if (p.status === 'approved' && !p.refunded) {
        const dt = toDateSafe(p.reviewedAt || p.createdAt);
        if (dt && dt >= monthStartIST) {
          monthApprovedInr += p.amountInr;
        }
        if (dt && dt >= midnightIST) {
          todayApprovedInr += p.amountInr;
        }
      }
    }

    return { todayApprovedInr, monthApprovedInr, pendingCount };
  }

  const payCol = collection(db, 'payments');
  try {
    const pendingCount = await safeCount(query(payCol, where('status', '==', 'pending')));
    const monthSnap = await getDocs(
      query(
        payCol,
        where('status', '==', 'approved'),
        where('reviewedAt', '>=', Timestamp.fromDate(monthStartIST)),
        limit(200)
      )
    );
    incrementReads(Math.max(1, monthSnap.docs.length));

    let todayApprovedInr = 0;
    let monthApprovedInr = 0;

    for (const d of monthSnap.docs) {
      const data = d.data();
      if (data.refunded) continue;
      const amt = Number(data.amountInr ?? 0);
      monthApprovedInr += amt;
      const revDate = toDateSafe(data.reviewedAt || data.createdAt);
      if (revDate && revDate >= midnightIST) {
        todayApprovedInr += amt;
      }
    }

    return { todayApprovedInr, monthApprovedInr, pendingCount };
  } catch {
    return { todayApprovedInr: 0, monthApprovedInr: 0, pendingCount: 0 };
  }
}

/**
 * Atomic payment approval using a single Firestore transaction:
 * 1. Verifies payment is still "pending"
 * 2. Sets payment status to "approved" with reviewedAt (serverTimestamp), reviewedBy (admin uid), and optional note
 * 3. Sets user's premiumUntil to the later of (current premiumUntil, now) + config plan days
 * 4. Writes one logs entry (action "payment_approved", UTR, user, days)
 */
export async function approvePaymentUtr(
  payment: PaymentDoc,
  planDaysFromConfig: number,
  optionalNote = ''
): Promise<void> {
  if (!canApprovePayment(payment)) {
    throw new Error('This 12-digit UTR has already been approved or is invalid.');
  }

  const validDays = Math.max(1, Math.floor(Number(planDaysFromConfig) || 30));
  const targetUid = payment.uid || payment.userId;
  const adminUid = auth.currentUser?.uid || 'admin_owner';
  const cleanNote = optionalNote.trim();

  if (isDemoAutostart()) {
    const existing = demoPayments.find((p) => p.utr === payment.utr);
    if (!existing || existing.status !== 'pending') {
      throw new Error('Payment is no longer pending and can only be approved once.');
    }

    const userRecord = demoUsers.find((u) => u.uid === targetUid);
    const nextPremiumUntil = calculateExtendedPremiumUntil(
      userRecord?.premiumUntil ?? null,
      validDays
    );

    demoPayments = demoPayments.map((p) =>
      p.utr === payment.utr
        ? {
            ...p,
            status: 'approved',
            reviewedAt: new Date(),
            reviewedBy: adminUid,
            grantedDays: validDays,
            ...(cleanNote ? { note: cleanNote } : {}),
          }
        : p
    );

    if (targetUid) {
      demoUsers = demoUsers.map((u) =>
        u.uid === targetUid ? { ...u, premiumUntil: nextPremiumUntil } : u
      );
    }

    await writeAdminLog(
      'payment_approved',
      'payment',
      payment.utr,
      `UTR ${payment.utr} approved for user ${targetUid} (+${validDays} days)${
        cleanNote ? ` · Note: ${cleanNote}` : ''
      }`
    );
    return;
  }

  const payRef = doc(db, 'payments', payment.utr);
  const userRef = targetUid ? doc(db, 'users', targetUid) : null;
  const logRef = doc(collection(db, 'logs'));

  try {
    await runTransaction(db, async (tx) => {
      const paySnap = await tx.get(payRef);
      incrementReads(1);
      if (!paySnap.exists() || paySnap.data()?.status !== 'pending') {
        throw new Error('This payment is no longer pending and can only be approved once.');
      }

      let currentPremiumUntil: any = null;
      if (userRef) {
        const userSnap = await tx.get(userRef);
        incrementReads(1);
        if (userSnap.exists()) {
          currentPremiumUntil = userSnap.data()?.premiumUntil ?? null;
        }
      }

      const nextPremiumUntilDate = calculateExtendedPremiumUntil(
        currentPremiumUntil,
        validDays
      );

      tx.update(payRef, {
        status: 'approved',
        reviewedAt: serverTimestamp(),
        reviewedBy: adminUid,
        grantedDays: validDays,
        ...(cleanNote ? { note: cleanNote } : {}),
      });

      if (userRef) {
        tx.set(
          userRef,
          {
            premiumUntil: Timestamp.fromDate(nextPremiumUntilDate),
          },
          { merge: true }
        );
      }

      tx.set(logRef, {
        action: 'payment_approved',
        targetType: 'payment',
        targetId: payment.utr,
        details: `UTR ${payment.utr} approved for user ${targetUid} (+${validDays} days)${
          cleanNote ? ` · Note: ${cleanNote}` : ''
        }`,
        at: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('approved once')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.utr}`);
  }
}

export async function rejectPaymentUtr(payment: PaymentDoc, note: string): Promise<void> {
  const adminUid = auth.currentUser?.uid || 'admin_owner';
  const targetUid = payment.uid || payment.userId;

  if (isDemoAutostart()) {
    demoPayments = demoPayments.map((p) =>
      p.utr === payment.utr
        ? { ...p, status: 'rejected', reviewedAt: new Date(), reviewedBy: adminUid, note }
        : p
    );
    if (targetUid) {
      demoUsers = demoUsers.map((u) =>
        u.uid === targetUid
          ? { ...u, rejectedPaymentsCount: (u.rejectedPaymentsCount ?? 0) + 1 }
          : u
      );
    }
    await writeAdminLog(
      'payment_rejected',
      'payment',
      payment.utr,
      `Rejected UTR ${payment.utr} for user ${targetUid}: ${note}`
    );
    return;
  }

  const payRef = doc(db, 'payments', payment.utr);
  const userRef = targetUid ? doc(db, 'users', targetUid) : null;
  const logRef = doc(collection(db, 'logs'));

  try {
    await runTransaction(db, async (tx) => {
      let nextRejectedCount = 1;
      if (userRef) {
        const uSnap = await tx.get(userRef);
        incrementReads(1);
        if (uSnap.exists()) {
          nextRejectedCount = Number(uSnap.data()?.rejectedPaymentsCount ?? 0) + 1;
        }
      }

      tx.update(payRef, {
        status: 'rejected',
        reviewedAt: serverTimestamp(),
        reviewedBy: adminUid,
        note,
      });

      if (userRef) {
        tx.set(userRef, { rejectedPaymentsCount: nextRejectedCount }, { merge: true });
      }

      tx.set(logRef, {
        action: 'payment_rejected',
        targetType: 'payment',
        targetId: payment.utr,
        details: `Rejected UTR ${payment.utr} for user ${targetUid}: ${note}`,
        at: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.utr}`);
  }
}

export async function markPaymentRefunded(
  payment: PaymentDoc,
  refundNote: string,
  removePremiumDays: boolean,
  planDaysFromConfig: number
): Promise<void> {
  const daysGiven = payment.grantedDays || planDaysFromConfig || 30;
  const targetUid = payment.uid || payment.userId;

  if (isDemoAutostart()) {
    demoPayments = demoPayments.map((p) =>
      p.utr === payment.utr
        ? {
            ...p,
            refunded: true,
            refundedAt: new Date(),
            refundNote,
            note: refundNote,
          }
        : p
    );

    if (removePremiumDays && targetUid) {
      demoUsers = demoUsers.map((u) => {
        if (u.uid !== targetUid) return u;
        return {
          ...u,
          premiumUntil: calculateRefundedPremiumUntil(u.premiumUntil, daysGiven),
        };
      });
    }

    await writeAdminLog(
      'payment_refund_noted',
      'payment',
      payment.utr,
      `Refund noted on UTR ${payment.utr} for user ${targetUid} (${
        removePremiumDays ? `removed ${daysGiven} premium days` : 'kept premium days'
      }): ${refundNote}`
    );
    return;
  }

  const payRef = doc(db, 'payments', payment.utr);
  const userRef = targetUid ? doc(db, 'users', targetUid) : null;
  const logRef = doc(collection(db, 'logs'));

  try {
    await runTransaction(db, async (tx) => {
      let nextPremiumUntil: Date | null = null;
      if (removePremiumDays && userRef) {
        const uSnap = await tx.get(userRef);
        incrementReads(1);
        if (uSnap.exists()) {
          nextPremiumUntil = calculateRefundedPremiumUntil(
            uSnap.data()?.premiumUntil ?? null,
            daysGiven
          );
        }
      }

      tx.update(payRef, {
        refunded: true,
        refundedAt: serverTimestamp(),
        refundNote,
        note: refundNote,
      });

      if (removePremiumDays && userRef) {
        tx.set(
          userRef,
          {
            premiumUntil: nextPremiumUntil ? Timestamp.fromDate(nextPremiumUntil) : null,
          },
          { merge: true }
        );
      }

      tx.set(logRef, {
        action: 'payment_refund_noted',
        targetType: 'payment',
        targetId: payment.utr,
        details: `Refund noted on UTR ${payment.utr} for user ${targetUid} (${
          removePremiumDays ? `removed ${daysGiven} premium days` : 'kept premium days'
        }): ${refundNote}`,
        at: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.utr}`);
  }
}

export async function fetchAllPaymentsInPagesOf200(
  onPageProgress?: (loadedCount: number, pagesFetched: number) => void
): Promise<PaymentDoc[]> {
  if (isDemoAutostart()) {
    incrementReads(demoPayments.length);
    onPageProgress?.(demoPayments.length, 1);
    await writeAdminLog(
      'export_payments_csv',
      'payment',
      'all',
      `Exported ${demoPayments.length} payments as CSV`
    );
    return [...demoPayments];
  }

  const all: PaymentDoc[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  let pages = 0;
  const payCol = collection(db, 'payments');

  try {
    while (true) {
      const q: any = cursor
        ? query(payCol, startAfter(cursor), limit(EXPORT_PAGE_SIZE))
        : query(payCol, limit(EXPORT_PAGE_SIZE));
      const snap: any = await getDocs(q);
      incrementReads(Math.max(1, snap.docs.length));
      pages++;

      for (const d of snap.docs) {
        all.push(mapRawPaymentDoc(d.id, d.data()));
      }

      onPageProgress?.(all.length, pages);

      if (snap.docs.length < EXPORT_PAGE_SIZE) {
        break;
      }
      cursor = snap.docs[snap.docs.length - 1];
    }

    await writeAdminLog(
      'export_payments_csv',
      'payment',
      'all',
      `Exported ${all.length} payments in ${pages} page(s) of 200`
    );
    return all;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payments');
  }
}

export async function fetchReportsPage(
  statusFilter: ReportStatus,
  cursor: QueryDocumentSnapshot<DocumentData> | number | null = null
): Promise<PaginatedResult<ReportDoc>> {
  if (isDemoAutostart()) {
    const startIdx = typeof cursor === 'number' ? cursor : 0;
    const filtered = demoReports.filter((r) => r.status === statusFilter);
    const slice = filtered.slice(startIdx, startIdx + PAGE_SIZE);
    incrementReads(Math.max(1, slice.length));
    const nextIdx = startIdx + slice.length;
    return {
      items: slice,
      lastCursor: nextIdx < filtered.length ? nextIdx : null,
      hasMore: nextIdx < filtered.length,
    };
  }

  const repCol = collection(db, 'reports');
  try {
    const q = cursor
      ? query(repCol, where('status', '==', statusFilter), startAfter(cursor), limit(PAGE_SIZE))
      : query(repCol, where('status', '==', statusFilter), limit(PAGE_SIZE));

    const snap = await getDocs(q);
    incrementReads(Math.max(1, snap.docs.length));
    const items: ReportDoc[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        reporterUid: data.reporterUid ?? '',
        targetType: data.targetType ?? 'story',
        targetId: data.targetId ?? '',
        reason: data.reason ?? '',
        status: data.status ?? 'pending',
        createdAt: data.createdAt ?? null,
      };
    });

    return {
      items,
      lastCursor: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === PAGE_SIZE,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function resolveReportItem(report: ReportDoc): Promise<void> {
  if (isDemoAutostart()) {
    demoReports = demoReports.map((r) => (r.id === report.id ? { ...r, status: 'resolved' } : r));
    await writeAdminLog('resolve_report', 'report', report.id, `Resolved report on ${report.targetType} ${report.targetId}`);
    return;
  }

  try {
    await updateDoc(doc(db, 'reports', report.id), { status: 'resolved' });
    await writeAdminLog('resolve_report', 'report', report.id, `Resolved report on ${report.targetType} ${report.targetId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
  }
}

export async function hideReportedStory(report: ReportDoc): Promise<void> {
  if (isDemoAutostart()) {
    demoCharacters = demoCharacters.map((c) =>
      c.id === report.targetId ? { ...c, hidden: true } : c
    );
    demoReports = demoReports.map((r) => (r.id === report.id ? { ...r, status: 'resolved' } : r));
    await writeAdminLog(
      'hide_reported_story',
      'character',
      report.targetId,
      `Hidden story ${report.targetId} from report ${report.id}`
    );
    return;
  }

  try {
    await updateDoc(doc(db, 'characters', report.targetId), { hidden: true });
    await updateDoc(doc(db, 'reports', report.id), { status: 'resolved' });
    await writeAdminLog(
      'hide_reported_story',
      'character',
      report.targetId,
      `Hidden story ${report.targetId} from report ${report.id}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `characters/${report.targetId}`);
  }
}

export async function banReportedStoryOwner(report: ReportDoc): Promise<void> {
  if (isDemoAutostart()) {
    const targetChar = demoCharacters.find((c) => c.id === report.targetId);
    const ownerUid = targetChar?.ownerId || targetChar?.creatorUid || report.targetId;
    demoUsers = demoUsers.map((u) => (u.uid === ownerUid ? { ...u, banned: true } : u));
    demoReports = demoReports.map((r) => (r.id === report.id ? { ...r, status: 'resolved' } : r));
    await writeAdminLog(
      'ban_story_owner',
      'user',
      ownerUid,
      `Banned story owner ${ownerUid} from report ${report.id}`
    );
    return;
  }

  try {
    const charSnap = await getDoc(doc(db, 'characters', report.targetId));
    incrementReads(1);
    const charData = charSnap.exists() ? charSnap.data() : null;
    const ownerUid = charData?.ownerId || charData?.creatorUid;
    if (!ownerUid) {
      throw new Error('Owner UID not found on target story.');
    }
    await updateDoc(doc(db, 'users', ownerUid), { banned: true });
    await updateDoc(doc(db, 'reports', report.id), { status: 'resolved' });
    await writeAdminLog(
      'ban_story_owner',
      'user',
      ownerUid,
      `Banned story owner ${ownerUid} from report ${report.id}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
  }
}

export async function fetchLatestLogs(): Promise<LogDoc[]> {
  if (isDemoAutostart()) {
    incrementReads(Math.max(1, demoLogs.length));
    return demoLogs.slice(0, 50);
  }

  try {
    const q = query(collection(db, 'logs'), orderBy('at', 'desc'), limit(50));
    const snap = await getDocs(q);
    incrementReads(Math.max(1, snap.docs.length));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        action: data.action ?? '',
        targetType: data.targetType ?? '',
        targetId: data.targetId ?? '',
        details: data.details ?? '',
        at: data.at ?? null,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'logs');
  }
}

export async function fetchLastAdminSignIns(): Promise<LogDoc[]> {
  if (isDemoAutostart()) {
    incrementReads(1);
    const signIns = demoLogs.filter((l) => l.action === 'admin_signin');
    return (signIns.length > 0 ? signIns : demoLogs).slice(0, 10);
  }

  try {
    const q = query(
      collection(db, 'logs'),
      where('action', '==', 'admin_signin'),
      limit(10)
    );
    const snap = await getDocs(q);
    incrementReads(Math.max(1, snap.docs.length));
    const items = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        action: data.action ?? 'admin_signin',
        targetType: data.targetType ?? 'session',
        targetId: data.targetId ?? '',
        details: data.details ?? '',
        at: data.at ?? null,
      };
    });
    items.sort((a, b) => {
      const da = toDateSafe(a.at)?.getTime() ?? 0;
      const dbTime = toDateSafe(b.at)?.getTime() ?? 0;
      return dbTime - da;
    });
    return items.slice(0, 10);
  } catch {
    return [];
  }
}

export async function fetchAllUsersInPagesOf200(
  onPageProgress?: (loadedCount: number, pagesFetched: number) => void
): Promise<UserDoc[]> {
  if (isDemoAutostart()) {
    incrementReads(demoUsers.length);
    onPageProgress?.(demoUsers.length, 1);
    await writeAdminLog('export_users_csv', 'user', 'all', `Exported ${demoUsers.length} users as CSV`);
    return [...demoUsers];
  }

  const all: UserDoc[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  let pages = 0;
  const usersCol = collection(db, 'users');

  try {
    while (true) {
      const q: any = cursor
        ? query(usersCol, startAfter(cursor), limit(EXPORT_PAGE_SIZE))
        : query(usersCol, limit(EXPORT_PAGE_SIZE));
      const snap: any = await getDocs(q);
      incrementReads(Math.max(1, snap.docs.length));
      pages++;

      for (const d of snap.docs) {
        const data = d.data();
        all.push({
          uid: d.id,
          name: data.name ?? '',
          email: data.email ?? '',
          coins: Number(data.coins ?? 0),
          streak: Number(data.streak ?? 0),
          language: data.language ?? '',
          gender: data.gender ?? 'unspecified',
          createdAt: data.createdAt ?? null,
          lastActive: data.lastActive ?? null,
          banned: Boolean(data.banned),
          premiumUntil: data.premiumUntil ?? null,
        });
      }

      onPageProgress?.(all.length, pages);

      if (snap.docs.length < EXPORT_PAGE_SIZE) {
        break;
      }
      cursor = snap.docs[snap.docs.length - 1];
    }

    await writeAdminLog('export_users_csv', 'user', 'all', `Exported ${all.length} users in ${pages} page(s) of 200`);
    return all;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}
