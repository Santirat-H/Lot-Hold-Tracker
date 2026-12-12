import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import {
  db,
  getLocalDate,
  getLocalTimestamp,
  getSettings,
  PDF_DIR,
  saveSettings,
  syncLotLatestFromHistory,
} from "../db.js";
import { filterAndDedupeRows, parseExcelBuffer } from "../excel.js";
import { EXCEL_COLUMNS, ImportBatchRecord } from "../types.js";

export const importRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
});

function decodeFilename(name: string): string {
  try {
    const decoded = Buffer.from(name, "latin1").toString("utf8");
    // Use decoded if it looks valid and original had non-ASCII bytes
    if (/[^\x00-\x7F]/.test(name) && !decoded.includes("\uFFFD")) {
      return decoded;
    }
  } catch {
    // ignore
  }
  return name;
}

function parseJsonStringArray(raw: unknown): string[] | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (Array.isArray(raw)) return raw.map((v) => String(v).trim()).filter(Boolean);
  try {
    const parsed = JSON.parse(String(raw));
    if (Array.isArray(parsed)) {
      return parsed.map((v) => String(v).trim()).filter(Boolean);
    }
  } catch {
    // fallback comma-separated
    return String(raw)
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return null;
}

importRouter.post("/preview", upload.single("file"), (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "กรุณาเลือกไฟล์ Excel (.xlsx / .xls / .csv)" });
      return;
    }

    const sheetName = req.body?.sheetName ? String(req.body.sheetName) : undefined;
    const useSavedFilter = String(req.body?.useSavedFilter ?? "false") === "true";

    const parsed = parseExcelBuffer(req.file.buffer, sheetName);
    const saved = getSettings().importFilter;

    let custCodes: string[];
    let attenDisps: string[];

    if (useSavedFilter) {
      custCodes = saved.custCodes;
      attenDisps = saved.attenDisps;
    } else {
      custCodes = parseJsonStringArray(req.body?.custCodes) ?? [];
      attenDisps = parseJsonStringArray(req.body?.attenDisps) ?? [];
    }

    const { matched, duplicatesInFile } = filterAndDedupeRows(
      parsed.rows,
      custCodes,
      attenDisps
    );

    // Check which matched lots already exist in DB
    const existingMap = new Map<
      string,
      {
        id: number;
        status_name: string | null;
        history_count: number;
        attachment_count: number;
        Holdtime: string;
        Aging_DC: string;
      }
    >();

    if (matched.length > 0) {
      const checkStmt = db.prepare(
        `SELECT l.id, l."Lot", l."Holdtime", l."Aging_DC",
                s.name AS status_name,
                (SELECT COUNT(*) FROM lot_history h WHERE h.lot_id = l.id) AS history_count,
                (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id) AS attachment_count
         FROM lots l
         LEFT JOIN statuses s ON s.id = l.current_status_id
         WHERE l."Lot" = ?`
      );
      for (const row of matched) {
        const hit = checkStmt.get(row.data.Lot) as
          | {
              id: number;
              Lot: string;
              Holdtime: string;
              Aging_DC: string;
              status_name: string | null;
              history_count: number;
              attachment_count: number;
            }
          | undefined;
        if (hit) {
          existingMap.set(hit.Lot, hit);
        }
      }
    }

    let newCount = 0;
    let existingCount = 0;

    const previewRows = matched.slice(0, 40).map((row) => {
      const ex = existingMap.get(row.data.Lot);
      return {
        action: ex ? ("update" as const) : ("insert" as const),
        Lot: row.data.Lot,
        Cust_Assy_Lot: row.data.Cust_Assy_Lot,
        Cust_Code: row.data.Cust_Code,
        ATTEN_DISP: row.data.ATTEN_DISP,
        Package_Code: row.data.Package_Code,
        Product_No: row.data.Product_No,
        Operation_Code: row.data.Operation_Code,
        Qtyin: row.data.Qtyin,
        Holddate: row.data.Holddate,
        Holdtime: row.data.Holdtime,
        Aging_DC: row.data.Aging_DC,
        Reason: row.data.Reason,
        importedStatus: row.importedStatus,
        importedComment: row.importedComment,
        existingStatusName: ex?.status_name ?? null,
        existingHistoryCount: ex?.history_count ?? 0,
        existingAttachmentCount: ex?.attachment_count ?? 0,
        prevHoldtime: ex?.Holdtime ?? null,
      };
    });

    for (const row of matched) {
      if (existingMap.has(row.data.Lot)) existingCount += 1;
      else newCount += 1;
    }

    res.json({
      filename: decodeFilename(req.file.originalname),
      sheetNames: parsed.sheetNames,
      selectedSheet: parsed.selectedSheet,
      headerRowIndex: parsed.headerRowIndex,
      detectedColumns: parsed.detectedColumns,
      missingColumns: parsed.missingColumns,
      hasStatusOrCommentColumns: parsed.hasStatusOrCommentColumns,
      totalRows: parsed.totalRows,
      distinctCustCodes: parsed.distinctCustCodes,
      distinctAttenDisps: parsed.distinctAttenDisps,
      appliedFilter: { custCodes, attenDisps },
      summary: {
        matchedRows: matched.length,
        duplicatesInFile,
        newCount,
        existingCount,
      },
      previewRows,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "อ่านไฟล์ Excel ไม่สำเร็จ";
    res.status(400).json({ error: message });
  }
});

