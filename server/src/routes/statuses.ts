import { Router } from "express";
import { db } from "../db.js";
import { StatusRecord } from "../types.js";

export const statusesRouter = Router();

statusesRouter.get("/", (_req, res) => {
  const rows = db
    .prepare(
      `SELECT s.*,
              (SELECT COUNT(*) FROM lots l WHERE l.current_status_id = s.id) AS usage_count
       FROM statuses s
       ORDER BY s.sort_order ASC, s.id ASC`
    )
    .all() as unknown as Array<StatusRecord & { usage_count: number }>;

  res.json({ statuses: rows });
});

statusesRouter.post("/", (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  const color = String(req.body?.color ?? "blue").trim();
  const isClosed = req.body?.is_closed ? 1 : 0;

  if (!name) {
    res.status(400).json({ error: "กรุณาระบุชื่อสถานะ" });
    return;
  }

  try {
    const maxOrder = db
      .prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM statuses")
      .get() as { m: number };

    const result = db
      .prepare(
        "INSERT INTO statuses (name, color, is_closed, sort_order, is_active) VALUES (?, ?, ?, ?, 1)"
      )
      .run(name, color, isClosed, maxOrder.m + 1);

    const created = db
      .prepare("SELECT * FROM statuses WHERE id = ?")
      .get(Number(result.lastInsertRowid));

    res.status(201).json({ status: created });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({ error: "มีชื่อสถานะนี้อยู่แล้ว" });
      return;
    }
    res.status(500).json({ error: "ไม่สามารถเพิ่มสถานะได้" });
  }
});

statusesRouter.put("/reorder", (req, res) => {
  const ids = req.body?.ids;
  if (!Array.isArray(ids)) {
    res.status(400).json({ error: "ids must be an array" });
    return;
  }

  const update = db.prepare("UPDATE statuses SET sort_order = ? WHERE id = ?");
  db.exec("BEGIN IMMEDIATE");
  try {
    ids.forEach((rawId, idx) => {
      const id = Number.parseInt(String(rawId), 10);
      if (Number.isFinite(id)) {
        update.run(idx + 1, id);
      }
    });
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const rows = db
    .prepare("SELECT * FROM statuses ORDER BY sort_order ASC, id ASC")
    .all();
  res.json({ statuses: rows });
});

statusesRouter.patch("/:id", (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid status ID" });
    return;
  }

  const existing = db
    .prepare("SELECT * FROM statuses WHERE id = ?")
    .get(id) as StatusRecord | undefined;

  if (!existing) {
    res.status(404).json({ error: "ไม่พบสถานะนี้" });
    return;
  }

  const name =
    req.body?.name !== undefined ? String(req.body.name).trim() : existing.name;
  const color =
    req.body?.color !== undefined ? String(req.body.color).trim() : existing.color;
  const isClosed =
    req.body?.is_closed !== undefined
      ? req.body.is_closed
        ? 1
        : 0
      : existing.is_closed;
  const isActive =
    req.body?.is_active !== undefined
      ? req.body.is_active
        ? 1
        : 0
      : existing.is_active;
  const sortOrder =
    req.body?.sort_order !== undefined
      ? Number.parseInt(String(req.body.sort_order), 10) || existing.sort_order
      : existing.sort_order;

  if (!name) {
    res.status(400).json({ error: "ชื่อสถานะห้ามว่าง" });
    return;
  }

  try {
    db.prepare(
      `UPDATE statuses
       SET name = ?, color = ?, is_closed = ?, is_active = ?, sort_order = ?
       WHERE id = ?`
    ).run(name, color, isClosed, isActive, sortOrder, id);

    // Keep history snapshots synced to updated name/color too
    db.prepare(
      `UPDATE lot_history
       SET status_name_snapshot = ?, status_color_snapshot = ?
       WHERE status_id = ?`
    ).run(name, color, id);

    const updated = db.prepare("SELECT * FROM statuses WHERE id = ?").get(id);
    res.json({ status: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      res.status(409).json({ error: "มีชื่อสถานะนี้อยู่แล้ว" });
      return;
    }
    res.status(500).json({ error: "ไม่สามารถแก้ไขสถานะได้" });
  }
});

statusesRouter.delete("/:id", (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid status ID" });
    return;
  }

  const result = db.prepare("DELETE FROM statuses WHERE id = ?").run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: "ไม่พบสถานะนี้" });
    return;
  }

  res.json({ ok: true });
});
