/** Santé du troupeau : ce que l'éleveur observe et enregistre. La plateforme ne conseille ni médicament ni dose. */
export const IncidentCategory = {
  Symptom: 'SYMPTOM', DiseaseSuspected: 'DISEASE_SUSPECTED', Injury: 'INJURY', Environment: 'ENVIRONMENT', Predation: 'PREDATION', Other: 'OTHER',
} as const;
export type IncidentCategory = (typeof IncidentCategory)[keyof typeof IncidentCategory];

export const IncidentSeverity = { Low: 'LOW', Medium: 'MEDIUM', High: 'HIGH' } as const;
export type IncidentSeverity = (typeof IncidentSeverity)[keyof typeof IncidentSeverity];

export const IncidentStatus = { Open: 'OPEN', InProgress: 'IN_PROGRESS', Resolved: 'RESOLVED' } as const;
export type IncidentStatus = (typeof IncidentStatus)[keyof typeof IncidentStatus];

export const MortalityCause = {
  Disease: 'DISEASE', Accident: 'ACCIDENT', Predation: 'PREDATION', HeatCold: 'HEAT_COLD', WaterQuality: 'WATER_QUALITY', Unknown: 'UNKNOWN', Other: 'OTHER',
} as const;
export type MortalityCause = (typeof MortalityCause)[keyof typeof MortalityCause];

/** Soin donné, tel que l'éleveur l'enregistre (sur ordonnance ou selon l'étiquette du produit). */
export const CareKind = { Vaccination: 'VACCINATION', Treatment: 'TREATMENT', VetVisit: 'VET_VISIT', Other: 'OTHER' } as const;
export type CareKind = (typeof CareKind)[keyof typeof CareKind];

export const HealthEvents = {
  IncidentReported: 'health.incident.reported',
  IncidentUpdated: 'health.incident.updated',
  IncidentResolved: 'health.incident.resolved',
  IncidentDeleted: 'health.incident.deleted',
  MortalityRecorded: 'health.mortality.recorded',
  MortalityDeleted: 'health.mortality.deleted',
  CareRecorded: 'health.care.recorded',
  CareDeleted: 'health.care.deleted',
} as const;
