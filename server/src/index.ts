import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import { DATA_DIR, initDatabase, PROJECT_ROOT } from "./db.js";
import { attachmentsRouter } from "./routes/attachments.js";
import { foldersRouter } from "./routes/folders.js";
import { importRouter } from "./routes/import.js";
import { lotsRouter } from "./routes/lots.js";
import { settingsRouter } from "./routes/settings.js";
import { statusesRouter } from "./routes/statuses.js";

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3456;

app.use(cors());
app.use(express.json({ limit: "10mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, dataDir: DATA_DIR });
});

app.use("/api/lots", lotsRouter);
app.use("/api/folders", foldersRouter);
app.use("/api/import", importRouter);
app.use("/api/statuses", statusesRouter);
app.use("/api", attachmentsRouter);
app.use("/api/settings", settingsRouter);

// Serve built frontend if available (single-port production mode for localhost)
const clientDistDir = path.join(PROJECT_ROOT, "client", "dist");
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get("/{*splat}", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile("index.html", { root: clientDistDir });
  });
}

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Hold Lot Tracker server listening on http://localhost:${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);
});
