import { AuthEvents, PlatformRole, UserStatus } from '@elevage/contracts';
import { DomainFact } from './domain-fact';
import { LoginPolicy } from './login-policy';

export interface UserProps {
  id: string;
  name: string;
  phone: string;
  codeHash: string;
  codeChangedAt: Date;
  mustChangeCode: boolean;
  platformRole: PlatformRole;
  status: UserStatus;
  blockedReason: string | null;
  blockedAt: Date | null;
  blockedBy: string | null;
  suspicious: boolean;
  failedAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdBy: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export type FailureOutcome = { locked: false; attemptsLeft: number } | { locked: true; until: Date };

/** Compte utilisateur : toutes les règles de connexion, de verrouillage et de blocage vivent ici, sans dépendance technique. */
export class User {
  private facts: DomainFact[] = [];
  private constructor(private props: UserProps) {}

  static restore(props: UserProps): User { return new User({ ...props }); }

  static register(input: { id: string; name: string; phone: string; codeHash: string; now: Date; platformRole?: PlatformRole; createdBy?: string | null; mustChangeCode?: boolean }): User {
    const user = new User({
      id: input.id, name: input.name.trim(), phone: input.phone, codeHash: input.codeHash, codeChangedAt: input.now,
      mustChangeCode: input.mustChangeCode ?? false, platformRole: input.platformRole ?? PlatformRole.None, status: UserStatus.Active,
      blockedReason: null, blockedAt: null, blockedBy: null, suspicious: false, failedAttempts: 0, lockedUntil: null, lastLoginAt: null,
      createdBy: input.createdBy ?? null, metadata: {}, createdAt: input.now, updatedAt: input.now,
    });
    const ref = { userId: input.id, name: user.props.name, phone: input.phone };
    if (input.createdBy) user.facts.push({ type: AuthEvents.OwnerCreatedByPlatform, payload: { ...ref, createdBy: input.createdBy }, actorId: input.createdBy });
    else if (user.props.platformRole === PlatformRole.None) user.facts.push({ type: AuthEvents.UserRegistered, payload: ref, actorId: input.id });
    return user;
  }

  get id() { return this.props.id; }
  get name() { return this.props.name; }
  get phone() { return this.props.phone; }
  get codeHash() { return this.props.codeHash; }
  get platformRole() { return this.props.platformRole; }
  get status() { return this.props.status; }
  get isBlocked() { return this.props.status === UserStatus.Blocked; }
  get isPlatformStaff() { return this.props.platformRole !== PlatformRole.None; }
  get snapshot(): Readonly<UserProps> { return this.props; }

  isLocked(now: Date): boolean { return !!this.props.lockedUntil && this.props.lockedUntil > now; }
  retryAfterSeconds(now: Date): number { return this.props.lockedUntil ? Math.max(1, Math.ceil((this.props.lockedUntil.getTime() - now.getTime()) / 1000)) : 0; }

  /** Mauvais code : au dernier essai autorisé, verrouillage temporaire et signalement « suspect » à Open Numeric. */
  registerFailure(now: Date, policy: LoginPolicy): FailureOutcome {
    this.props.failedAttempts += 1;
    this.touch(now);
    if (this.props.failedAttempts >= policy.maxAttempts) {
      const until = new Date(now.getTime() + policy.lockMinutes * 60_000);
      this.props.lockedUntil = until;
      this.props.failedAttempts = 0;
      this.props.suspicious = true;
      this.facts.push({ type: AuthEvents.AccountLocked, payload: { userId: this.id, until: until.toISOString(), suspicious: true }, actorId: null });
      return { locked: true, until };
    }
    return { locked: false, attemptsLeft: policy.maxAttempts - this.props.failedAttempts };
  }

  registerSuccess(now: Date, ip: string | null): void {
    this.props.failedAttempts = 0;
    this.props.lockedUntil = null;
    this.props.lastLoginAt = now;
    this.touch(now);
    this.facts.push({ type: AuthEvents.UserLoggedIn, payload: { userId: this.id, ip }, actorId: this.id });
  }

  block(reason: string, by: string, now: Date): void {
    this.props.status = UserStatus.Blocked;
    this.props.blockedReason = reason.trim();
    this.props.blockedAt = now;
    this.props.blockedBy = by;
    this.touch(now);
    this.facts.push({ type: AuthEvents.UserBlocked, payload: { userId: this.id, reason: this.props.blockedReason }, actorId: by });
  }

  /** Réactivation : lève blocage, verrouillage et signalement ; un nouveau code est posé séparément. */
  unblock(by: string, now: Date): void {
    this.props.status = UserStatus.Active;
    this.props.blockedReason = null;
    this.props.blockedAt = null;
    this.props.blockedBy = null;
    this.props.lockedUntil = null;
    this.props.failedAttempts = 0;
    this.props.suspicious = false;
    this.touch(now);
    this.facts.push({ type: AuthEvents.UserUnblocked, payload: { userId: this.id }, actorId: by });
  }

  flagSuspicious(value: boolean, by: string, now: Date): void {
    this.props.suspicious = value;
    this.touch(now);
    this.facts.push({ type: AuthEvents.UserFlagged, payload: { userId: this.id, suspicious: value }, actorId: by });
  }

  /** Nouveau code. `byAdmin` : code communiqué par un tiers, changement conseillé. */
  setCode(codeHash: string, now: Date, opts: { mustChange: boolean; by: string; announce: boolean }): void {
    this.props.codeHash = codeHash;
    this.props.codeChangedAt = now;
    this.props.mustChangeCode = opts.mustChange;
    this.props.failedAttempts = 0;
    this.props.lockedUntil = null;
    this.touch(now);
    if (opts.announce) this.facts.push({ type: AuthEvents.UserCodeReset, payload: { userId: this.id }, actorId: opts.by });
  }

  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  private touch(now: Date) { this.props.updatedAt = now; }
}
