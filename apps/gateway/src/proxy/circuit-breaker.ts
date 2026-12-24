/** Coupe-circuit par instance : après N échecs d'affilée, l'instance est mise de côté quelques secondes. */
export class CircuitBreaker {
  private readonly state = new Map<string, { failures: number; openUntil: number }>();
  constructor(private readonly threshold = 3, private readonly openMs = 10_000) {}
  openIds(): string[] { const now = Date.now(); return [...this.state].filter(([, s]) => s.openUntil > now).map(([id]) => id); }
  success(id: string): void { this.state.delete(id); }
  failure(id: string): void {
    const s = this.state.get(id) ?? { failures: 0, openUntil: 0 };
    s.failures += 1;
    if (s.failures >= this.threshold) { s.openUntil = Date.now() + this.openMs; s.failures = 0; }
    this.state.set(id, s);
  }
}
