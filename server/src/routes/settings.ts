import { Router } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const router = Router();

const CONFIG_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../config.json"
);

interface StoredConfig {
  defaultEngine: string;
  defaultLanguage: string;
}

// Shape of what may already be on disk (legacy files may include extra fields
// such as openvoiceUrl from older versions; those are silently ignored).
interface PersistedFile extends Partial<StoredConfig> {
  [extraKey: string]: unknown;
}

const DEFAULT_CONFIG: StoredConfig = {
  defaultEngine: "kokoro",
  defaultLanguage: "en-US",
};

function readConfig(): StoredConfig {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")) as PersistedFile;
      return {
        defaultEngine: raw.defaultEngine ?? DEFAULT_CONFIG.defaultEngine,
        defaultLanguage: raw.defaultLanguage ?? DEFAULT_CONFIG.defaultLanguage,
      };
    }
  } catch {}
  return { ...DEFAULT_CONFIG };
}

function writeConfig(config: StoredConfig) {
  fs.writeFileSync(
    CONFIG_PATH,
    JSON.stringify(
      {
        defaultEngine: config.defaultEngine,
        defaultLanguage: config.defaultLanguage,
      },
      null,
      2
    ),
    "utf-8"
  );
}

router.get("/settings", (_req, res) => {
  res.json(readConfig());
});

router.post("/settings", (req, res) => {
  const current = readConfig();
  const updated: StoredConfig = {
    defaultEngine: req.body.defaultEngine ?? current.defaultEngine,
    defaultLanguage: req.body.defaultLanguage ?? current.defaultLanguage,
  };
  writeConfig(updated);
  res.json(updated);
});

export default router;
