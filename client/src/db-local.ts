// @ts-nocheck
import initSqlJs from 'sql.js';
import wasmBase64 from './wasm-data';
type SqlJsDb = any;

let db: DatabaseWrapper | null = null;

class DatabaseWrapper {
  private _db: SqlJsDb;
  private _dirty = false;

  constructor(sqlDb: SqlJsDb) {
    this._db = sqlDb;
  }

  prepare(sql: string) {
    const self = this;
    // Escape helper
    const esc = (v: any): string => {
      if (v === null || v === undefined) return 'NULL';
      if (typeof v === 'number') return String(v);
      return "'" + String(v).replace(/'/g, "''") + "'";
    };
    return {
      run(...params: any[]) {
        // Build SQL with substituted params (same approach as server db.js)
        let idx = 0;
        const filled = sql.replace(/\?/g, () => esc(params[idx++]));
        const allResults = self._db.exec(filled);
        self._dirty = true;
        // Get last insert rowid (persists across exec calls on same connection)
        const idResult = self._db.exec("SELECT last_insert_rowid() as id");
        return {
          lastInsertRowid: idResult[0]?.values[0]?.[0] ?? 0,
          changes: self._db.getRowsModified(),
        };
      },
      get(...params: any[]) {
        const stmt = self._db.prepare(sql);
        if (params.length > 0) stmt.bind(params);
        let row = null;
        if (stmt.step()) row = stmt.getAsObject();
        stmt.free();
        return row;
      },
      all(...params: any[]) {
        const stmt = self._db.prepare(sql);
        if (params.length > 0) stmt.bind(params);
        const rows: any[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
      },
      async exec(sql: string) {
        self._db.exec(sql);
        self._dirty = true;
        await self.save();
      },
    };
  }

  exec(sql: string) {
    this._db.exec(sql);
    this._dirty = true;
  }

  async save() {
    if (!this._dirty) return;
    try {
      const data = this._db.export();
      await saveToOPFS(data);
      this._dirty = false;
    } catch {}
  }

  getDb() { return this._db; }
}

async function saveToOPFS(data: Uint8Array) {
  try {
    const root = await navigator.storage.getDirectory();
    const fileHandle = await root.getFileHandle('running-helper.db', { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(data as any);
    await writable.close();
  } catch {
    // Fallback to localStorage chunking
    try {
      const base64 = btoa(String.fromCharCode(...data));
      const chunks = base64.match(/.{1,100000}/g) || [];
      localStorage.setItem('db_chunks', String(chunks.length));
      chunks.forEach((chunk, i) => localStorage.setItem(`db_${i}`, chunk));
    } catch {}
  }
}

async function loadFromOPFS(): Promise<Uint8Array | null> {
  try {
    const root = await navigator.storage.getDirectory();
    const fileHandle = await root.getFileHandle('running-helper.db');
    const file = await fileHandle.getFile();
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    // Fallback to localStorage
    try {
      const count = parseInt(localStorage.getItem('db_chunks') || '0');
      if (count > 0) {
        const chunks: string[] = [];
        for (let i = 0; i < count; i++) chunks.push(localStorage.getItem(`db_${i}`) || '');
        const base64 = chunks.join('');
        const binary = atob(base64);
        return new Uint8Array(binary.split('').map(c => c.charCodeAt(0)));
      }
    } catch {}
    return null;
  }
}

export async function initDatabase(): Promise<DatabaseWrapper> {
  if (db) return db;

  // Decode inline base64 WASM
  const binaryString = atob(wasmBase64);
  const binary = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    binary[i] = binaryString.charCodeAt(i);
  }

  const SQL = await initSqlJs({ wasmBinary: binary });

  let sqlDb: SqlJsDb;
  const existing = await loadFromOPFS();

  if (existing && existing.length > 0) {
    sqlDb = new SQL.Database(existing);
  } else {
    sqlDb = new SQL.Database();
  }

  db = new DatabaseWrapper(sqlDb);

  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS training_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, description TEXT DEFAULT '', goal TEXT DEFAULT '',
      start_date TEXT NOT NULL, end_date TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
    CREATE TABLE IF NOT EXISTS planned_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL, date TEXT NOT NULL,
      distance REAL DEFAULT 0, run_type TEXT DEFAULT 'easy',
      description TEXT DEFAULT '', completed INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS training_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL, distance REAL NOT NULL,
      duration_minutes INTEGER NOT NULL, pace TEXT DEFAULT '',
      heart_rate_avg INTEGER DEFAULT 0, run_type TEXT DEFAULT 'easy',
      notes TEXT DEFAULT '', feeling INTEGER DEFAULT 3,
      plan_id INTEGER DEFAULT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY, value TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, description TEXT DEFAULT '',
      goal_type TEXT NOT NULL, target_value REAL NOT NULL,
      current_value REAL DEFAULT 0, unit TEXT DEFAULT '',
      start_date TEXT NOT NULL, end_date TEXT DEFAULT '',
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, run_type TEXT DEFAULT 'interval',
      sets INTEGER DEFAULT 1, work_distance REAL DEFAULT 0,
      work_unit TEXT DEFAULT 'km', rest_minutes REAL DEFAULT 2,
      description TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
    CREATE TABLE IF NOT EXISTS generated_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, goal TEXT DEFAULT '',
      start_date TEXT DEFAULT '', end_date TEXT DEFAULT '',
      plan_data TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);
  await db.save();

  return db;
}

export async function getDb(): Promise<DatabaseWrapper> {
  if (!db) throw new Error('Database not initialized');
  await db.save();
  return db;
}

export { DatabaseWrapper };
