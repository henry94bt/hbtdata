// D1 falso sobre node:sqlite para probar servidor/juegos.js sin Cloudflare.
import { DatabaseSync } from 'node:sqlite';
class St {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...a) { const s = new St(this.db, this.sql); s.args = a; return s; }
  _st() { return this.db.prepare(this.sql); }
  async first() { const r = this._st().get(...this.args); return r ? { ...r } : null; }
  async all() { return { results: this._st().all(...this.args).map((r) => ({ ...r })), meta: {} }; }
  async run() { const r = this._st().run(...this.args); return { meta: { changes: r.changes } }; }
  _batch() { const st = this._st(); return /^\s*(SELECT|WITH)|RETURNING/i.test(this.sql) ? { results: st.all(...this.args).map((r) => ({ ...r })) } : (st.run(...this.args), { results: [] }); }
}
export function d1() {
  const db = new DatabaseSync(':memory:');
  return {
    _db: db,
    prepare: (sql) => new St(db, sql),
    async batch(sts) {
      db.exec('BEGIN');
      try { const r = sts.map((s) => s._batch()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}
