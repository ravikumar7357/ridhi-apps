/* ONE HEAVY SCREEN READ AT A TIME (24 Dec). A screen read works thousands of lines out of ~37 MB of registers and builds its answer in
 * memory. Four of them asked at the same moment left the live server without an answer, and it restarted. Here they stand in one line:
 *
 *   - one read works; the others wait in the order they came
 *   - the line is short: too many waiting, too many from one person, or too long a wait is answered "busy" at once, and nothing is worked out
 *   - somebody who has closed the page is skipped when their turn comes
 *   - between two reads the server attends to everything else first (saves, jobs, /health)
 *   - a read that never ends cannot close the line for ever: after `maxRunMs` the next one goes, and the log says so
 *   - when the memory is nearly full no read is started: each screen keeps its own copy of the lists afterwards, so even reads done
 *     one by one can fill it. The screens hear "busy", their copies are let go (lib/copies.ts), and the reads go on when there is room.
 *     The saves and the jobs are not touched. /health says how often it happened
 *
 * Only the reads that have already passed the sign-in check may stand in it. */

import { getHeapStatistics } from 'node:v8';

export class LaneBusy extends Error {
  constructor() { super('The server is busy with other screens. Try again in a minute.'); this.name = 'LaneBusy'; }
}

export interface LaneOptions {
  maxWaiting: number;     // in the line, everybody together
  maxPerPerson: number;   // of one person, waiting and working together
  maxWaitMs: number;      // the page gives up after 30 s, waiting and work together: this leaves the work 20 s
  maxRunMs: number;       // over two refreshes of the registers (registers-cache REFRESH_MS; RFD cover does two), which end a stuck read first
  full: () => boolean;    // no room in memory for another read
  letGo?: () => void;     // called then: free what the screens keep
  log?: (line: object) => void;
}

/** The server's memory in MB, for the log: the last line before a stop then says how full it was. */
const mb = (n: number) => Math.round(n / 1048576);
export const memMb = (): number => mb(process.memoryUsage.rss());

/** Nearly full? Two limits can stop the server: the container's (all memory) and Node's own (the heap). A limit that is not set counts as none. */
export function nearlyFull(m: { rss: number; box: number; heap: number; heapMax: number }): boolean {
  return (m.box > 0 && m.rss > m.box * 0.85) || (m.heapMax > 0 && m.heap > m.heapMax * 0.8);
}
const memNow = () => { const h = getHeapStatistics(); return { rss: process.memoryUsage.rss(), box: process.constrainedMemory() || 0, heap: h.used_heap_size, heapMax: h.heap_size_limit }; };

export const LANE_DEFAULTS: LaneOptions = { maxWaiting: 10, maxPerPerson: 3, maxWaitMs: 10_000, maxRunMs: 270_000, full: () => nearlyFull(memNow()) };

interface Place { name: string; who: string; at: number; gone: () => boolean; start: () => void; refuse: () => void; timer?: NodeJS.Timeout }

export class ReadLane {
  private o: LaneOptions;
  private line: Place[] = [];
  private working: Place | null = null;
  private nextDue = false;
  constructor(o: Partial<LaneOptions> = {}) { this.o = { ...LANE_DEFAULTS, ...o }; }

  /** How many wait now. */
  get waiting(): number { return this.line.length; }
  private noRoom = 0;
  private noRoomAt: string | null = null;
  /** For /health: how the line stands, and how often a read was not started for want of memory since the start of the server. */
  state(): object { return { working: !!this.working, waiting: this.line.length, noRoom: this.noRoom, noRoomAt: this.noRoomAt, memMb: memMb() }; }

  /** Do `work` when its turn comes. Throws LaneBusy when it is not let in, waited too long, or its caller has gone. */
  run<T>(name: string, who: string, work: () => Promise<T>, gone: () => boolean = () => false): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.line = this.line.filter(p => !this.left(p));       // those who have gone take no place
      const mine = this.line.filter(p => p.who === who).length + (this.working?.who === who ? 1 : 0);
      if (this.line.length >= this.o.maxWaiting || mine >= this.o.maxPerPerson) {
        this.o.log?.({ read: name, who, busy: mine >= this.o.maxPerPerson ? 'too many of one person' : 'the line is full', waiting: this.line.length });
        reject(new LaneBusy());
        return;
      }
      const place: Place = { name, who, at: Date.now(), gone, refuse: () => reject(new LaneBusy()), start: () => {
        let open = true;                                     // this read still holds the lane
        const end = () => { if (!open) return; open = false; clearTimeout(stuck); this.working = null; this.next(); };
        const stuck = setTimeout(() => {
          this.o.log?.({ warn: 'a screen read did not end; the next one goes', read: name, who, ms: this.o.maxRunMs, memMb: memMb() });
          reject(new LaneBusy()); end();
        }, this.o.maxRunMs);
        this.o.log?.({ read: name, who, start: true, waitedMs: Date.now() - place.at, waiting: this.line.length, memMb: memMb() });
        Promise.resolve().then(work).then(resolve, reject).finally(end);
      } };
      place.timer = setTimeout(() => {
        const i = this.line.indexOf(place);
        if (i < 0) return;
        this.line.splice(i, 1);
        this.o.log?.({ read: name, who, busy: 'waited too long', waitedMs: Date.now() - place.at });
        place.refuse();
      }, this.o.maxWaitMs);
      this.line.push(place);
      this.next();
    });
  }

  /** Gone while waiting? Then it is told off (nobody hears it) and its place is free. */
  private left(p: Place): boolean {
    if (!p.gone()) return false;
    clearTimeout(p.timer);
    this.o.log?.({ read: p.name, who: p.who, skipped: 'the caller has gone', waitedMs: Date.now() - p.at });
    p.refuse();
    return true;
  }

  /** The next read, after everything else that is ready to run (setImmediate). The finished read's answer is sent before that. */
  private next(): void {
    if (this.working || this.nextDue || !this.line.length) return;
    this.nextDue = true;
    setImmediate(() => {
      this.nextDue = false;
      while (!this.working && this.line.length) {
        const p = this.line.shift()!;
        clearTimeout(p.timer);
        if (this.left(p)) continue;
        if (this.o.full()) {
          const m = memNow();
          this.o.log?.({ warn: 'the memory is nearly full; a screen read was not started', read: p.name, who: p.who, memMb: mb(m.rss), heapMb: mb(m.heap), heapMaxMb: mb(m.heapMax) });
          this.noRoom++; this.noRoomAt = new Date().toISOString();
          p.refuse();
          try { this.o.letGo?.(); } catch (e) { this.o.log?.({ warn: 'the copies of the screens were not let go', error: String((e as Error)?.message || e).slice(0, 200) }); }
          continue;
        }
        this.working = p;
        p.start();
      }
    });
  }
}
