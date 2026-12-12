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
import { filterAndGroupByLot, parseExcelBuffer } from "../excel.js";
import { EXCEL_COLUMNS, ImportBatchRecord } from "../types.js";

export const importRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024 },
});

const AUTO_STATUS_COLORS = [
  "blue",
  "amber",
  "sky",
  "violet",
  "orange",
  "cyan",
  "emerald",
  "rose",
  "pink",
];

function decodeFilename(name: string): string {
  try {
    const decoded = Buffer.from(name, "latin1").toString("utf8");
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
    return String(raw)
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return null;
}

function normalizeText(s: string | null | undefined): string {
  return (s ?? "").trim().toLowerCase();
}

function makeChronologicalTimestamp(
  baseDate: string,
  sequenceIndex: number
): string {
  const totalSec = 9 * 3600 + sequenceIndex; // Start at 09:00:00 and increment by 1s per sheet occurrence
  const hh = String(Math.floor(totalSec / 3600) % 24).padStart(2, "0");
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const ss = String(totalSec % 60).padStart(2, "0");
  return `${baseDate} ${hh}:${mm}:${ss}`;
}

importRouter.post("/preview", upload.single("file"), (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "กรุณาเลือกไฟล์ Excel (.xlsx / .xls / .csv)" });
      return;
    }

    const requestedSheets = parseJsonStringArray(req.body?.sheetNames) ?? undefined;
    const sheetOrder =
      String(req.body?.sheetOrder || "ltr") === "rtl" ? "rtl" : "ltr";
    const useSavedFilter = String(req.body?.useSavedFilter ?? "false") === "true";

    const parsed = parseExcelBuffer(req.file.buffer, {
      sheetNames: requestedSheets,
      sheetOrder,
    });
    const saved = getSettings().importFilter;

    let custCodes: string[];
    let attenDisps: string[];

    if (useSavedFilter) {
      // Only auto-apply saved filter if any saved value actually exists in this file, OR keep saved filter if not empty
      custCodes = saved.custCodes;
      attenDisps = saved.attenDisps;
    } else {
      custCodes = parseJsonStringArray(req.body?.custCodes) ?? [];
      attenDisps = parseJsonStringArray(req.body?.attenDisps) ?? [];
    }

    const { groups, matchedRawRows, repeatedAcrossSheets } = filterAndGroupByLot(
      parsed.rows,
      custCodes,
      attenDisps
    );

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

    if (groups.length > 0) {
      const checkStmt = db.prepare(
        `SELECT l.id, l."Lot", l."Holdtime", l."Aging_DC",
                s.name AS status_name,
                (SELECT COUNT(*) FROM lot_history h WHERE h.lot_id = l.id) AS history_count,
                (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id) AS attachment_count
         FROM lots l
         LEFT JOIN statuses s ON s.id = l.current_status_id
         WHERE l."Lot" = ?`
      );
      for (const group of groups) {
        const hit = checkStmt.get(group.lot) as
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
    let estimatedHistoryEntries = 0;

    for (const group of groups) {
      if (existingMap.has(group.lot)) existingCount += 1;
      else newCount += 1;

      let prevKey = "";
      for (const occ of group.occurrences) {
        if (!occ.importedStatus && !occ.importedComment) continue;
        const k = `${normalizeText(occ.importedStatus)}||${normalizeText(occ.importedComment)}`;
        if (k !== prevKey) {
          estimatedHistoryEntries += 1;
          prevKey = k;
        }
      }
    }

    const previewRows = groups.slice(0, 40).map((group) => {
      const row = group.latestRow;
      const ex = existingMap.get(group.lot);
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
        occurrencesCount: group.occurrences.length,
        latestSheet: row.sheetName,
        existingStatusName: ex?.status_name ?? null,
        existingHistoryCount: ex?.history_count ?? 0,
        existingAttachmentCount: ex?.attachment_count ?? 0,
        prevHoldtime: ex?.Holdtime ?? null,
      };
    });

    res.json({
      filename: decodeFilename(req.file.originalname),
      sheetNames: parsed.sheetNames,
      sheetsInfo: parsed.sheetsInfo,
      selectedSheets: parsed.selectedSheets,
      sheetOrder: parsed.sheetOrder,
      reportDate: parsed.reportDate,
      headerRowIndex: parsed.headerRowIndex,
      detectedColumns: parsed.detectedColumns,
      missingColumns: parsed.missingColumns,
      hasStatusOrCommentColumns: parsed.hasStatusOrCommentColumns,
      skippedSummaryRows: parsed.skippedSummaryRows,
      forwardFilledRows: parsed.forwardFilledRows,
      totalRows: parsed.totalRows,
      distinctCustCodes: parsed.distinctCustCodes,
      distinctAttenDisps: parsed.distinctAttenDisps,
      appliedFilter: { custCodes, attenDisps },
      summary: {
        matchedRawRows,
        matchedUniqueLots: groups.length,
        repeatedAcrossSheets,
        newCount,
        existingCount,
        estimatedHistoryEntries,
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

    const requestedSheets = parseJsonStringArray(req.body?.sheetNames) ?? undefined;
    const sheetOrder =
      String(req.body?.sheetOrder || "ltr") === "rtl" ? "rtl" : "ltr";
    const custCodes = parseJsonStringArray(req.body?.custCodes) ?? [];
    const attenDisps = parseJsonStringArray(req.body?.attenDisps) ?? [];
    const fallbackImportDate = String(req.body?.importDate || getLocalDate()).slice(
      0,
      10
    );
    const saveFilterAsDefault =
      String(req.body?.saveFilterAsDefault ?? "false") === "true";
    const importExistingStatusComment =
      String(req.body?.importExistingStatusComment ?? "false") === "true";

    const parsed = parseExcelBuffer(req.file.buffer, {
      sheetNames: requestedSheets,
      sheetOrder,
    });
    const { groups } = filterAndGroupByLot(parsed.rows, custCodes, attenDisps);

    if (groups.length === 0) {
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
      "first_seen_date = CASE WHEN ? < first_seen_date THEN ? ELSE first_seen_date END",
      "last_seen_date = CASE WHEN ? > last_seen_date THEN ? ELSE last_seen_date END",
      "excel_updated_at = ?",
      "last_batch_id = ?",
    ].join(", ");

    const updateLotStmt = db.prepare(`UPDATE lots SET ${updateSetSql} WHERE id = ?`);

    const findLotStmt = db.prepare(`SELECT id FROM lots WHERE "Lot" = ?`);

    const getLatestHistoryStmt = db.prepare(
      `SELECT COALESCE(s.name, h.status_name_snapshot) AS status_name, h.comment
       FROM lot_history h
       LEFT JOIN statuses s ON s.id = h.status_id
       WHERE h.lot_id = ?
       ORDER BY h.created_at DESC, h.id DESC
       LIMIT 1`
    );

    const findStatusByNameStmt = db.prepare(
      "SELECT id, name, color FROM statuses WHERE LOWER(name) = LOWER(?)"
    );
    const countStatusesStmt = db.prepare("SELECT COUNT(*) AS cnt FROM statuses");
    const createStatusStmt = db.prepare(
      `INSERT INTO statuses (name, color, is_closed, sort_order, is_active)
       VALUES (?, ?, 0, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM statuses), 1)`
    );
    const insertHistoryStmt = db.prepare(
      `INSERT INTO lot_history (
        lot_id, status_id, status_name_snapshot, status_color_snapshot,
        comment, holdtime_snapshot, aging_dc_snapshot, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let insertedRows = 0;
    let updatedRows = 0;
    let importedHistoryCount = 0;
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
          fallbackImportDate,
          parsed.totalRows,
          groups.length,
          JSON.stringify({
            custCodes,
            attenDisps,
            sheetsCount: parsed.selectedSheets.length,
            sheetOrder,
          }),
          now
        );

      batchId = Number(batchResult.lastInsertRowid);

      for (const group of groups) {
        const latest = group.latestRow;
        const firstDate = group.firstSeenDate ?? fallbackImportDate;
        const lastDate = group.lastSeenDate ?? fallbackImportDate;

        const existing = findLotStmt.get(group.lot) as { id: number } | undefined;
        let lotId: number;

        if (existing) {
          // Overwrite ONLY Excel columns + seen dates; History, Status, PDF remain 100% preserved!
          const updateParams = [
            ...nonLotCols.map((c) => latest.data[c]),
            firstDate,
            firstDate,
            lastDate,
            lastDate,
            now,
            batchId,
            existing.id,
          ];
          updateLotStmt.run(...updateParams);
          lotId = existing.id;
          updatedRows += 1;
        } else {
          const insertParams = [
            ...EXCEL_COLUMNS.map((c) => latest.data[c]),
            firstDate,
            lastDate,
            now,
            batchId,
            batchId,
            now,
          ];
          const resInsert = insertLotStmt.run(...insertParams);
          lotId = Number(resInsert.lastInsertRowid);
          insertedRows += 1;
        }

        // Merge Status + Comment chronologically across sheets (deduplicating identical consecutive entries)
        if (importExistingStatusComment) {
          const prevHist = getLatestHistoryStmt.get(lotId) as
            | { status_name: string; comment: string }
            | undefined;

          let lastStatusNorm = normalizeText(prevHist?.status_name);
          let lastCommentNorm = normalizeText(prevHist?.comment);
          let addedForLot = 0;

          group.occurrences.forEach((occ, idx) => {
            const stText = occ.importedStatus.trim();
            const cmText = occ.importedComment.trim();
            if (!stText && !cmText) return;

            const stNorm = normalizeText(stText);
            const cmNorm = normalizeText(cmText);
            if (stNorm === lastStatusNorm && cmNorm === lastCommentNorm) {
              return; // Unchanged from previous sheet/entry -> skip duplicate
            }

            let statusId: number | null = null;
            let statusNameSnap = "";
            let statusColorSnap = "slate";

            if (stText) {
              let st = findStatusByNameStmt.get(stText) as
                | { id: number; name: string; color: string }
                | undefined;
              if (!st) {
                const countRow = countStatusesStmt.get() as { cnt: number };
                const color =
                  AUTO_STATUS_COLORS[countRow.cnt % AUTO_STATUS_COLORS.length];
                const created = createStatusStmt.run(stText, color);
                st = {
                  id: Number(created.lastInsertRowid),
                  name: stText,
                  color,
                };
              }
              statusId = st.id;
              statusNameSnap = st.name;
              statusColorSnap = st.color;
            }

            const entryDate = occ.sheetDate ?? fallbackImportDate;
            const entryTimestamp =
              group.occurrences.length > 1 || occ.sheetDate
                ? makeChronologicalTimestamp(entryDate, idx)
                : now;

            insertHistoryStmt.run(
              lotId,
              statusId,
              statusNameSnap,
              statusColorSnap,
              cmText,
              occ.data.Holdtime || "",
              occ.data.Aging_DC || "",
              entryTimestamp,
              entryTimestamp
            );

            lastStatusNorm = stNorm;
            lastCommentNorm = cmNorm;
            addedForLot += 1;
            importedHistoryCount += 1;
          });

          if (addedForLot > 0) {
            syncLotLatestFromHistory(lotId);
          }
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
      matchedRows: groups.length,
      importedHistoryCount,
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
    .get(batchId) as unknown as ImportBatchRecord | undefined;

  if (!batch) {
    res.status(404).json({ error: "ไม่พบประวัติการนำเข้านี้" });
    return;
  }

  const force = String(req.query.force ?? "false") === "true";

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
