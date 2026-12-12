import { Router } from "express";
import { db, getLocalTimestamp } from "../db.js";
import type { FolderRecord } from "../types.js";

export const foldersRouter = Router();

function getAllFolders(): FolderRecord[] {
  return db
    .prepare(
      `SELECT f.*,
              (SELECT COUNT(*) FROM folder_lots fl WHERE fl.folder_id = f.id) AS lot_count
       FROM folders f
       ORDER BY f.created_at DESC, f.id DESC`
    )
    .all() as unknown as FolderRecord[];
}

function getFolderById(id: number): FolderRecord | undefined {
  return db
    .prepare(
      `SELECT f.*,
              (SELECT COUNT(*) FROM folder_lots fl WHERE fl.folder_id = f.id) AS lot_count
       FROM folders f
       WHERE f.id = ?`
    )
    .get(id) as FolderRecord | undefined;
}

foldersRouter.get("/", (_req, res) => {
  res.json({ folders: getAllFolders() });
});

foldersRouter.post("/", (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  const description = String(req.body?.description ?? "").trim();

  if (!name) {
    res.status(400).json({ error: "กรุณาระบุชื่อ Folder" });
    return;
  }

  try {
    const now = getLocalTimestamp();
    const result = db
      .prepare(
        "INSERT INTO folders (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)"
      )
      .run(name, description, now, now);

    const folder = getFolderById(Number(result.lastInsertRowid));
    res.status(201).json({ folder });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({ error: "มี Folder ชื่อนี้อยู่แล้ว" });
      return;
    }
    res.status(500).json({ error: "สร้าง Folder ไม่สำเร็จ" });
  }
});

foldersRouter.patch("/:id", (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid folder ID" });
    return;
  }

  const existing = getFolderById(id);
  if (!existing) {
    res.status(404).json({ error: "ไม่พบ Folder นี้" });
    return;
  }

  const name =
    req.body?.name !== undefined ? String(req.body.name).trim() : existing.name;
  const description =
    req.body?.description !== undefined
      ? String(req.body.description).trim()
      : existing.description;

  if (!name) {
    res.status(400).json({ error: "ชื่อ Folder ห้ามว่าง" });
    return;
  }

  try {
    db.prepare(
      "UPDATE folders SET name = ?, description = ?, updated_at = ? WHERE id = ?"
    ).run(name, description, getLocalTimestamp(), id);

    res.json({ folder: getFolderById(id) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({ error: "มี Folder ชื่อนี้อยู่แล้ว" });
      return;
    }
    res.status(500).json({ error: "แก้ไข Folder ไม่สำเร็จ" });
  }
});

foldersRouter.delete("/:id", (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid folder ID" });
    return;
  }

  // Only deletes folder & folder_lots mapping; actual lots stay 100% intact!
  const result = db.prepare("DELETE FROM folders WHERE id = ?").run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: "ไม่พบ Folder นี้" });
    return;
  }

  res.json({ ok: true });
});

foldersRouter.get("/:id/candidates", (req, res) => {
  const folderId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(folderId)) {
    res.status(400).json({ error: "Invalid folder ID" });
    return;
  }

  const folder = getFolderById(folderId);
  if (!folder) {
    res.status(404).json({ error: "ไม่พบ Folder นี้" });
    return;
  }

  const search = String(req.query.search ?? "").trim();
  const limit = Math.min(300, Math.max(20, Number(req.query.limit) || 150));

  const params: Array<string | number> = [folderId];
  let whereSql = "";

  if (search) {
    const like = `%${search}%`;
    whereSql = `WHERE (l."Lot" LIKE ? OR l."Cust_Assy_Lot" LIKE ? OR l."Cust_Code" LIKE ? OR l."Product_No" LIKE ? OR l."Reason" LIKE ? OR l.latest_comment LIKE ?)`;
    for (let i = 0; i < 6; i++) params.push(like);
  }

  params.push(limit);

  const items = db
    .prepare(
      `SELECT l.id,
              l."Lot",
              l."Cust_Assy_Lot",
              l."Cust_Code",
              l."Holdtime",
              l."Reason",
              l.latest_comment,
              s.name AS status_name,
              s.color AS status_color,
              CASE WHEN fl.lot_id IS NOT NULL THEN 1 ELSE 0 END AS in_folder
       FROM lots l
       LEFT JOIN statuses s ON s.id = l.current_status_id
       LEFT JOIN folder_lots fl ON fl.lot_id = l.id AND fl.folder_id = ?
       ${whereSql}
       ORDER BY in_folder ASC, l.id DESC
       LIMIT ?`
    )
    .all(...params);

  res.json({ items });
});

foldersRouter.post("/:id/lots", (req, res) => {
  const folderId = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(folderId)) {
    res.status(400).json({ error: "Invalid folder ID" });
    return;
  }

  const folder = getFolderById(folderId);
  if (!folder) {
    res.status(404).json({ error: "ไม่พบ Folder นี้" });
    return;
  }

  const rawIds = req.body?.lotIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    res.status(400).json({ error: "กรุณาเลือกอย่างน้อย 1 Lot" });
    return;
  }

  const lotIds = rawIds
    .map((v) => Number.parseInt(String(v), 10))
    .filter((n) => Number.isFinite(n));

  const now = getLocalTimestamp();
  const insert = db.prepare(
    "INSERT OR IGNORE INTO folder_lots (folder_id, lot_id, added_at) VALUES (?, ?, ?)"
  );

  let addedCount = 0;
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const lotId of lotIds) {
      const r = insert.run(folderId, lotId, now);
      if (r.changes > 0) addedCount += 1;
    }
    db.prepare("UPDATE folders SET updated_at = ? WHERE id = ?").run(now, folderId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  res.status(201).json({
    ok: true,
    addedCount,
    folder: getFolderById(folderId),
  });
});

foldersRouter.delete("/:id/lots/:lotId", (req, res) => {
  const folderId = Number.parseInt(req.params.id, 10);
  const lotId = Number.parseInt(req.params.lotId, 10);
  if (!Number.isFinite(folderId) || !Number.isFinite(lotId)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const result = db
    .prepare("DELETE FROM folder_lots WHERE folder_id = ? AND lot_id = ?")
    .run(folderId, lotId);

  if (result.changes === 0) {
    res.status(404).json({ error: "ไม่พบ Lot นี้ใน Folder" });
    return;
  }

  db.prepare("UPDATE folders SET updated_at = ? WHERE id = ?").run(
    getLocalTimestamp(),
    folderId
  );

  res.json({ ok: true, folder: getFolderById(folderId) });
});
