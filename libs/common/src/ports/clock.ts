/** Horloge injectable : les règles de temps (verrouillage, expiration) se testent sans attendre. */
export abstract class Clock { abstract now(): Date; }
export class SystemClock extends Clock { now(): Date { return new Date(); } }
export abstract class IdGenerator { abstract next(): string; }
