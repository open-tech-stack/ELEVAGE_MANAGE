export type FarmHealthStats = { farmId: string; openIncidents: number };

/** Compteurs par ferme pour la console Open Numeric : des nombres seulement, jamais le contenu des fermes. */
export abstract class PlatformStatsReader { abstract perFarm(now?: Date): Promise<FarmHealthStats[]> }
