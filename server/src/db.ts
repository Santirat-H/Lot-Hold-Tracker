import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { AppSettingsPayload, EXCEL_COLUMNS } from "./types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, "../..");
export const DATA_DIR = path.join(PROJECT_ROOT, "data");
export const PDF_DIR = path.join(DATA_DIR, "pdfs");
export const DB_PATH = path.join(DATA_DIR, "app.db");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PDF_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

export const DEFAULT_VISIBLE_COLUMNS = [
  "Lot",
  "Cust_Assy_Lot",
  "Status",
  "Comment",
  "Holdtime",
  "Reason",
  "PDF",
  "HTML",
  "Excel",
];

const DEFAULT_STATUSES = [
  { name: "Wait Analysis", color: "blue", is_closed: 0, sort_order: 1 },
  { name: "In Progress", color: "sky", is_closed: 0, sort_order: 2 },
  { name: "Wait Customer", color: "amber", is_closed: 0, sort_order: 3 },
  { name: "Wait Retest", color: "violet", is_closed: 0, sort_order: 4 },
  { name: "Wait EIR / Doc", color: "orange", is_closed: 0, sort_order: 5 },
  { name: "Pending Release", color: "cyan", is_closed: 0, sort_order: 6 },
  { name: "Released", color: "emerald", is_closed: 1, sort_order: 7 },
  { name: "Scrap / Closed", color: "rose", is_closed: 1, sort_order: 8 },
];

export const DEFAULT_SETTINGS: AppSettingsPayload = {
  importFilter: {
    custCodes: [],
    attenDisps: [],
  },
  agingThresholds: {
    holdtimeWarn: 5,
    holdtimeDanger: 14,
    agingDcWarn: 7,
    agingDcDanger: 14,
  },
  visibleColumns: DEFAULT_VISIBLE_COLUMNS,
};

export function initDatabase(): void {
  const excelColDefs = EXCEL_COLUMNS.map((col) => {
    if (col === "Lot") {
      return `"Lot" TEXT NOT NULL UNIQUE`;
    }
    return `"${col}" TEXT NOT NULL DEFAULT ''`;
  }).join(",\n    ");

  db.exec(`
    CREATE TABLE IF NOT EXISTS statuses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT 'blue',
      is_closed INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      import_date TEXT NOT NULL,
      total_rows INTEGER NOT NULL DEFAULT 0,
      matched_rows INTEGER NOT NULL DEFAULT 0,
      inserted_rows INTEGER NOT NULL DEFAULT 0,
      updated_rows INTEGER NOT NULL DEFAULT 0,
      filter_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS lots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ${excelColDefs},
      first_seen_date TEXT NOT NULL,
      last_seen_date TEXT NOT NULL,
      excel_updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      first_batch_id INTEGER REFERENCES import_batches(id) ON DELETE SET NULL,
      last_batch_id INTEGER REFERENCES import_batches(id) ON DELETE SET NULL,
      current_status_id INTEGER REFERENCES statuses(id) ON DELETE SET NULL,
      latest_comment TEXT NOT NULL DEFAULT '',
      latest_updated_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS lot_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
      status_id INTEGER REFERENCES statuses(id) ON DELETE SET NULL,
      status_name_snapshot TEXT NOT NULL DEFAULT '',
      status_color_snapshot TEXT NOT NULL DEFAULT 'slate',
      comment TEXT NOT NULL DEFAULT '',
      holdtime_snapshot TEXT NOT NULL DEFAULT '',
      aging_dc_snapshot TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS lot_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
      file_kind TEXT NOT NULL DEFAULT 'pdf',
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS folder_lots (
      folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
      lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
      added_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      PRIMARY KEY (folder_id, lot_id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_lots_lot ON lots("Lot");
    CREATE INDEX IF NOT EXISTS idx_lots_cust_assy_lot ON lots("Cust_Assy_Lot");
    CREATE INDEX IF NOT EXISTS idx_lots_cust_code ON lots("Cust_Code");
    CREATE INDEX IF NOT EXISTS idx_lots_atten_disp ON lots("ATTEN_DISP");
    CREATE INDEX IF NOT EXISTS idx_lots_status ON lots(current_status_id);
    CREATE INDEX IF NOT EXISTS idx_lots_first_seen ON lots(first_seen_date);
    CREATE INDEX IF NOT EXISTS idx_lots_last_seen ON lots(last_seen_date);
    CREATE INDEX IF NOT EXISTS idx_history_lot_id ON lot_history(lot_id, created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_attachments_lot_id ON lot_attachments(lot_id);
    CREATE INDEX IF NOT EXISTS idx_folder_lots_folder ON folder_lots(folder_id);
    CREATE INDEX IF NOT EXISTS idx_folder_lots_lot ON folder_lots(lot_id);
  `);

  // Safe migration for existing databases created before file_kind column existed
  const attCols = db
    .prepare("PRAGMA table_info(lot_attachments)")
    .all() as Array<{ name: string }>;
  if (!attCols.some((c) => c.name === "file_kind")) {
    db.exec("ALTER TABLE lot_attachments ADD COLUMN file_kind TEXT NOT NULL DEFAULT 'pdf';");
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_attachments_lot_kind ON lot_attachments(lot_id, file_kind);");

  // Seed default 8 statuses if empty
  const statusCount = db.prepare("SELECT COUNT(*) as cnt FROM statuses").get() as { cnt: number };
  if (statusCount.cnt === 0) {
    const insertStatus = db.prepare(
      "INSERT INTO statuses (name, color, is_closed, sort_order, is_active) VALUES (?, ?, ?, ?, 1)"
    );
    for (const s of DEFAULT_STATUSES) {
      insertStatus.run(s.name, s.color, s.is_closed, s.sort_order);
    }
  }

  // Seed default settings if missing
  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO app_settings (key, value_json) VALUES (?, ?)"
  );
  insertSetting.run("importFilter", JSON.stringify(DEFAULT_SETTINGS.importFilter));
  insertSetting.run("agingThresholds", JSON.stringify(DEFAULT_SETTINGS.agingThresholds));
  insertSetting.run("visibleColumnsV3", JSON.stringify(DEFAULT_SETTINGS.visibleColumns));
}

