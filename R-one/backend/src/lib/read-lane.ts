/* ONE HEAVY SCREEN READ AT A TIME (24 Dec). A screen read works thousands of lines out of ~37 MB of registers and builds its answer in
 * memory. Four of them asked at the same moment left the live server without an answer, and it restarted. Here they stand in one line:
 *
 *   - one read works; the others wait in the order they came
 *   - the line is short: too many waiting, too many from one person, or too long a wait is answered "busy" at once, and nothing is worked out
 *   - somebody who has closed the page is skipped when their turn comes
 *   - between two reads the server attends to everything else first (saves, jobs, /health)
 *   - a read that never ends cannot close the line for ever: after `maxRunMs` the next one goes, and the log says so
 *   - only one screen's copies are kept at a time: each screen keeps its own copy of the lists afterwards, so even reads done one by one
 *     filled the memory. Before a DIFFERENT screen is worked out, the copies of the one before are let go (lib/copies.ts). The same
 *     screen asked again still answers from its copy; going back to another one works it out again (a second or two). THE PRICE: with the
 *     copy goes the last good answer, so a screen that was let go and then cannot read a list says "not ready" where it used to give the
 *     older lines, and each change of screen asks the database what changed. Lists of different ages are not put together instead: that
 *     would be an answer that was never true
 *   - when the memory looks nearly full all the same, every copy is let go and the memory is cleaned up, and we look again: what was let go
 *     counts as "in use" until Node cleans up by itself, and a read was refused for that alone (25 Dec: 220 MB "in use" was 91 a second
 *     later). Still nearly full? Then no read is started and the screen hears "busy"; the reads go on when there is room. The saves and the
 *     jobs are not touched. /health says how often it happened
 *
 * Only the reads that have already passed the sign-in check may stand in it. */

import { getHeapStatistics, setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';

export class LaneBusy extends Error {
  constructor() { super('The server is busy with other screens. Try again in a minute.'); this.name = 'LaneBusy'; }
}

export interface LaneOptions {
  maxWaiting: number;     // in the line, everybody together
  maxPerPerson: number;   // of one person, waiting and working together
  maxWaitMs: number;      // the page gives up after 30 s, waiting and work together: this leaves the work 20 s
  maxRunMs: number;       // over two refreshes of the registers (registers-cache REFRESH_MS; RFD cover does two), which end a stuck read first
  full: () => boolean;    // no room in memory for another read
  letGo?: () => void;     // called then, and before a different screen: free what the screens keep
  cleanUp: () => void;    // called after it, only when it looks full: what was let go is really gone then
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

/** Node's own full clean-up, now (it stops the server for some 50 ms). Node hands it out only behind a flag, which is put back at once so the
 *  page's code never sees it. Not to be had? Then nothing happens and the look at the memory stands as it was. */
let gc: (() => void) | null | undefined;
export function cleanUpNow(): void {
  if (gc === undefined) {
    gc = (globalThis as { gc?: () => void }).gc ?? null;
    if (!gc) { try { setFlagsFromString('--expose-gc'); gc = runInNewContext('gc') as () => void; } catch { gc = null; } finally { setFlagsFromString('--no-expose-gc'); } }
  }
  gc?.();
}
const AGAIN_MS = 2_000;   // a clean-up that made no room is not done again for each read of the line

export const LANE_DEFAULTS: LaneOptions = { maxWaiting: 10, maxPerPerson: 3, maxWaitMs: 10_000, maxRunMs: 270_000, full: () => nearlyFull(memNow()), cleanUp: cleanUpNow };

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

  private last = '';          // the screen whose copies may be there now ('': none)
  /** Free what the screens keep. It never throws: a read must not fail on it. */
  private free(): void {
    try { this.o.letGo?.(); this.last = ''; }
    catch (e) { this.o.log?.({ warn: 'the copies of the screens were not let go', error: String((e as Error)?.message || e).slice(0, 200) }); }
  }
  private noHelpAt = -Infinity;   // when a clean-up last made no room
  /** Is there no room, also after everything that can go has gone? */
  private noRoomLeft(name: string): boolean {
    if (!this.o.full()) return false;
    this.free();
    if (Date.now() - this.noHelpAt < AGAIN_MS) return true;
    const was = memNow(), t = Date.now();
    try { this.o.cleanUp(); } catch { /* then the second look says the same as the first */ }
    if (this.o.full()) { this.noHelpAt = Date.now(); return true; }
    this.o.log?.({ read: name, cleaned: true, ms: Date.now() - t, heapMb: mb(memNow().heap), wasMb: mb(was.heap) });
    return false;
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
        if (this.last && this.last !== p.name) this.free();   // before the look at the memory: what it needs is then free
        if (this.noRoomLeft(p.name)) {
          const m = memNow();
          this.o.log?.({ warn: 'the memory is nearly full; a screen read was not started', read: p.name, who: p.who, memMb: mb(m.rss), heapMb: mb(m.heap), heapMaxMb: mb(m.heapMax) });
          this.noRoom++; this.noRoomAt = new Date().toISOString();
          p.refuse();
          continue;
        }
        this.working = p; this.last = p.name;
        p.start();
      }
    });
  }
}
