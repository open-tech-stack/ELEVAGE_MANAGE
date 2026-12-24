import { describe, expect, it } from 'vitest';
import { AuthEvents } from '@elevage/contracts';
import { PhoneNumber } from '@elevage/common';
import { User } from './user.entity';

const rules = { defaultCountryCode: '226', nationalLength: 8 };
const policy = { maxAttempts: 5, lockMinutes: 15, codeLength: 6, accessTtlSeconds: 900, refreshTtlDays: 30 };
const t0 = new Date('2026-12-24T10:00:00Z');
const newUser = () => User.register({ id: 'u1', name: ' Adama ', phone: '+22670000001', codeHash: 'h', now: t0 });

describe('PhoneNumber', () => {
  it.each([['70000001'], ['70 00 00 01'], ['+226 70-00-00-01'], ['00226 70000001']])('normalise %s', (raw) => {
    expect(PhoneNumber.parse(raw, rules).value).toBe('+22670000001');
  });
  it.each([[''], ['1234'], ['abcdefgh'], ['+0123456789'], ['700000011']])('refuse %s', (raw) => {
    expect(() => PhoneNumber.parse(raw, rules)).toThrow();
  });
  it('suit les règles configurées (autre pays)', () => {
    expect(PhoneNumber.parse('0612345678', { defaultCountryCode: '33', nationalLength: 10 }).value).toBe('+330612345678');
  });
});

describe('User', () => {
  it('enregistre un fait « inscrit » à la création', () => {
    const u = newUser();
    expect(u.name).toBe('Adama');
    expect(u.pullFacts().map((f) => f.type)).toEqual([AuthEvents.UserRegistered]);
    expect(u.pullFacts()).toEqual([]);
  });

  it('compte les essais puis verrouille 15 minutes et signale le compte', () => {
    const u = newUser(); u.pullFacts();
    for (let i = 1; i < 5; i++) expect(u.registerFailure(t0, policy)).toEqual({ locked: false, attemptsLeft: 5 - i });
    const last = u.registerFailure(t0, policy);
    expect(last).toMatchObject({ locked: true });
    expect(u.isLocked(new Date(t0.getTime() + 14 * 60_000))).toBe(true);
    expect(u.isLocked(new Date(t0.getTime() + 15 * 60_000))).toBe(false);
    expect(u.snapshot.suspicious).toBe(true);
    expect(u.snapshot.failedAttempts).toBe(0);
  });

  it('une connexion réussie remet les compteurs à zéro', () => {
    const u = newUser(); u.registerFailure(t0, policy); u.registerFailure(t0, policy);
    u.registerSuccess(t0, '1.2.3.4');
    expect(u.snapshot.failedAttempts).toBe(0);
    expect(u.snapshot.lastLoginAt).toEqual(t0);
  });

  it('bloque avec motif puis réactive en levant verrou et signalement', () => {
    const u = newUser();
    u.block('  Compte piraté ', 'admin', t0);
    expect(u.isBlocked).toBe(true);
    expect(u.snapshot.blockedReason).toBe('Compte piraté');
    u.unblock('admin', t0);
    expect(u.isBlocked).toBe(false);
    expect(u.snapshot.blockedReason).toBeNull();
    expect(u.snapshot.suspicious).toBe(false);
  });

  it("un compte créé par Open Numeric produit l'événement correspondant, avec l'auteur", () => {
    const u = User.register({ id: 'u2', name: 'Moussa', phone: '+22670123456', codeHash: 'h', now: t0, createdBy: 'admin' });
    expect(u.pullFacts()).toMatchObject([{ type: AuthEvents.OwnerCreatedByPlatform, actorId: 'admin' }]);
  });
});
