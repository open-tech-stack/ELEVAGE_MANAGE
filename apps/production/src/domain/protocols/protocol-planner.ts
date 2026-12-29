import { TaskCategory, TaskPriority, TaskRecurrence } from '@elevage/contracts';
import { addDays } from '../day';
import type { ProtocolCategory, ProtocolScheduleItem, ProtocolTemplate } from './protocol.types';

export interface PlannedTask {
  key: string; title: string; description: string; category: TaskCategory; priority: TaskPriority; dueAt: Date; recurrence: TaskRecurrence; proofRequired: boolean;
}

const CATEGORY: Record<ProtocolCategory, TaskCategory> = {
  feeding: TaskCategory.Feeding, water: TaskCategory.Watering, health: TaskCategory.HealthCheck, cleaning: TaskCategory.Cleaning,
  weighing: TaskCategory.Weighing, control: TaskCategory.WaterQuality, sale: TaskCategory.Other, other: TaskCategory.Other,
};
const MAX_OCCURRENCES = 30;

/** Jour 1 = jour de mise en place ; les jours négatifs précèdent l'arrivée (préparation). */
const dateOf = (start: Date, day: number): Date => addDays(start, day < 0 ? day : day - 1);
const dueAt = (date: Date, time: string): Date => new Date(`${date.toISOString().slice(0, 10)}T${time}:00.000Z`);

/**
 * Transforme le protocole d'une espèce en tâches datées pour un lot. Une tâche qui revient tous les jours (ou toutes les semaines) devient
 * UNE tâche récurrente : la suivante est créée à sa validation. Les autres rythmes sont déroulés jusqu'à 30 occurrences.
 * `fromDay` permet de ne pas créer de tâches dans le passé quand un lot est déclaré en retard.
 */
export function planProtocol(template: ProtocolTemplate, batch: { initialCount: number; startedOn: Date }, fromDay = -Infinity): PlannedTask[] {
  const out: PlannedTask[] = [];
  for (const item of template.schedule) {
    const base = { key: item.key, title: item.title, category: CATEGORY[item.category], priority: item.critical ? TaskPriority.High : TaskPriority.Normal, proofRequired: !!item.proof };
    const describe = (day: number) => item.category === 'feeding' ? `${item.description} Ration indicative : ${plannedKg(template, batch.initialCount, day)} kg.` : item.description;
    if (!item.everyDays) {
      if (item.day >= fromDay) out.push({ ...base, description: describe(item.day), dueAt: dueAt(dateOf(batch.startedOn, item.day), item.time), recurrence: TaskRecurrence.None });
      continue;
    }
    const last = item.untilDay ?? template.cycleDays;
    const first = Math.max(item.day, Number.isFinite(fromDay) ? alignTo(item, fromDay) : item.day);
    if (first > last) continue;
    if (item.everyDays === 1 || item.everyDays === 7) {
      out.push({ ...base, description: describe(first), dueAt: dueAt(dateOf(batch.startedOn, first), item.time), recurrence: item.everyDays === 1 ? TaskRecurrence.Daily : TaskRecurrence.Weekly });
      continue;
    }
    for (let d = first, n = 0; d <= last && n < MAX_OCCURRENCES; d += item.everyDays, n++) out.push({ ...base, description: describe(d), dueAt: dueAt(dateOf(batch.startedOn, d), item.time), recurrence: TaskRecurrence.None });
  }
  return out.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
}

/** Premier jour du rythme de l'item qui n'est pas avant `fromDay`. */
function alignTo(item: ProtocolScheduleItem, fromDay: number): number {
  const every = item.everyDays ?? 1;
  return fromDay <= item.day ? item.day : item.day + Math.ceil((fromDay - item.day) / every) * every;
}

/** Poids visé au jour donné, interpolé sur la courbe du protocole. */
export function targetWeightG(template: ProtocolTemplate, day: number): number {
  const c = template.curve;
  if (day <= c[0].day) return c[0].weightG;
  for (let i = 1; i < c.length; i++) {
    if (day <= c[i].day) { const a = c[i - 1], b = c[i]; return a.weightG + ((b.weightG - a.weightG) * (day - a.day)) / (b.day - a.day); }
  }
  return c[c.length - 1].weightG;
}

/** Ration indicative par distribution (kg) : donnée à titre de repère, l'éleveur ajuste selon la consommation réelle. */
export function plannedKg(template: ProtocolTemplate, count: number, day: number): number {
  if (template.species === 'BROILER') return Math.round((count * (13 + Math.min(day, 45) * 1.45)) / 1000 / 2);
  const w = targetWeightG(template, day);
  const rate = w < 45 ? 0.08 : w < 160 ? 0.03 : 0.022;
  return Math.round(((count * 0.86 * w) / 1000) * rate * 5) / 10;
}
