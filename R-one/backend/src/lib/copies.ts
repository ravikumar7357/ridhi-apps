/* THE SCREENS' OWN COPIES, THAT CAN BE LET GO (24 Dec). Each screen read keeps the page code and its worked-out lines between two questions:
 * that makes the next answer fast, and it fills the memory, one screen after another. When the memory is nearly full (lib/read-lane.ts) all
 * of them are let go together: each starts again as new, and works its lines out once more when somebody asks. */
export class Copies {
  private again: (() => void)[] = [];

  /** What `make` gives, used as before; after letGo() a new one stands in its place. A read still at work ends with the one it began with. */
  keep<T extends object>(make: () => T): T {
    let now = make();                                   // at once, so that a wiring mistake stops the start as before
    this.again.push(() => { now = make(); });
    return new Proxy({} as T, {
      get: (_t, k) => { const v = (now as any)[k]; return typeof v === 'function' ? v.bind(now) : v; },
      has: (_t, k) => k in now,
    });
  }

  letGo(): void { for (const f of this.again) f(); }
}
