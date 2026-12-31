export interface PlatformFarmView {
  id: string; ownerId: string; name: string; location: string | null; suspended: boolean; suspendedReason: string | null; createdAt: string;
  members: Array<{ name: string; role: string; active: boolean }>;
  batches: Array<{ name: string; species: string; status: string }>;
}
/** Vue d'ensemble pour la console Open Numeric : jamais de téléphone, de salaire ni de chiffre financier. */
export abstract class PlatformFarmsReader { abstract all(): Promise<PlatformFarmView[]> }
