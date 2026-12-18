import fs from "node:fs";
import path from "node:path";
import initSqlJs from "sql.js";
import { SCHEMA_SQL } from "./schema.mjs";
import { importAllCsvs } from "./importCsv.mjs";

const DEFAULT_DB_PATH = path.join(process.cwd(), "db", "field-visit.db");

function getGlobalState() {
  if (!globalThis.__bdmSqlJsState) {
    globalThis.__bdmSqlJsState = {
      SQL: null,
      db: null,
      dbPath: null,
      initPromise: null,
      writeChain: Promise.resolve(),
    };
  }
  return globalThis.__bdmSqlJsState;
}

export function getDbPath() {
  return process.env.BDM_DB_PATH
    ? path.resolve(process.env.BDM_DB_PATH)
    : DEFAULT_DB_PATH;
}

/**
 * Atomically persist the full sql.js binary database to disk via temp file + fsync + rename.
 */
export function persistDatabaseSync(db, dbPath = getDbPath()) {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const binary = Buffer.from(db.export());
  const tmpPath = `${dbPath}.${process.pid}.tmp`;

  const fd = fs.openSync(tmpPath, "w");
  try {
    fs.writeFileSync(fd, binary);
    fs.fsyncSync(fd);
  } catch (err) {
    fs.closeSync(fd);
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
  fs.closeSync(fd);

  try {
    fs.renameSync(tmpPath, dbPath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}

async function loadSqlJs() {
  const state = getGlobalState();
  if (!state.SQL) {
    state.SQL = await initSqlJs({
      locateFile: (file) =>
        path.join(process.cwd(), "node_modules", "sql.js", "dist", file),
    });
  }
  return state.SQL;
}

function hasImportedData(db) {
  const stmt = db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'import_meta'"
  );
  const exists = stmt.step();
  stmt.free();
  if (!exists) {
    return false;
  }

  const countStmt = db.prepare("SELECT COUNT(*) AS cnt FROM outlets");
  countStmt.step();
  const row = countStmt.getAsObject();
  countStmt.free();
  return Number(row.cnt) > 0;
}

/**
 * Initialize or reload the persistent sql.js database.
 * If the database file does not exist on disk, bootstraps from `data/*.csv` and persists it.
 */
export async function getDb() {
  const state = getGlobalState();
  const targetPath = getDbPath();

  if (state.db && state.dbPath === targetPath) {
    return state.db;
  }

  if (state.initPromise && state.dbPath === targetPath) {
    return state.initPromise;
  }

  state.dbPath = targetPath;
  state.initPromise = (async () => {
    const SQL = await loadSqlJs();
    let db;

    if (fs.existsSync(targetPath)) {
      const fileBuffer = fs.readFileSync(targetPath);
      db = new SQL.Database(fileBuffer);
      db.run("PRAGMA foreign_keys = ON;");
      if (!hasImportedData(db)) {
        db.run(SCHEMA_SQL);
        importAllCsvs(db);
        persistDatabaseSync(db, targetPath);
      }
    } else {
      db = new SQL.Database();
      db.run(SCHEMA_SQL);
      importAllCsvs(db);
      persistDatabaseSync(db, targetPath);
    }

    state.db = db;
    return db;
  })();

  try {
    return await state.initPromise;
  } catch (err) {
    state.initPromise = null;
    state.db = null;
    throw err;
  }
}

/**
 * Clear the in-memory singleton handle (used in persistence tests to verify cold reload from disk).
 */
export function resetDbCache() {
  const state = getGlobalState();
  if (state.db) {
    state.db.close();
  }
  state.db = null;
  state.dbPath = null;
  state.initPromise = null;
}

/**
 * Execute a read query and return all rows as plain objects.
 */
export async function queryAll(sql, params = []) {
  const db = await getDb();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

/**
 * Execute a read query and return the first row or null.
 */
export async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return rows[0] ?? null;
}

/**
 * Run a serialized write transaction and flush atomically to disk before resolving.
 */
export async function withWriteTransaction(fn) {
  const state = getGlobalState();
  const runWrite = async () => {
    const db = await getDb();
    const targetPath = getDbPath();
    db.run("BEGIN TRANSACTION;");
    try {
      const result = await fn(db);
      db.run("COMMIT;");
      persistDatabaseSync(db, targetPath);
      return result;
    } catch (err) {
      try {
        db.run("ROLLBACK;");
      } catch {
        // Ignore rollback errors if transaction was not active.
      }
      throw err;
    }
  };

  const next = state.writeChain.then(runWrite, runWrite);
  state.writeChain = next.catch(() => {});
  return next;
}
