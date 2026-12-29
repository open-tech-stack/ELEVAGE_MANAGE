import { describe, expect, it } from 'vitest';
import { TaskRecurrence } from '@elevage/contracts';
import { PROTOCOLS } from './protocols.data';
import { planProtocol, plannedKg, targetWeightG } from './protocol-planner';

const broiler = PROTOCOLS.find((p) => p.code === 'broiler')!;
const catfish = PROTOCOLS.find((p) => p.code === 'catfish')!;
const start = new Date('2026-12-10T00:00:00.000Z');

describe('planProtocol', () => {
  it('place la préparation avant l\u2019arrivée et le jour 1 à la date de mise en place', () => {
    const tasks = planProtocol(broiler, { initialCount: 500, startedOn: start });
    const clean = tasks.find((t) => t.key === 'clean')!;
    const arrival = tasks.find((t) => t.key === 'arrival')!;
    expect(clean.dueAt.toISOString()).toBe('2026-12-03T08:00:00.000Z');
    expect(arrival.dueAt.toISOString()).toBe('2026-12-10T06:00:00.000Z');
    expect(arrival.proofRequired).toBe(true);
  });
  it('transforme les tâches quotidiennes en UNE tâche récurrente', () => {
    const tasks = planProtocol(broiler, { initialCount: 500, startedOn: start });
    const daily = tasks.filter((t) => t.recurrence === TaskRecurrence.Daily);
    expect(daily.length).toBeGreaterThan(0);
    expect(new Set(daily.map((t) => t.title)).size).toBe(daily.length);
  });
  it('ignore les tâches échues quand on part d\u2019un jour avancé', () => {
    const all = planProtocol(broiler, { initialCount: 500, startedOn: start });
    const late = planProtocol(broiler, { initialCount: 500, startedOn: start }, 20);
    expect(late.length).toBeLessThan(all.length);
    expect(late.every((t) => t.dueAt.getTime() >= new Date('2026-12-29T00:00:00Z').getTime())).toBe(true);
  });
  it('est triée par date et fonctionne pour le poisson-chat', () => {
    const tasks = planProtocol(catfish, { initialCount: 1000, startedOn: start });
    expect(tasks.length).toBeGreaterThan(5);
    expect(tasks.map((t) => t.dueAt.getTime())).toEqual([...tasks.map((t) => t.dueAt.getTime())].sort((a, b) => a - b));
  });
});

describe('courbe et ration', () => {
  it('interpole le poids visé sur la courbe', () => {
    expect(targetWeightG(broiler, 1)).toBe(42);
    expect(targetWeightG(broiler, 45)).toBe(2000);
    expect(targetWeightG(broiler, 100)).toBe(2000);
    const mid = targetWeightG(broiler, 11);
    expect(mid).toBeGreaterThan(170); expect(mid).toBeLessThan(430);
  });
  it('donne une ration indicative qui croît avec l\u2019âge', () => {
    expect(plannedKg(broiler, 500, 30)).toBeGreaterThan(plannedKg(broiler, 500, 5));
  });
});
