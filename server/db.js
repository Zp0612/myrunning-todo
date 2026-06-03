const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const os = require('os');
const userDataDir = path.join(os.homedir(), 'AppData', 'Local', 'RunningHelper');
if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
const dbPath = path.join(userDataDir, 'data.db');

function saveToFile(db) {
  const data = db.export();
  fs.writeFileSync(dbPath, Buffer.from(data));
}

class DatabaseWrapper {
  constructor(sqlDb) {
    this._db = sqlDb;
  }

  prepare(sql) {
    const self = this;
    return {
      run(...params) {
        // Substitute parameters for batched exec (sql.js run+exec loses last_insert_rowid)
        let idx = 0;
        const subsql = sql.replace(/\?/g, () => {
          const val = params[idx++];
          if (val === null || val === undefined) return 'NULL';
          if (typeof val === 'number') return String(val);
          return "'" + String(val).replace(/'/g, "''") + "'";
        });
        const result = self._db.exec(subsql + "; SELECT last_insert_rowid() as id;");
        saveToFile(self._db);
        const idResult = result[result.length - 1];
        return {
          lastInsertRowid: idResult?.values?.[0]?.[0] ?? 0,
          changes: self._db.getRowsModified(),
        };
      },
      get(...params) {
        const stmt = self._db.prepare(sql);
        if (params.length > 0) stmt.bind(params);
        let row = null;
        if (stmt.step()) {
          row = stmt.getAsObject();
        }
        stmt.free();
        return row;
      },
      all(...params) {
        const stmt = self._db.prepare(sql);
        if (params.length > 0) stmt.bind(params);
        const rows = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        stmt.free();
        return rows;
      },
    };
  }

  exec(sql) {
    this._db.exec(sql);
    saveToFile(this._db);
  }
}

async function initDb() {
  const SQL = await initSqlJs();

  // Migrate old database from project dir to user data dir
  const oldDbPath = path.join(__dirname, '..', 'data.db');
  if (!fs.existsSync(dbPath) && fs.existsSync(oldDbPath)) {
    fs.copyFileSync(oldDbPath, dbPath);
  }

  let sqlDb;
  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath);
    sqlDb = new SQL.Database(buffer);
  } else {
    sqlDb = new SQL.Database();
  }

  const db = new DatabaseWrapper(sqlDb);
  db.exec(`
    CREATE TABLE IF NOT EXISTS training_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      goal TEXT DEFAULT '',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS planned_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      distance REAL DEFAULT 0,
      run_type TEXT DEFAULT 'easy',
      description TEXT DEFAULT '',
      completed INTEGER DEFAULT 0,
      FOREIGN KEY (plan_id) REFERENCES training_plans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS training_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      distance REAL NOT NULL,
      duration_minutes INTEGER NOT NULL,
      pace TEXT DEFAULT '',
      heart_rate_avg INTEGER DEFAULT 0,
      run_type TEXT DEFAULT 'easy',
      notes TEXT DEFAULT '',
      feeling INTEGER DEFAULT 3,
      plan_id INTEGER DEFAULT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      run_type TEXT DEFAULT 'interval',
      sets INTEGER DEFAULT 1,
      work_distance REAL DEFAULT 0,
      work_unit TEXT DEFAULT 'km',
      rest_minutes REAL DEFAULT 2,
      description TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      goal_type TEXT NOT NULL,
      target_value REAL NOT NULL,
      current_value REAL DEFAULT 0,
      unit TEXT DEFAULT '',
      start_date TEXT NOT NULL,
      end_date TEXT DEFAULT '',
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS generated_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      goal TEXT DEFAULT '',
      start_date TEXT DEFAULT '',
      end_date TEXT DEFAULT '',
      plan_data TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  return db;
}

module.exports = { initDb };
