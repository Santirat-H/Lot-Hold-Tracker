import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import {
  db,
  getLatestImportDate,
  getLocalTimestamp,
  PDF_DIR,
  syncLotLatestFromHistory,
} from "../db.js";
import { EXCEL_COLUMNS, LotAttachmentRecord, LotHistoryRecord, LotRecord } from "../types.js";

export const lotsRouter = Router();

const NUMERIC_SORT_COLUMNS = new Set(["Qtyin", "Holdtime", "Cum_CYC", "Aging_DC"]);

const ALLOWED_SORT_COLUMNS = new Set<string>([
  ...EXCEL_COLUMNS,
  "first_seen_date",
  "last_seen_date",
  "latest_updated_at",
  "excel_updated_at",
  "status_name",
  "id",
]);

function getLotById(lotId: number): LotRecord | undefined {
  return db
    .prepare(
      `SELECT l.*,
              s.name AS status_name,
              s.color AS status_color,
              COALESCE(s.is_closed, 0) AS status_is_closed,
              (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id) AS attachment_count,
              (SELECT COUNT(*) FROM lot_history h WHERE h.lot_id = l.id) AS history_count,
              (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS primary_attachment_id,
              (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS primary_attachment_name
       FROM lots l
       LEFT JOIN statuses s ON s.id = l.current_status_id
       WHERE l.id = ?`
    )
    .get(lotId) as LotRecord | undefined;
}

function getLotHistory(lotId: number): LotHistoryRecord[] {
  return db
    .prepare(
      `SELECT h.id,
              h.lot_id,
              h.status_id,
              COALESCE(s.name, h.status_name_snapshot) AS status_name,
              COALESCE(s.color, h.status_color_snapshot) AS status_color,
              h.comment,
              h.holdtime_snapshot,
              h.aging_dc_snapshot,
              h.created_at,
              h.updated_at
       FROM lot_history h
       LEFT JOIN statuses s ON s.id = h.status_id
       WHERE h.lot_id = ?
       ORDER BY h.created_at DESC, h.id DESC`
    )
    .all(lotId) as unknown as LotHistoryRecord[];
}

function getLotAttachments(lotId: number): LotAttachmentRecord[] {
  return db
    .prepare(
      `SELECT id, lot_id, original_name, stored_name, file_size, mime_type, uploaded_at
       FROM lot_attachments
       WHERE lot_id = ?
       ORDER BY uploaded_at DESC, id DESC`
    )
    .all(lotId) as unknown as LotAttachmentRecord[];
}

