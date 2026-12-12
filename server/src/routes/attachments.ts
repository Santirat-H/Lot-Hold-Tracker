import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { db, getLocalTimestamp, PDF_DIR } from "../db.js";
import { LotAttachmentRecord } from "../types.js";

export const attachmentsRouter = Router();

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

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

function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");
  return base || "document.pdf";
}

attachmentsRouter.post("/lots/:id/pdf", uploadPdf.single("file"), (req, res) => {
  const lotId = Number.parseInt(req.params.id, 10);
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
    res.status(400).json({ error: "กรุณาเลือกไฟล์ PDF" });
    return;
  }

  const originalName = decodeFilename(req.file.originalname);
  const ext = path.extname(originalName).toLowerCase();
  if (ext !== ".pdf" && req.file.mimetype !== "application/pdf") {
    res.status(400).json({ error: "รองรับเฉพาะไฟล์ .pdf เท่านั้น" });
    return;
  }

  const replace = String(req.body?.replace ?? "true") !== "false";
  const lotDir = path.join(PDF_DIR, String(lotId));
  fs.mkdirSync(lotDir, { recursive: true });

  if (replace) {
    const existing = db
      .prepare("SELECT id, stored_name FROM lot_attachments WHERE lot_id = ?")
      .all(lotId) as Array<{ id: number; stored_name: string }>;

    for (const att of existing) {
      const fullPath = path.join(lotDir, att.stored_name);
      if (fs.existsSync(fullPath)) {
        fs.rmSync(fullPath, { force: true });
      }
    }
    db.prepare("DELETE FROM lot_attachments WHERE lot_id = ?").run(lotId);
  }

  const safeName = sanitizeFilename(originalName);
  const storedName = `${Date.now()}_${safeName}`;
  const fullPath = path.join(lotDir, storedName);
  fs.writeFileSync(fullPath, req.file.buffer);

  const now = getLocalTimestamp();
  const result = db
    .prepare(
      `INSERT INTO lot_attachments (lot_id, original_name, stored_name, file_size, mime_type, uploaded_at)
       VALUES (?, ?, ?, ?, 'application/pdf', ?)`
    )
    .run(lotId, originalName, storedName, req.file.size, now);

  const attachments = db
    .prepare(
      "SELECT * FROM lot_attachments WHERE lot_id = ? ORDER BY uploaded_at DESC, id DESC"
    )
    .all(lotId) as unknown as LotAttachmentRecord[];

  res.status(201).json({
    attachment: attachments.find((a) => a.id === Number(result.lastInsertRowid)),
    attachments,
  });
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
    res.status(404).json({ error: "ไม่พบไฟล์ PDF นี้" });
    return;
  }

  const fullPath = path.join(PDF_DIR, String(att.lot_id), att.stored_name);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: "ไม่พบไฟล์ PDF บนเครื่อง" });
    return;
  }

  const stat = fs.statSync(fullPath);
  const download = String(req.query.download ?? "0") === "1";
  const encodedName = encodeURIComponent(att.original_name);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Length", String(stat.size));
  res.setHeader(
    "Content-Disposition",
    `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodedName}`
  );
  fs.createReadStream(fullPath).pipe(res);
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
    res.status(404).json({ error: "ไม่พบไฟล์ PDF นี้" });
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
