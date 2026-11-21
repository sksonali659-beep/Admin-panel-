import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDefaultAppConfig,
  applyPanicMode,
  getMidnightIST,
  getStartOfMonthIST,
  calculatePremiumUntilFromNow,
  calculateExtendedPremiumUntil,
  calculateRefundedPremiumUntil,
  canApprovePayment,
  areAllFourChecksTicked,
  isValidUtr,
  formatAuthError,
  buildUsersCsv,
  buildPaymentsCsv,
  maskEmailInList,
  escapeCsvCell,
} from './adminLogic';
import { PaymentDoc, UserDoc } from '../types';

test('getDefaultAppConfig matches required defaults including payeeName', () => {
  const cfg = getDefaultAppConfig();
  assert.equal(cfg.subscriptionMode, false);
  assert.equal(cfg.inviteMode, false);
  assert.equal(cfg.money.payeeName, '');
  assert.equal(cfg.limits.aiDailyLimit, 60);
  assert.equal(cfg.rewards.startingCoins, 500);
  assert.deepEqual(cfg.rewards.streak, [20, 30, 40, 50, 60, 70, 100]);
  assert.equal(cfg.features.imageGeneration, true);
  assert.equal(cfg.features.natok, true);
  assert.equal(cfg.features.autoStory, true);
});

test('applyPanicMode disables imageGeneration, natok, and autoStory', () => {
  const cfg = getDefaultAppConfig();
  const panicked = applyPanicMode(cfg);
  assert.equal(panicked.features.imageGeneration, false);
  assert.equal(panicked.features.natok, false);
  assert.equal(panicked.features.autoStory, false);
  assert.equal(panicked.features.chat, true);
  assert.equal(panicked.features.voice, true);
});

test('getMidnightIST and getStartOfMonthIST compute IST boundaries', () => {
  const sample = new Date('2026-11-18T10:00:00.000Z');
  const midnight = getMidnightIST(sample);
  assert.equal(midnight.toISOString(), '2026-11-17T18:30:00.000Z');
  const monthStart = getStartOfMonthIST(sample);
  assert.equal(monthStart.toISOString(), '2026-10-31T18:30:00.000Z');
});

test('UTR validation, single-approval guard, and 4 verification checks', () => {
  assert.equal(isValidUtr('412345678901'), true);
  assert.equal(isValidUtr('12345'), false);
  assert.equal(canApprovePayment({ utr: '412345678901', status: 'pending' }), true);
  assert.equal(canApprovePayment({ utr: '412345678901', status: 'approved' }), false);

  assert.equal(
    areAllFourChecksTicked({
      utrMatches: true,
      amountMatches: true,
      noteShowsCode: true,
      senderNameRight: false,
    }),
    false
  );
  assert.equal(
    areAllFourChecksTicked({
      utrMatches: true,
      amountMatches: true,
      noteShowsCode: true,
      senderNameRight: true,
    }),
    true
  );
});

test('calculateExtendedPremiumUntil uses later of (currentPremiumUntil, now) + config days', () => {
  const now = new Date('2026-11-18T00:00:00.000Z');
  const futureExisting = new Date('2026-11-28T00:00:00.000Z');
  const pastExisting = new Date('2026-11-01T00:00:00.000Z');

  // When current premium is in the future, extends from futureExisting
  const extendedFromFuture = calculateExtendedPremiumUntil(futureExisting, 30, now);
  assert.equal(extendedFromFuture.toISOString(), '2026-12-28T00:00:00.000Z');

  // When current premium is in the past or null, extends from now
  const extendedFromPast = calculateExtendedPremiumUntil(pastExisting, 30, now);
  assert.equal(extendedFromPast.toISOString(), '2026-12-18T00:00:00.000Z');
});

test('calculateRefundedPremiumUntil subtracts granted days accurately', () => {
  const now = new Date('2026-11-18T00:00:00.000Z');
  const currentUntil = new Date('2026-12-28T00:00:00.000Z');
  const afterRefund30 = calculateRefundedPremiumUntil(currentUntil, 30, now);
  assert.equal(afterRefund30?.toISOString(), '2026-11-28T00:00:00.000Z');

  const afterRefund50 = calculateRefundedPremiumUntil(currentUntil, 50, now);
  assert.equal(afterRefund50, null);
});

test('calculatePremiumUntilFromNow adds exact plan days', () => {
  const now = new Date('2026-11-18T00:00:00.000Z');
  const res = calculatePremiumUntilFromNow(30, now);
  assert.equal(res.toISOString(), '2026-12-18T00:00:00.000Z');
});

test('formatAuthError returns short code and one-line action', () => {
  const err = formatAuthError({ code: 'auth/unauthorized-domain' });
  assert.equal(err.code, 'auth/unauthorized-domain');
  assert.ok(err.instruction.length > 10);
});

test('maskEmailInList shows first 2 letters and domain', () => {
  assert.equal(maskEmailInList('aarav.verma@example.in'), 'aa***@example.in');
  assert.equal(maskEmailInList('a@domain.com'), 'a***@domain.com');
  assert.equal(maskEmailInList(''), '—');
});

test('escapeCsvCell prefixes =, +, -, @ with a single quote and buildUsersCsv / buildPaymentsCsv output exact columns', () => {
  assert.equal(escapeCsvCell('=cmd|"/c calc"!A0'), "'=cmd|\"/c calc\"!A0\"".startsWith("'") ? `"'=cmd|""/c calc""!A0"` : '');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+919876543210'), "'+919876543210");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@admin'), "'@admin");

  const sampleUsers: UserDoc[] = [
    {
      uid: 'u1',
      name: '=Aarav, Sharma',
      email: 'aarav@example.com',
      coins: 500,
      streak: 3,
      language: 'Hindi',
      gender: 'male',
      createdAt: new Date('2026-11-18T06:30:00.000Z'),
      lastActive: new Date('2026-11-18T07:30:00.000Z'),
      banned: false,
      premiumUntil: null,
    },
  ];
  const csv = buildUsersCsv(sampleUsers);
  const lines = csv.split('\n');
  assert.equal(
    lines[0],
    'name,email,language,gender,createdAt,lastActive,banned,premiumUntil'
  );
  assert.ok(lines[1].startsWith('"\'=Aarav, Sharma",aarav@example.com,Hindi,male,'));

  const samplePayments: PaymentDoc[] = [
    {
      utr: '432198765432',
      uid: 'usr_101',
      userId: 'usr_101',
      userEmail: 'aarav@example.com',
      planId: 'monthly_plus',
      planName: '+Kahani Plus Monthly',
      amountInr: 149,
      status: 'approved',
      createdAt: new Date('2026-11-18T06:30:00.000Z'),
      reviewedAt: new Date('2026-11-18T07:00:00.000Z'),
    },
  ];
  const payCsv = buildPaymentsCsv(samplePayments);
  const payLines = payCsv.split('\n');
  assert.equal(payLines[0], 'UTR,user,plan,amount,status,createdAt,reviewedAt');
  assert.ok(payLines[1].startsWith("432198765432,aarav@example.com,'+Kahani Plus Monthly,149,approved,"));
});