export function getSettings(): AppSettingsPayload {
  const rows = db.prepare("SELECT key, value_json FROM app_settings").all() as Array<{
    key: string;
    value_json: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value_json]));

  const parseOr = <T>(key: string, fallback: T): T => {
    const raw = map.get(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };

  return {
    importFilter: parseOr("importFilter", DEFAULT_SETTINGS.importFilter),
    agingThresholds: parseOr("agingThresholds", DEFAULT_SETTINGS.agingThresholds),
    visibleColumns: parseOr("visibleColumnsV3", DEFAULT_SETTINGS.visibleColumns),
  };
}

export function saveSettings(partial: Partial<AppSettingsPayload>): AppSettingsPayload {
  const upsert = db.prepare(
    "INSERT INTO app_settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json"
  );
  if (partial.importFilter !== undefined) {
    upsert.run("importFilter", JSON.stringify(partial.importFilter));
  }
  if (partial.agingThresholds !== undefined) {
    upsert.run("agingThresholds", JSON.stringify(partial.agingThresholds));
  }
  if (partial.visibleColumns !== undefined) {
    upsert.run("visibleColumnsV3", JSON.stringify(partial.visibleColumns));
  }
  return getSettings();
}

export function syncLotLatestFromHistory(lotId: number): void {
  const latest = db
    .prepare(
      `SELECT id, status_id, comment, created_at
       FROM lot_history
       WHERE lot_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 1`
    )
    .get(lotId) as
    | { id: number; status_id: number | null; comment: string; created_at: string }
    | undefined;

  if (latest) {
    db.prepare(
      `UPDATE lots
       SET current_status_id = ?, latest_comment = ?, latest_updated_at = ?
       WHERE id = ?`
    ).run(latest.status_id, latest.comment, latest.created_at, lotId);
  } else {
    db.prepare(
      `UPDATE lots
       SET current_status_id = NULL, latest_comment = '', latest_updated_at = NULL
       WHERE id = ?`
    ).run(lotId);
  }
}

export function getLatestImportDate(): string | null {
  const row = db
    .prepare("SELECT MAX(last_seen_date) as max_date FROM lots")
    .get() as { max_date: string | null };
  return row?.max_date ?? null;
}

export function getLocalTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

export function getLocalDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