lotsRouter.get("/", (req, res) => {
  try {
    const tab = String(req.query.tab || "all");
    const search = String(req.query.search || "").trim();
    const custCodesParam = String(req.query.custCodes || "").trim();
    const attenDispsParam = String(req.query.attenDisps || "").trim();
    const statusIdsParam = String(req.query.statusIds || "").trim();
    const hasPdf = String(req.query.hasPdf || "all");
    const dateFieldParam = String(req.query.dateField || "first_seen_date");
    const dateFrom = String(req.query.dateFrom || "").trim();
    const dateTo = String(req.query.dateTo || "").trim();
    const sortByParam = String(req.query.sortBy || "id");
    const sortDirParam = String(req.query.sortDir || "desc").toLowerCase();
    const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
    const pageSize = Math.min(
      500,
      Math.max(10, Number.parseInt(String(req.query.pageSize || "50"), 10) || 50)
    );

    const latestImportDate = getLatestImportDate();

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    // Quick Tab conditions
    if (tab === "blank") {
      conditions.push("l.current_status_id IS NULL");
    } else if (tab === "today") {
      if (latestImportDate) {
        conditions.push("l.first_seen_date = ?");
        params.push(latestImportDate);
      } else {
        conditions.push("1 = 0");
      }
    } else if (tab === "active") {
      conditions.push("l.current_status_id IS NOT NULL AND COALESCE(s.is_closed, 0) = 0");
    } else if (tab === "missing_latest") {
      if (latestImportDate) {
        conditions.push("l.last_seen_date < ? AND COALESCE(s.is_closed, 0) = 0");
        params.push(latestImportDate);
      } else {
        conditions.push("1 = 0");
      }
    } else if (tab === "closed") {
      conditions.push("COALESCE(s.is_closed, 0) = 1");
    }

    // Search
    if (search) {
      const like = `%${search}%`;
      conditions.push(
        `(l."Lot" LIKE ? OR l."Cust_Assy_Lot" LIKE ? OR l."Wafer_Lot_No" LIKE ? OR l."Product_No" LIKE ? OR l."Package_Code" LIKE ? OR l."Cust_Code" LIKE ? OR l."Reason" LIKE ? OR l."Reason_Detail" LIKE ? OR l."EIR" LIKE ? OR l."ATTEN_DISP" LIKE ? OR l.latest_comment LIKE ?)`
      );
      for (let i = 0; i < 11; i++) params.push(like);
    }

    // Cust_Code multi-filter
    if (custCodesParam) {
      const values = custCodesParam
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      if (values.length > 0) {
        conditions.push(`l."Cust_Code" IN (${values.map(() => "?").join(",")})`);
        params.push(...values);
      }
    }

    // ATTEN_DISP multi-filter
    if (attenDispsParam) {
      const values = attenDispsParam
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      if (values.length > 0) {
        conditions.push(`l."ATTEN_DISP" IN (${values.map(() => "?").join(",")})`);
        params.push(...values);
      }
    }

    // Status multi-filter (supports "none" for blank)
    if (statusIdsParam) {
      const tokens = statusIdsParam
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      const includeBlank = tokens.includes("none");
      const numericIds = tokens
        .filter((v) => v !== "none")
        .map((v) => Number.parseInt(v, 10))
        .filter((n) => Number.isFinite(n));

      const statusParts: string[] = [];
      if (includeBlank) statusParts.push("l.current_status_id IS NULL");
      if (numericIds.length > 0) {
        statusParts.push(
          `l.current_status_id IN (${numericIds.map(() => "?").join(",")})`
        );
        params.push(...numericIds);
      }
      if (statusParts.length > 0) {
        conditions.push(`(${statusParts.join(" OR ")})`);
      }
    }

    // PDF filter
    if (hasPdf === "yes") {
      conditions.push("EXISTS (SELECT 1 FROM lot_attachments a WHERE a.lot_id = l.id)");
    } else if (hasPdf === "no") {
      conditions.push("NOT EXISTS (SELECT 1 FROM lot_attachments a WHERE a.lot_id = l.id)");
    }

    // Date range filter
    const validDateFields = new Set(["first_seen_date", "last_seen_date", "Holddate"]);
    const dateCol = validDateFields.has(dateFieldParam)
      ? dateFieldParam === "Holddate"
        ? `substr(l."Holddate", 1, 10)`
        : `l.${dateFieldParam}`
      : "l.first_seen_date";

    if (dateFrom) {
      conditions.push(`${dateCol} >= ?`);
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push(`${dateCol} <= ?`);
      params.push(dateTo);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    // Sorting
    const sortBy = ALLOWED_SORT_COLUMNS.has(sortByParam) ? sortByParam : "id";
    const sortDir = sortDirParam === "asc" ? "ASC" : "DESC";

    let orderExpr: string;
    if (sortBy === "status_name") {
      orderExpr = `COALESCE(s.sort_order, 9999) ${sortDir}, l.id DESC`;
    } else if (NUMERIC_SORT_COLUMNS.has(sortBy)) {
      orderExpr = `CAST(NULLIF(l."${sortBy}", '') AS REAL) ${sortDir}, l.id DESC`;
    } else if ((EXCEL_COLUMNS as readonly string[]).includes(sortBy)) {
      orderExpr = `l."${sortBy}" ${sortDir}, l.id DESC`;
    } else {
      orderExpr = `l.${sortBy} ${sortDir}, l.id DESC`;
    }

    const totalRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM lots l
         LEFT JOIN statuses s ON s.id = l.current_status_id
         ${whereSql}`
      )
      .get(...params) as { cnt: number };

    const total = totalRow?.cnt ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const items = db
      .prepare(
        `SELECT l.*,
                s.name AS status_name,
                s.color AS status_color,
                COALESCE(s.is_closed, 0) AS status_is_closed,
                (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id) AS attachment_count,
                (SELECT COUNT(*) FROM lot_history h WHERE h.lot_id = l.id) AS history_count,
                (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS primary_attachment_id,
                (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS primary_attachment_name
         FROM lots l
         LEFT JOIN statuses s ON s.id = l.current_status_id
         ${whereSql}
         ORDER BY ${orderExpr}
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as LotRecord[];

    // Compute live counts for all Quick Tabs
    const tabCountsRow = db
      .prepare(
        `SELECT
           COUNT(*) AS all_cnt,
           SUM(CASE WHEN l.current_status_id IS NULL THEN 1 ELSE 0 END) AS blank_cnt,
           SUM(CASE WHEN ? IS NOT NULL AND l.first_seen_date = ? THEN 1 ELSE 0 END) AS today_cnt,
           SUM(CASE WHEN l.current_status_id IS NOT NULL AND COALESCE(s.is_closed, 0) = 0 THEN 1 ELSE 0 END) AS active_cnt,
           SUM(CASE WHEN ? IS NOT NULL AND l.last_seen_date < ? AND COALESCE(s.is_closed, 0) = 0 THEN 1 ELSE 0 END) AS missing_latest_cnt,
           SUM(CASE WHEN COALESCE(s.is_closed, 0) = 1 THEN 1 ELSE 0 END) AS closed_cnt
         FROM lots l
         LEFT JOIN statuses s ON s.id = l.current_status_id`
      )
      .get(
        latestImportDate,
        latestImportDate,
        latestImportDate,
        latestImportDate
      ) as Record<string, number | null>;

    const custFacets = (
      db
        .prepare(
          `SELECT DISTINCT "Cust_Code" AS val FROM lots WHERE "Cust_Code" != '' ORDER BY "Cust_Code" ASC`
        )
        .all() as Array<{ val: string }>
    ).map((r) => r.val);

    const attenFacets = (
      db
        .prepare(
          `SELECT DISTINCT "ATTEN_DISP" AS val FROM lots WHERE "ATTEN_DISP" != '' ORDER BY "ATTEN_DISP" ASC`
        )
        .all() as Array<{ val: string }>
    ).map((r) => r.val);

    res.json({
      items,
      total,
      page: safePage,
      pageSize,
      totalPages,
      latestImportDate,
      tabCounts: {
        all: Number(tabCountsRow?.all_cnt ?? 0),
        blank: Number(tabCountsRow?.blank_cnt ?? 0),
        today: Number(tabCountsRow?.today_cnt ?? 0),
        active: Number(tabCountsRow?.active_cnt ?? 0),
        missing_latest: Number(tabCountsRow?.missing_latest_cnt ?? 0),
        closed: Number(tabCountsRow?.closed_cnt ?? 0),
      },
      facets: {
        custCodes: custFacets,
        attenDisps: attenFacets,
      },
    });
  } catch (err) {
    console.error("GET /api/lots error:", err);
    res.status(500).json({ error: "ไม่สามารถโหลดรายการ Lot ได้" });
  }
});

lotsRouter.get("/:id", (req, res) => {
  const lotId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(lotId)) {
    res.status(400).json({ error: "Invalid lot ID" });
    return;
  }

  const lot = getLotById(lotId);
  if (!lot) {
    res.status(404).json({ error: "ไม่พบข้อมูล Lot นี้" });
    return;
  }

  res.json({
    lot,
    history: getLotHistory(lotId),
    attachments: getLotAttachments(lotId),
  });
});

lotsRouter.post("/:id/history", (req, res) => {
  const lotId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(lotId)) {
    res.status(400).json({ error: "Invalid lot ID" });
    return;
  }

  const lot = getLotById(lotId);
  if (!lot) {
    res.status(404).json({ error: "ไม่พบข้อมูล Lot นี้" });
    return;
  }

  const statusIdRaw = req.body?.status_id;
  const statusId =
    statusIdRaw === null || statusIdRaw === undefined || statusIdRaw === ""
      ? null
      : Number.parseInt(String(statusIdRaw), 10);
  const comment = String(req.body?.comment ?? "").trim();

  if (statusId === null && !comment) {
    res.status(400).json({ error: "กรุณาเลือก Status หรือพิมพ์ Comment อย่างน้อย 1 อย่าง" });
    return;
  }

  let statusNameSnapshot = "";
  let statusColorSnapshot = "slate";
  if (statusId !== null) {
    const statusRow = db
      .prepare("SELECT id, name, color FROM statuses WHERE id = ?")
      .get(statusId) as { id: number; name: string; color: string } | undefined;
    if (!statusRow) {
      res.status(400).json({ error: "ไม่พบ Status ที่เลือก" });
      return;
    }
    statusNameSnapshot = statusRow.name;
    statusColorSnapshot = statusRow.color;
  }

  const now = getLocalTimestamp();
  db.prepare(
    `INSERT INTO lot_history (
      lot_id, status_id, status_name_snapshot, status_color_snapshot,
      comment, holdtime_snapshot, aging_dc_snapshot, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    lotId,
    statusId,
    statusNameSnapshot,
    statusColorSnapshot,
    comment,
    lot.Holdtime || "",
    lot.Aging_DC || "",
    now,
    now
  );

  syncLotLatestFromHistory(lotId);

  res.status(201).json({
    lot: getLotById(lotId),
    history: getLotHistory(lotId),
    attachments: getLotAttachments(lotId),
  });
});

lotsRouter.patch("/:id/history/:historyId", (req, res) => {
  const lotId = Number.parseInt(req.params.id, 10);
  const historyId = Number.parseInt(req.params.historyId, 10);
  if (!Number.isFinite(lotId) || !Number.isFinite(historyId)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const existing = db
    .prepare("SELECT * FROM lot_history WHERE id = ? AND lot_id = ?")
    .get(historyId, lotId) as
    | {
        id: number;
        status_id: number | null;
        status_name_snapshot: string;
        status_color_snapshot: string;
        comment: string;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: "ไม่พบรายการ History นี้" });
    return;
  }

  let statusId = existing.status_id;
  let statusNameSnapshot = existing.status_name_snapshot;
  let statusColorSnapshot = existing.status_color_snapshot;

  if (req.body?.status_id !== undefined) {
    const raw = req.body.status_id;
    if (raw === null || raw === "") {
      statusId = null;
      statusNameSnapshot = "";
      statusColorSnapshot = "slate";
    } else {
      const parsedId = Number.parseInt(String(raw), 10);
      const statusRow = db
        .prepare("SELECT id, name, color FROM statuses WHERE id = ?")
        .get(parsedId) as { id: number; name: string; color: string } | undefined;
      if (!statusRow) {
        res.status(400).json({ error: "ไม่พบ Status ที่เลือก" });
        return;
      }
      statusId = statusRow.id;
      statusNameSnapshot = statusRow.name;
      statusColorSnapshot = statusRow.color;
    }
  }

  const comment =
    req.body?.comment !== undefined
      ? String(req.body.comment).trim()
      : existing.comment;

  db.prepare(
    `UPDATE lot_history
     SET status_id = ?, status_name_snapshot = ?, status_color_snapshot = ?,
         comment = ?, updated_at = ?
     WHERE id = ? AND lot_id = ?`
  ).run(
    statusId,
    statusNameSnapshot,
    statusColorSnapshot,
    comment,
    getLocalTimestamp(),
    historyId,
    lotId
  );

  syncLotLatestFromHistory(lotId);

  res.json({
    lot: getLotById(lotId),
    history: getLotHistory(lotId),
    attachments: getLotAttachments(lotId),
  });
});

lotsRouter.delete("/:id/history/:historyId", (req, res) => {
  const lotId = Number.parseInt(req.params.id, 10);
  const historyId = Number.parseInt(req.params.historyId, 10);
  if (!Number.isFinite(lotId) || !Number.isFinite(historyId)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const result = db
    .prepare("DELETE FROM lot_history WHERE id = ? AND lot_id = ?")
    .run(historyId, lotId);

  if (result.changes === 0) {
    res.status(404).json({ error: "ไม่พบรายการ History นี้" });
    return;
  }

  syncLotLatestFromHistory(lotId);

  res.json({
    lot: getLotById(lotId),
    history: getLotHistory(lotId),
    attachments: getLotAttachments(lotId),
  });
});

lotsRouter.delete("/:id", (req, res) => {
  const lotId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(lotId)) {
    res.status(400).json({ error: "Invalid lot ID" });
    return;
  }

  const result = db.prepare("DELETE FROM lots WHERE id = ?").run(lotId);
  if (result.changes === 0) {
    res.status(404).json({ error: "ไม่พบ Lot นี้" });
    return;
  }

  const lotPdfDir = path.join(PDF_DIR, String(lotId));
  if (fs.existsSync(lotPdfDir)) {
    fs.rmSync(lotPdfDir, { recursive: true, force: true });
  }

  res.json({ ok: true });
});
