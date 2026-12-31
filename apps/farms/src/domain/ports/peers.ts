import type { Entitlements } from '@elevage/contracts';

/** Droits du propriétaire, fournis par le service billing. */
export abstract class EntitlementsPort { abstract get(ownerId: string): Promise<Entitlements> }

export interface ProvisionedAccount { userId: string; name: string; phone: string; created: boolean; code: string | null }
/** Création (ou recherche) du compte d'un membre d'équipe, fournie par le service auth. */
export abstract class AccountsPort {
  abstract provision(input: { name: string; phone: string; createdBy: string }): Promise<ProvisionedAccount>;
  /** Nouveau code d'un compte créé par ce propriétaire ; renvoyé une seule fois. */
  abstract resetCode(userId: string, ownerId: string): Promise<string>;
}