importRouter.post("/commit", upload.single("file"), (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "กรุณาเลือกไฟล์ Excel" });
      return;
    }

    const sheetName = req.body?.sheetName ? String(req.body.sheetName) : undefined;
    const custCodes = parseJsonStringArray(req.body?.custCodes) ?? [];
    const attenDisps = parseJsonStringArray(req.body?.attenDisps) ?? [];
    const importDate = String(req.body?.importDate || getLocalDate()).slice(0, 10);
    const saveFilterAsDefault = String(req.body?.saveFilterAsDefault ?? "false") === "true";
    const importExistingStatusComment =
      String(req.body?.importExistingStatusComment ?? "false") === "true";

    const parsed = parseExcelBuffer(req.file.buffer, sheetName);
    const { matched, duplicatesInFile } = filterAndDedupeRows(
      parsed.rows,
      custCodes,
      attenDisps
    );

    if (matched.length === 0) {
      res.status(400).json({ error: "ไม่มีแถวข้อมูลที่ตรงกับเงื่อนไขการกรอง" });
      return;
    }

    const filename = decodeFilename(req.file.originalname);
    const now = getLocalTimestamp();

    const nonLotCols = EXCEL_COLUMNS.filter((c) => c !== "Lot");
    const insertColNames = [
      ...EXCEL_COLUMNS.map((c) => `"${c}"`),
      "first_seen_date",
      "last_seen_date",
      "excel_updated_at",
      "first_batch_id",
      "last_batch_id",
      "created_at",
    ];
    const insertPlaceholders = insertColNames.map(() => "?").join(", ");

    const insertLotStmt = db.prepare(
      `INSERT INTO lots (${insertColNames.join(", ")}) VALUES (${insertPlaceholders})`
    );

    const updateSetSql = [
      ...nonLotCols.map((c) => `"${c}" = ?`),
      "last_seen_date = ?",
      "excel_updated_at = ?",
      "last_batch_id = ?",
    ].join(", ");

    const updateLotStmt = db.prepare(`UPDATE lots SET ${updateSetSql} WHERE id = ?`);

    const findLotStmt = db.prepare(
      `SELECT id, (SELECT COUNT(*) FROM lot_history h WHERE h.lot_id = lots.id) AS history_count FROM lots WHERE "Lot" = ?`
    );

    const findStatusByNameStmt = db.prepare(
      "SELECT id, name, color FROM statuses WHERE LOWER(name) = LOWER(?)"
    );
    const createStatusStmt = db.prepare(
      "INSERT INTO statuses (name, color, is_closed, sort_order, is_active) VALUES (?, 'slate', 0, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM statuses), 1)"
    );
    const insertHistoryStmt = db.prepare(
      `INSERT INTO lot_history (
        lot_id, status_id, status_name_snapshot, status_color_snapshot,
        comment, holdtime_snapshot, aging_dc_snapshot, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let insertedRows = 0;
    let updatedRows = 0;
    let batchId = 0;

    db.exec("BEGIN IMMEDIATE");
    try {
      const batchResult = db
        .prepare(
          `INSERT INTO import_batches (
            filename, import_date, total_rows, matched_rows,
            inserted_rows, updated_rows, filter_json, created_at
          ) VALUES (?, ?, ?, ?, 0, 0, ?, ?)`
        )
        .run(
          filename,
          importDate,
          parsed.totalRows,
          matched.length,
          JSON.stringify({ custCodes, attenDisps, sheet: parsed.selectedSheet }),
          now
        );

      batchId = Number(batchResult.lastInsertRowid);

      for (const row of matched) {
        const existing = findLotStmt.get(row.data.Lot) as
          | { id: number; history_count: number }
          | undefined;

        let lotId: number;

        if (existing) {
          // Overwrite ONLY Excel columns + last_seen_date; History, Status, PDF stay 100% intact!
          const updateParams = [
            ...nonLotCols.map((c) => row.data[c]),
            importDate,
            now,
            batchId,
            existing.id,
          ];
          updateLotStmt.run(...updateParams);
          lotId = existing.id;
          updatedRows += 1;
        } else {
          const insertParams = [
            ...EXCEL_COLUMNS.map((c) => row.data[c]),
            importDate,
            importDate,
            now,
            batchId,
            batchId,
            now,
          ];
          const resInsert = insertLotStmt.run(...insertParams);
          lotId = Number(resInsert.lastInsertRowid);
          insertedRows += 1;
        }

        // Optional migration of existing Status/Comment columns from personal Excel
        if (
          importExistingStatusComment &&
          (!existing || existing.history_count === 0) &&
          (row.importedStatus || row.importedComment)
        ) {
          let statusId: number | null = null;
          let statusNameSnap = "";
          let statusColorSnap = "slate";

          if (row.importedStatus) {
            let st = findStatusByNameStmt.get(row.importedStatus) as
              | { id: number; name: string; color: string }
              | undefined;
            if (!st) {
              const created = createStatusStmt.run(row.importedStatus);
              st = {
                id: Number(created.lastInsertRowid),
                name: row.importedStatus,
                color: "slate",
              };
            }
            statusId = st.id;
            statusNameSnap = st.name;
            statusColorSnap = st.color;
          }

          insertHistoryStmt.run(
            lotId,
            statusId,
            statusNameSnap,
            statusColorSnap,
            row.importedComment,
            row.data.Holdtime || "",
            row.data.Aging_DC || "",
            now,
            now
          );
          syncLotLatestFromHistory(lotId);
        }
      }

      db.prepare(
        "UPDATE import_batches SET inserted_rows = ?, updated_rows = ? WHERE id = ?"
      ).run(insertedRows, updatedRows, batchId);

      if (saveFilterAsDefault) {
        saveSettings({ importFilter: { custCodes, attenDisps } });
      }

      db.exec("COMMIT");
    } catch (txErr) {
      db.exec("ROLLBACK");
      throw txErr;
    }

    const batch = db
      .prepare("SELECT * FROM import_batches WHERE id = ?")
      .get(batchId) as unknown as ImportBatchRecord;

    res.status(201).json({
      batch,
      insertedRows,
      updatedRows,
      matchedRows: matched.length,
      duplicatesInFile,
    });
  } catch (err) {
    console.error("POST /api/import/commit error:", err);
    const message = err instanceof Error ? err.message : "นำเข้าไฟล์ Excel ไม่สำเร็จ";
    res.status(400).json({ error: message });
  }
});

importRouter.get("/batches", (_req, res) => {
  const batches = db
    .prepare("SELECT * FROM import_batches ORDER BY id DESC LIMIT 30")
    .all() as unknown as ImportBatchRecord[];
  res.json({ batches });
});

importRouter.delete("/batches/:id", (req, res) => {
  const batchId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(batchId)) {
    res.status(400).json({ error: "Invalid batch ID" });
    return;
  }

  const batch = db
    .prepare("SELECT * FROM import_batches WHERE id = ?")
    .get(batchId) as ImportBatchRecord | undefined;

  if (!batch) {
    res.status(404).json({ error: "ไม่พบประวัติการนำเข้านี้" });
    return;
  }

  const force = String(req.query.force ?? "false") === "true";

  // Find lots newly created in this batch
  const newLots = db
    .prepare(
      `SELECT l.id,
              (SELECT COUNT(*) FROM lot_history h WHERE h.lot_id = l.id) AS history_count,
              (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id) AS attachment_count
       FROM lots l
       WHERE l.first_batch_id = ?`
    )
    .all(batchId) as Array<{
    id: number;
    history_count: number;
    attachment_count: number;
  }>;

  const toDeleteIds: number[] = [];
  let preservedWithActivity = 0;

  for (const row of newLots) {
    if (!force && (row.history_count > 0 || row.attachment_count > 0)) {
      preservedWithActivity += 1;
    } else {
      toDeleteIds.push(row.id);
    }
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const deleteLot = db.prepare("DELETE FROM lots WHERE id = ?");
    for (const id of toDeleteIds) {
      deleteLot.run(id);
    }
    db.prepare("DELETE FROM import_batches WHERE id = ?").run(batchId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  for (const id of toDeleteIds) {
    const lotPdfDir = path.join(PDF_DIR, String(id));
    if (fs.existsSync(lotPdfDir)) {
      fs.rmSync(lotPdfDir, { recursive: true, force: true });
    }
  }

  res.json({
    ok: true,
    deletedNewLots: toDeleteIds.length,
    preservedWithActivity,
  });
});
