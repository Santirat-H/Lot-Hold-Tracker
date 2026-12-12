import { Router } from "express";
import { getSettings, saveSettings } from "../db.js";

export const settingsRouter = Router();

settingsRouter.get("/", (_req, res) => {
  res.json(getSettings());
});

settingsRouter.put("/", (req, res) => {
  const updated = saveSettings({
    importFilter: req.body?.importFilter,
    agingThresholds: req.body?.agingThresholds,
    visibleColumns: req.body?.visibleColumns,
  });
  res.json(updated);
});
