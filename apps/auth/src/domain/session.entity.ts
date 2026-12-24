export interface SessionProps {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
}

/** Session de rafraîchissement : le jeton est à usage unique (rotation) ; sa réutilisation signale un vol. */
export class Session {
  constructor(public readonly props: SessionProps) {}
  get id() { return this.props.id; }
  get userId() { return this.props.userId; }
  get familyId() { return this.props.familyId; }
  isExpired(now: Date): boolean { return this.props.expiresAt <= now; }
  isRevoked(): boolean { return this.props.revokedAt !== null; }
}
