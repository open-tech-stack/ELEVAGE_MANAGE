export type FarmTaskStats = { farmId: string; tasksTotal: number; tasksDone: number; lastActivity: string | null };

/** Compteurs par ferme pour la console Open Numeric : des nombres seulement, jamais le contenu des fermes. */
export abstract class PlatformStatsReader { abstract perFarm(now: Date): Promise<FarmTaskStats[]> }
