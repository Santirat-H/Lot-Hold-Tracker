import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { db, getLocalTimestamp, PDF_DIR } from "../db.js";
import type { AttachmentKind, LotAttachmentRecord } from "../types.js";

export const attachmentsRouter = Router();

const uploadFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

const VALID_KINDS = new Set<AttachmentKind>(["pdf", "html", "excel"]);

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

function sanitizeFilename(name: string, fallback: string): string {
  const base = path.basename(name).replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");
  return base || fallback;
}

function validateAndResolveMime(
  kind: AttachmentKind,
  originalName: string,
  incomingMime: string
): string | null {
  const ext = path.extname(originalName).toLowerCase();

  if (kind === "pdf") {
    if (ext === ".pdf" || incomingMime === "application/pdf") {
      return "application/pdf";
    }
    return null;
  }

  if (kind === "html") {
    if (ext === ".html" || ext === ".htm" || incomingMime === "text/html") {
      return "text/html; charset=utf-8";
    }
    return null;
  }

  if (kind === "excel") {
    if (ext === ".xlsx" || ext === ".xlsm") {
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    }
    if (ext === ".xls") {
      return "application/vnd.ms-excel";
    }
    if (ext === ".csv") {
      return "text/csv; charset=utf-8";
    }
    return null;
  }

  return null;
}

