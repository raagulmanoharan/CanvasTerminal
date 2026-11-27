/** Private local proof gates; they never fabricate receipts, edits or dirty state. */
export class SourceProofControls {
  constructor(session) { this.session = session; this.entries = new Map(); this.trace = []; }
  arm({ kind, fileId, mode = 'pause' }) {
    if (!this.session.configuration?.proofInstrumentation) throw new Error('Source proof instrumentation is disabled');
    if (!['save-barrier', 'formatter-response', 'eol-receipt', 'widget-before-init'].includes(kind) || !['pause', 'fail'].includes(mode)) throw new Error('Unknown proof gate');
    if (['eol-receipt', 'widget-before-init'].includes(kind) && mode !== 'pause') throw new Error('EOL receipts and native widget construction may only be paused for observation');
    const id = `gate-${crypto.randomUUID()}`; let release;
    const waiting = new Promise(resolve => { release = resolve; });
    this.entries.set(id, { id, kind, fileId, mode, state: 'armed', waiting, release });
    return id;
  }
  inspect() { return { entries: [...this.entries.values()].map(({ waiting, release, ...entry }) => entry), trace: this.trace }; }
  release(id) {
    const entry = this.entries.get(id); if (!entry || entry.state !== 'reached') throw new Error('Proof gate is not reached');
    entry.state = 'released'; entry.release(); this.record(entry, 'released');
  }
  record(entry, event) { this.trace.push({ id: entry.id, kind: entry.kind, event, at: Date.now(), payload: entry.payload }); if (this.trace.length > 256) this.trace.shift(); }
  async reached(kind, payload) {
    const entry = [...this.entries.values()].find(value => value.state === 'armed' && value.kind === kind && (!value.fileId || value.fileId === payload.fileId));
    if (!entry) return;
    entry.state = 'reached'; entry.payload = payload; this.record(entry, 'reached');
    if (entry.mode === 'pause') await entry.waiting;
    else { entry.state = 'failed'; this.record(entry, 'failed'); throw new Error(`Proof-injected ${kind} failure after the genuine native operation`); }
  }
}
