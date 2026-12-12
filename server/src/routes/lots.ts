import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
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
              (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'pdf' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS primary_attachment_id,
              (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'pdf' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS primary_attachment_name,
              (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'pdf' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS pdf_attachment_id,
              (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'pdf' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS pdf_attachment_name,
              (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'html' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS html_attachment_id,
              (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'html' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS html_attachment_name,
              (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'html') AS html_attachment_count,
              (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'excel' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS excel_attachment_id,
              (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'excel' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS excel_attachment_name,
              (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'excel') AS excel_attachment_count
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
      `SELECT id, lot_id, file_kind, original_name, stored_name, file_size, mime_type, uploaded_at
       FROM lot_attachments
       WHERE lot_id = ?
       ORDER BY uploaded_at DESC, id DESC`
    )
    .all(lotId) as unknown as LotAttachmentRecord[];
}

interface NormalizedListQuery {
  tab: string;
  folderId: number | null;
  search: string;
  custCodes: string[];
  attenDisps: string[];
  statusIds: string[];
  comments: string[];
  holdTimeTiers: string[];
  hasPdf: string;
  dateField: string;
  dateFrom: string;
  dateTo: string;
  sortBy: string;
  sortDir: "asc" | "desc";
  page: number;
  pageSize: number;
}

function toStringArray(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof input === "string" && input.trim()) {
    return input
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function parseListParams(source: Record<string, unknown>): NormalizedListQuery {
  const commentsRaw = source.comments;
  let comments: string[] = [];
  if (Array.isArray(commentsRaw)) {
    comments = commentsRaw.map((v) => String(v).trim()).filter(Boolean);
  } else if (typeof commentsRaw === "string" && commentsRaw.trim()) {
    try {
      const parsed = JSON.parse(commentsRaw);
      if (Array.isArray(parsed)) {
        comments = parsed.map((v) => String(v).trim()).filter(Boolean);
      } else {
        comments = [commentsRaw.trim()];
      }
    } catch {
      comments = [commentsRaw.trim()];
    }
  }

  const rawFolderId = source.folderId;
  const parsedFolderId =
    rawFolderId !== undefined && rawFolderId !== null && rawFolderId !== ""
      ? Number.parseInt(String(rawFolderId), 10)
      : NaN;

  return {
    tab: String(source.tab || "all"),
    folderId: Number.isFinite(parsedFolderId) ? parsedFolderId : null,
    search: String(source.search || "").trim(),
    custCodes: toStringArray(source.custCodes),
    attenDisps: toStringArray(source.attenDisps),
    statusIds: toStringArray(source.statusIds),
    comments,
    holdTimeTiers: toStringArray(source.holdTimeTiers),
    hasPdf: String(source.hasPdf || "all"),
    dateField: String(source.dateField || "first_seen_date"),
    dateFrom: String(source.dateFrom || "").trim(),
    dateTo: String(source.dateTo || "").trim(),
    sortBy: String(source.sortBy || "id"),
    sortDir:
      String(source.sortDir || "desc").toLowerCase() === "asc" ? "asc" : "desc",
    page: Math.max(1, Number.parseInt(String(source.page || "1"), 10) || 1),
    pageSize: Math.min(
      500,
      Math.max(10, Number.parseInt(String(source.pageSize || "50"), 10) || 50)
    ),
  };
}

function handleListLots(q: NormalizedListQuery, res: Response): void {
  try {
    const latestImportDate = getLatestImportDate();
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    // Scope to Improvement Folder if folderId is provided
    if (q.folderId !== null) {
      conditions.push(
        "EXISTS (SELECT 1 FROM folder_lots fl WHERE fl.folder_id = ? AND fl.lot_id = l.id)"
      );
      params.push(q.folderId);
    }

    // Quick Tab conditions
    if (q.tab === "blank") {
      conditions.push("l.current_status_id IS NULL");
    } else if (q.tab === "today") {
      if (latestImportDate) {
        conditions.push("l.first_seen_date = ?");
        params.push(latestImportDate);
      } else {
        conditions.push("1 = 0");
      }
    } else if (q.tab === "active") {
      conditions.push("l.current_status_id IS NOT NULL AND COALESCE(s.is_closed, 0) = 0");
    } else if (q.tab === "missing_latest") {
      if (latestImportDate) {
        conditions.push("l.last_seen_date < ? AND COALESCE(s.is_closed, 0) = 0");
        params.push(latestImportDate);
      } else {
        conditions.push("1 = 0");
      }
    } else if (q.tab === "closed") {
      conditions.push("COALESCE(s.is_closed, 0) = 1");
    }

    // Free-text Search
    if (q.search) {
      const like = `%${q.search}%`;
      conditions.push(
        `(l."Lot" LIKE ? OR l."Cust_Assy_Lot" LIKE ? OR l."Wafer_Lot_No" LIKE ? OR l."Product_No" LIKE ? OR l."Package_Code" LIKE ? OR l."Cust_Code" LIKE ? OR l."Reason" LIKE ? OR l."Reason_Detail" LIKE ? OR l."EIR" LIKE ? OR l."ATTEN_DISP" LIKE ? OR l.latest_comment LIKE ?)`
      );
      for (let i = 0; i < 11; i++) params.push(like);
    }

    // Cust_Code multi-filter
    if (q.custCodes.length > 0) {
      conditions.push(`l."Cust_Code" IN (${q.custCodes.map(() => "?").join(",")})`);
      params.push(...q.custCodes);
    }

    // ATTEN_DISP multi-filter
    if (q.attenDisps.length > 0) {
      conditions.push(`l."ATTEN_DISP" IN (${q.attenDisps.map(() => "?").join(",")})`);
      params.push(...q.attenDisps);
    }

    // Status multi-filter (supports "none" for blank)
    if (q.statusIds.length > 0) {
      const includeBlank = q.statusIds.includes("none");
      const numericIds = q.statusIds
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

    // Multi-select Comment filter across ALL comments in lot_history:
    // Uses EXISTS so even if a single Lot has 2+ matching comments in its history,
    // the Lot appears ONCE showing ONLY its latest Status (by timestamp)!
    if (q.comments.length > 0) {
      const placeholders = q.comments.map(() => "?").join(",");
      conditions.push(
        `EXISTS (SELECT 1 FROM lot_history h WHERE h.lot_id = l.id AND TRIM(h.comment) IN (${placeholders}))`
      );
      params.push(...q.comments);
    }

    // Multi-select Hold Time color-tier filter:
    // red >= 15 | orange >= 7 & < 15 | yellow >= 3 & < 7 | green < 3
    if (q.holdTimeTiers.length > 0) {
      const isNum = `(TRIM(l."Holdtime") != '' AND (TRIM(l."Holdtime") GLOB '[0-9]*' OR TRIM(l."Holdtime") GLOB '.[0-9]*'))`;
      const numVal = `CAST(REPLACE(TRIM(l."Holdtime"), ',', '') AS REAL)`;
      const tierParts: string[] = [];
      for (const tier of q.holdTimeTiers) {
        if (tier === "red") {
          tierParts.push(`(${isNum} AND ${numVal} >= 15)`);
        } else if (tier === "orange") {
          tierParts.push(`(${isNum} AND ${numVal} >= 7 AND ${numVal} < 15)`);
        } else if (tier === "yellow") {
          tierParts.push(`(${isNum} AND ${numVal} >= 3 AND ${numVal} < 7)`);
        } else if (tier === "green") {
          tierParts.push(`(${isNum} AND ${numVal} < 3)`);
        }
      }
      if (tierParts.length > 0) {
        conditions.push(`(${tierParts.join(" OR ")})`);
      }
    }

    // PDF filter
    if (q.hasPdf === "yes") {
      conditions.push("EXISTS (SELECT 1 FROM lot_attachments a WHERE a.lot_id = l.id)");
    } else if (q.hasPdf === "no") {
      conditions.push("NOT EXISTS (SELECT 1 FROM lot_attachments a WHERE a.lot_id = l.id)");
    }

    // Date range filter
    const validDateFields = new Set(["first_seen_date", "last_seen_date", "Holddate"]);
    const dateCol = validDateFields.has(q.dateField)
      ? q.dateField === "Holddate"
        ? `substr(l."Holddate", 1, 10)`
        : `l.${q.dateField}`
      : "l.first_seen_date";

    if (q.dateFrom) {
      conditions.push(`${dateCol} >= ?`);
      params.push(q.dateFrom);
    }
    if (q.dateTo) {
      conditions.push(`${dateCol} <= ?`);
      params.push(q.dateTo);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    // Sorting
    const sortBy = ALLOWED_SORT_COLUMNS.has(q.sortBy) ? q.sortBy : "id";
    const sortDir = q.sortDir === "asc" ? "ASC" : "DESC";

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
    const totalPages = Math.max(1, Math.ceil(total / q.pageSize));
    const safePage = Math.min(q.page, totalPages);
    const offset = (safePage - 1) * q.pageSize;

    const items = db
      .prepare(
        `SELECT l.*,
                s.name AS status_name,
                s.color AS status_color,
                COALESCE(s.is_closed, 0) AS status_is_closed,
                (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id) AS attachment_count,
                (SELECT COUNT(*) FROM lot_history h WHERE h.lot_id = l.id) AS history_count,
                (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'pdf' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS primary_attachment_id,
                (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'pdf' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS primary_attachment_name,
                (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'pdf' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS pdf_attachment_id,
                (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'pdf' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS pdf_attachment_name,
                (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'html' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS html_attachment_id,
                (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'html' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS html_attachment_name,
                (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'html') AS html_attachment_count,
                (SELECT a.id FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'excel' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS excel_attachment_id,
                (SELECT a.original_name FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'excel' ORDER BY a.uploaded_at DESC, a.id DESC LIMIT 1) AS excel_attachment_name,
                (SELECT COUNT(*) FROM lot_attachments a WHERE a.lot_id = l.id AND a.file_kind = 'excel') AS excel_attachment_count
         FROM lots l
         LEFT JOIN statuses s ON s.id = l.current_status_id
         ${whereSql}
         ORDER BY ${orderExpr}
         LIMIT ? OFFSET ?`
      )
      .all(...params, q.pageSize, offset) as unknown as LotRecord[];

    // Compute live counts for all Quick Tabs (scoped to folder if folderId is active)
    const folderScopeJoin =
      q.folderId !== null
        ? "INNER JOIN folder_lots fl_scope ON fl_scope.lot_id = l.id AND fl_scope.folder_id = ?"
        : "";
    const folderScopeParam = q.folderId !== null ? [q.folderId] : [];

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
         ${folderScopeJoin}
         LEFT JOIN statuses s ON s.id = l.current_status_id`
      )
      .get(
        latestImportDate,
        latestImportDate,
        latestImportDate,
        latestImportDate,
        ...folderScopeParam
      ) as Record<string, number | null>;

    const custFacets = (
      db
        .prepare(
          `SELECT DISTINCT l."Cust_Code" AS val FROM lots l ${folderScopeJoin} WHERE l."Cust_Code" != '' ORDER BY l."Cust_Code" ASC`
        )
        .all(...folderScopeParam) as Array<{ val: string }>
    ).map((r) => r.val);

    const attenFacets = (
      db
        .prepare(
          `SELECT DISTINCT l."ATTEN_DISP" AS val FROM lots l ${folderScopeJoin} WHERE l."ATTEN_DISP" != '' ORDER BY l."ATTEN_DISP" ASC`
        )
        .all(...folderScopeParam) as Array<{ val: string }>
    ).map((r) => r.val);

    // Distinct non-empty comments across ALL lot_history entries (scoped to folder if active)
    const commentFacets = db
      .prepare(
        `SELECT TRIM(h.comment) AS value,
                COUNT(DISTINCT h.lot_id) AS lot_count,
                MAX(h.created_at) AS latest_at
         FROM lot_history h
         INNER JOIN lots l ON l.id = h.lot_id
         ${folderScopeJoin}
         WHERE TRIM(h.comment) != ''
         GROUP BY TRIM(h.comment)
         ORDER BY lot_count DESC, latest_at DESC, value ASC`
      )
      .all(...folderScopeParam) as Array<{ value: string; lot_count: number }>;

    const holdTierCountsRow = db
      .prepare(
        `SELECT
           SUM(CASE WHEN TRIM(l."Holdtime") != '' AND (TRIM(l."Holdtime") GLOB '[0-9]*' OR TRIM(l."Holdtime") GLOB '.[0-9]*') AND CAST(REPLACE(TRIM(l."Holdtime"), ',', '') AS REAL) >= 15 THEN 1 ELSE 0 END) AS red_cnt,
           SUM(CASE WHEN TRIM(l."Holdtime") != '' AND (TRIM(l."Holdtime") GLOB '[0-9]*' OR TRIM(l."Holdtime") GLOB '.[0-9]*') AND CAST(REPLACE(TRIM(l."Holdtime"), ',', '') AS REAL) >= 7 AND CAST(REPLACE(TRIM(l."Holdtime"), ',', '') AS REAL) < 15 THEN 1 ELSE 0 END) AS orange_cnt,
           SUM(CASE WHEN TRIM(l."Holdtime") != '' AND (TRIM(l."Holdtime") GLOB '[0-9]*' OR TRIM(l."Holdtime") GLOB '.[0-9]*') AND CAST(REPLACE(TRIM(l."Holdtime"), ',', '') AS REAL) >= 3 AND CAST(REPLACE(TRIM(l."Holdtime"), ',', '') AS REAL) < 7 THEN 1 ELSE 0 END) AS yellow_cnt,
           SUM(CASE WHEN TRIM(l."Holdtime") != '' AND (TRIM(l."Holdtime") GLOB '[0-9]*' OR TRIM(l."Holdtime") GLOB '.[0-9]*') AND CAST(REPLACE(TRIM(l."Holdtime"), ',', '') AS REAL) < 3 THEN 1 ELSE 0 END) AS green_cnt
         FROM lots l
         ${folderScopeJoin}`
      )
      .get(...folderScopeParam) as Record<string, number | null>;

    res.json({
      items,
      total,
      page: safePage,
      pageSize: q.pageSize,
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
        comments: commentFacets.map((c) => ({
          value: c.value,
          lotCount: Number(c.lot_count),
        })),
        holdTimeCounts: {
          red: Number(holdTierCountsRow?.red_cnt ?? 0),
          orange: Number(holdTierCountsRow?.orange_cnt ?? 0),
          yellow: Number(holdTierCountsRow?.yellow_cnt ?? 0),
          green: Number(holdTierCountsRow?.green_cnt ?? 0),
        },
      },
    });
  } catch (err) {
    console.error("List lots error:", err);
    res.status(500).json({ error: "ไม่สามารถโหลดรายการ Lot ได้" });
  }
}

lotsRouter.get("/", (req: Request, res: Response) => {
  handleListLots(parseListParams(req.query as Record<string, unknown>), res);
});

lotsRouter.post("/query", (req: Request, res: Response) => {
  handleListLots(parseListParams((req.body ?? {}) as Record<string, unknown>), res);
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