function handleUploadAttachment(
  req: Request,
  res: Response,
  kind: AttachmentKind
): void {
  const lotId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(lotId)) {
    res.status(400).json({ error: "Invalid lot ID" });
    return;
  }

  const lot = db.prepare("SELECT id FROM lots WHERE id = ?").get(lotId);
  if (!lot) {
    res.status(404).json({ error: "ไม่พบข้อมูล Lot นี้" });
    return;
  }

  if (!req.file) {
    res.status(400).json({ error: "กรุณาเลือกไฟล์" });
    return;
  }

  const originalName = decodeFilename(req.file.originalname);
  const resolvedMime = validateAndResolveMime(
    kind,
    originalName,
    req.file.mimetype
  );

  if (!resolvedMime) {
    const label =
      kind === "pdf"
        ? ".pdf"
        : kind === "html"
        ? ".html / .htm"
        : ".xlsx / .xls / .xlsm / .csv";
    res.status(400).json({ error: `รองรับเฉพาะไฟล์ ${label} เท่านั้น` });
    return;
  }

  // 1 file per kind per lot: replace only existing attachment of this same file_kind
  const lotDir = path.join(PDF_DIR, String(lotId));
  fs.mkdirSync(lotDir, { recursive: true });

  const existingOfKind = db
    .prepare(
      "SELECT id, stored_name FROM lot_attachments WHERE lot_id = ? AND file_kind = ?"
    )
    .all(lotId, kind) as Array<{ id: number; stored_name: string }>;

  for (const att of existingOfKind) {
    const fullPath = path.join(lotDir, att.stored_name);
    if (fs.existsSync(fullPath)) {
      fs.rmSync(fullPath, { force: true });
    }
  }
  db.prepare(
    "DELETE FROM lot_attachments WHERE lot_id = ? AND file_kind = ?"
  ).run(lotId, kind);

  const fallbackName =
    kind === "pdf"
      ? "document.pdf"
      : kind === "html"
      ? "report.html"
      : "data.xlsx";
  const safeName = sanitizeFilename(originalName, fallbackName);
  const storedName = `${kind}_${Date.now()}_${safeName}`;
  const fullPath = path.join(lotDir, storedName);
  fs.writeFileSync(fullPath, req.file.buffer);

  const now = getLocalTimestamp();
  const result = db
    .prepare(
      `INSERT INTO lot_attachments (lot_id, file_kind, original_name, stored_name, file_size, mime_type, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(lotId, kind, originalName, storedName, req.file.size, resolvedMime, now);

  const attachments = db
    .prepare(
      "SELECT * FROM lot_attachments WHERE lot_id = ? ORDER BY uploaded_at DESC, id DESC"
    )
    .all(lotId) as unknown as LotAttachmentRecord[];

  res.status(201).json({
    attachment: attachments.find((a) => a.id === Number(result.lastInsertRowid)),
    attachments,
  });
}

// Unified upload route: POST /api/lots/:id/attachments/:kind (pdf | html | excel)
attachmentsRouter.post(
  "/lots/:id/attachments/:kind",
  uploadFile.single("file"),
  (req, res) => {
    const kind = String(req.params.kind).toLowerCase() as AttachmentKind;
    if (!VALID_KINDS.has(kind)) {
      res.status(400).json({ error: "ประเภทไฟล์ไม่ถูกต้อง (รองรับ pdf, html, excel)" });
      return;
    }
    handleUploadAttachment(req, res, kind);
  }
);

// Backward-compatible PDF upload route
attachmentsRouter.post("/lots/:id/pdf", uploadFile.single("file"), (req, res) => {
  handleUploadAttachment(req, res, "pdf");
});

attachmentsRouter.get("/attachments/:id/file", (req, res) => {
  const attId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(attId)) {
    res.status(400).json({ error: "Invalid attachment ID" });
    return;
  }

  const att = db
    .prepare("SELECT * FROM lot_attachments WHERE id = ?")
    .get(attId) as LotAttachmentRecord | undefined;

  if (!att) {
    res.status(404).json({ error: "ไม่พบไฟล์นี้" });
    return;
  }

  const fullPath = path.join(PDF_DIR, String(att.lot_id), att.stored_name);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: "ไม่พบไฟล์บนเครื่อง" });
    return;
  }

  const stat = fs.statSync(fullPath);
  const download = String(req.query.download ?? "0") === "1";
  const encodedName = encodeURIComponent(att.original_name);

  res.setHeader("Content-Type", att.mime_type || "application/octet-stream");
  res.setHeader("Content-Length", String(stat.size));
  res.setHeader(
    "Content-Disposition",
    `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodedName}`
  );
  fs.createReadStream(fullPath).pipe(res);
});

// Inline JSON preview for uploaded Excel files
attachmentsRouter.get("/attachments/:id/excel-preview", (req, res) => {
  const attId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(attId)) {
    res.status(400).json({ error: "Invalid attachment ID" });
    return;
  }

  const att = db
    .prepare("SELECT * FROM lot_attachments WHERE id = ?")
    .get(attId) as LotAttachmentRecord | undefined;

  if (!att) {
    res.status(404).json({ error: "ไม่พบไฟล์นี้" });
    return;
  }

  const fullPath = path.join(PDF_DIR, String(att.lot_id), att.stored_name);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: "ไม่พบไฟล์บนเครื่อง" });
    return;
  }

  try {
    const buffer = fs.readFileSync(fullPath);
    const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
    const sheets = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
        raw: false,
      });
      const maxRows = 300;
      const truncated = rawRows.length > maxRows;
      const rows = rawRows.slice(0, maxRows).map((r) =>
        Array.isArray(r) ? r.map((cell) => String(cell ?? "")) : []
      );
      const colCount = rows.reduce((m, r) => Math.max(m, r.length), 0);
      return {
        name,
        totalRows: rawRows.length,
        truncated,
        colCount,
        rows,
      };
    });

    res.json({
      filename: att.original_name,
      sheets,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "อ่านไฟล์ Excel ไม่สำเร็จ";
    res.status(400).json({ error: msg });
  }
});

attachmentsRouter.delete("/attachments/:id", (req, res) => {
  const attId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(attId)) {
    res.status(400).json({ error: "Invalid attachment ID" });
    return;
  }

  const att = db
    .prepare("SELECT * FROM lot_attachments WHERE id = ?")
    .get(attId) as LotAttachmentRecord | undefined;

  if (!att) {
    res.status(404).json({ error: "ไม่พบไฟล์นี้" });
    return;
  }

  const fullPath = path.join(PDF_DIR, String(att.lot_id), att.stored_name);
  if (fs.existsSync(fullPath)) {
    fs.rmSync(fullPath, { force: true });
  }

  db.prepare("DELETE FROM lot_attachments WHERE id = ?").run(attId);

  const attachments = db
    .prepare(
      "SELECT * FROM lot_attachments WHERE lot_id = ? ORDER BY uploaded_at DESC, id DESC"
    )
    .all(att.lot_id) as unknown as LotAttachmentRecord[];

  res.json({ ok: true, attachments });
});
