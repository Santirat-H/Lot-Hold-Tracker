import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { db, getLocalTimestamp, PDF_DIR } from "../db.js";
import type { AttachmentKind, LotAttachmentRecord } from "../types.js";

export const attachmentsRouter = Router();

const uploadFiles = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 20 },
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

function getUploadedFileList(req: Request): Express.Multer.File[] {
  const files: Express.Multer.File[] = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) {
    files.push(...req.files);
  } else if (req.files && typeof req.files === "object") {
    for (const arr of Object.values(req.files)) {
      if (Array.isArray(arr)) files.push(...arr);
    }
  }
  return files;
}

function handleUploadAttachments(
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

  const incoming = getUploadedFileList(req);
  if (incoming.length === 0) {
    res.status(400).json({ error: "กรุณาเลือกไฟล์" });
    return;
  }

  // Validate all uploaded files first before mutating storage/DB
  const prepared: Array<{
    file: Express.Multer.File;
    originalName: string;
    mime: string;
  }> = [];

  for (const f of incoming) {
    const originalName = decodeFilename(f.originalname);
    const resolvedMime = validateAndResolveMime(kind, originalName, f.mimetype);
    if (!resolvedMime) {
      const label =
        kind === "pdf"
          ? ".pdf"
          : kind === "html"
          ? ".html / .htm"
          : ".xlsx / .xls / .xlsm / .csv";
      res.status(400).json({
        error: `ไฟล์ "${originalName}" ไม่ถูกต้อง (รองรับเฉพาะ ${label})`,
      });
      return;
    }
    prepared.push({ file: f, originalName, mime: resolvedMime });
  }

  const lotDir = path.join(PDF_DIR, String(lotId));
  fs.mkdirSync(lotDir, { recursive: true });

  // PDF stays single-file per lot (replaces previous PDF);
  // HTML and Excel allow multiple files per lot (append).
  if (kind === "pdf") {
    const existingPdf = db
      .prepare(
        "SELECT id, stored_name FROM lot_attachments WHERE lot_id = ? AND file_kind = 'pdf'"
      )
      .all(lotId) as Array<{ id: number; stored_name: string }>;

    for (const att of existingPdf) {
      const fullPath = path.join(lotDir, att.stored_name);
      if (fs.existsSync(fullPath)) fs.rmSync(fullPath, { force: true });
    }
    db.prepare(
      "DELETE FROM lot_attachments WHERE lot_id = ? AND file_kind = 'pdf'"
    ).run(lotId);
  }

  const filesToSave = kind === "pdf" ? [prepared[0]] : prepared;
  const fallbackName =
    kind === "pdf"
      ? "document.pdf"
      : kind === "html"
      ? "report.html"
      : "data.xlsx";

  const now = getLocalTimestamp();
  const insertStmt = db.prepare(
    `INSERT INTO lot_attachments (lot_id, file_kind, original_name, stored_name, file_size, mime_type, uploaded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  const insertedIds: number[] = [];
  filesToSave.forEach((item, idx) => {
    const safeName = sanitizeFilename(item.originalName, fallbackName);
    const storedName = `${kind}_${Date.now()}_${idx}_${safeName}`;
    const fullPath = path.join(lotDir, storedName);
    fs.writeFileSync(fullPath, item.file.buffer);
    const r = insertStmt.run(
      lotId,
      kind,
      item.originalName,
      storedName,
      item.file.size,
      item.mime,
      now
    );
    insertedIds.push(Number(r.lastInsertRowid));
  });

  const attachments = db
    .prepare(
      "SELECT * FROM lot_attachments WHERE lot_id = ? ORDER BY uploaded_at DESC, id DESC"
    )
    .all(lotId) as unknown as LotAttachmentRecord[];

  res.status(201).json({
    uploadedCount: insertedIds.length,
    attachment: attachments.find((a) => a.id === insertedIds[0]) ?? null,
    attachments,
  });
}

// List attachments of a lot (optionally filtered by kind)
attachmentsRouter.get("/lots/:id/attachments", (req, res) => {
  const lotId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(lotId)) {
    res.status(400).json({ error: "Invalid lot ID" });
    return;
  }

  const kindParam = String(req.query.kind ?? "").toLowerCase() as AttachmentKind;
  if (kindParam && VALID_KINDS.has(kindParam)) {
    const attachments = db
      .prepare(
        "SELECT * FROM lot_attachments WHERE lot_id = ? AND file_kind = ? ORDER BY uploaded_at DESC, id DESC"
      )
      .all(lotId, kindParam) as unknown as LotAttachmentRecord[];
    res.json({ attachments });
    return;
  }

  const attachments = db
    .prepare(
      "SELECT * FROM lot_attachments WHERE lot_id = ? ORDER BY uploaded_at DESC, id DESC"
    )
    .all(lotId) as unknown as LotAttachmentRecord[];
  res.json({ attachments });
});

// Unified upload route supporting single ("file") or multiple ("files")
attachmentsRouter.post(
  "/lots/:id/attachments/:kind",
  uploadFiles.fields([
    { name: "files", maxCount: 20 },
    { name: "file", maxCount: 20 },
  ]),
  (req, res) => {
    const kind = String(req.params.kind).toLowerCase() as AttachmentKind;
    if (!VALID_KINDS.has(kind)) {
      res.status(400).json({ error: "ประเภทไฟล์ไม่ถูกต้อง (รองรับ pdf, html, excel)" });
      return;
    }
    handleUploadAttachments(req, res, kind);
  }
);

// Backward-compatible PDF upload route
attachmentsRouter.post("/lots/:id/pdf", uploadFiles.single("file"), (req, res) => {
  handleUploadAttachments(req, res, "pdf");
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
