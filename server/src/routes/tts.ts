import { Router, type Request, type Response } from "express";
import { db, generationsTable, voicesTable } from "@workspace/db";
import { eq, desc, count, sql } from "drizzle-orm";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  GenerateSpeechBody,
  GetGenerationHistoryQueryParams,
  GetGenerationParams,
  DeleteGenerationParams,
} from "@workspace/api-zod";
import { logger } from "../lib/logger.js";
import { textToSpeech } from "@workspace/integrations-openai-ai-server/audio";
import { getKokoroTTS, isKokoroVoice } from "../lib/kokoro.js";

const router = Router();

// IMPORTANT: must stay in sync with the directory that app.ts mounts at /audio.
// After esbuild bundling, import.meta.url points at <api-server>/dist/index.mjs,
// so "../../audio" resolves to <api-server>/audio.
const AUDIO_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../audio"
);

if (!fs.existsSync(AUDIO_DIR)) fs.mkdirSync(AUDIO_DIR, { recursive: true });

// ── Audio storage quota & retention ──────────────────────────────────────────
// Configurable via environment variables:
//   MAX_AUDIO_DIR_BYTES   — total bytes allowed in AUDIO_DIR (default 500 MB)
//   MAX_AUDIO_AGE_DAYS    — max age of audio files in days    (default 7)

const MAX_AUDIO_DIR_BYTES = parseInt(
  process.env.MAX_AUDIO_DIR_BYTES ?? String(500 * 1024 * 1024),
  10
);
const MAX_AUDIO_AGE_MS =
  parseInt(process.env.MAX_AUDIO_AGE_DAYS ?? "7", 10) * 24 * 60 * 60 * 1000;

interface FileEntry {
  filePath: string;
  mtimeMs: number;
  size: number;
}

function listAudioFiles(): FileEntry[] {
  try {
    return fs
      .readdirSync(AUDIO_DIR)
      .flatMap((name) => {
        const filePath = path.join(AUDIO_DIR, name);
        try {
          const stat = fs.statSync(filePath);
          if (stat.isFile()) {
            return [{ filePath, mtimeMs: stat.mtimeMs, size: stat.size }];
          }
        } catch {
          // file disappeared between readdir and stat — skip it
        }
        return [];
      })
      .sort((a, b) => a.mtimeMs - b.mtimeMs); // oldest first
  } catch {
    return [];
  }
}

/**
 * Prune expired and oversized audio files, then return whether there is room
 * for a new file. This must be called before writing a new audio file and on
 * server startup.
 */
function enforceAudioRetention(): boolean {
  const now = Date.now();
  let files = listAudioFiles();

  // 1. Delete files older than MAX_AUDIO_AGE_MS
  files = files.filter((f) => {
    if (now - f.mtimeMs > MAX_AUDIO_AGE_MS) {
      try {
        fs.unlinkSync(f.filePath);
      } catch {
        // already gone
      }
      return false;
    }
    return true;
  });

  // 2. Prune oldest files until the directory is within quota
  let totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  for (const file of files) {
    if (totalBytes <= MAX_AUDIO_DIR_BYTES) break;
    try {
      fs.unlinkSync(file.filePath);
      totalBytes -= file.size;
    } catch {
      // already gone — still subtract to keep running total accurate
    }
  }

  // 3. Report whether there is still capacity
  return totalBytes < MAX_AUDIO_DIR_BYTES;
}

// Run retention enforcement on startup to reclaim leftover files from
// previous sessions.
enforceAudioRetention();

// Periodic retention sweep — cleans up old files even during low-traffic
// periods when generation is rarely used.
setInterval(() => { enforceAudioRetention(); }, 60 * 60 * 1000); // hourly

// ── Resource-exhaustion guards ────────────────────────────────────────────────

// Maximum size of an audio response written to disk before the entire payload
// is loaded into memory.
const MAX_AUDIO_RESPONSE_BYTES = 20 * 1024 * 1024; // 20 MB

// Concurrency cap: limit simultaneous TTS inference jobs.
const MAX_OV_CONCURRENCY = 3;
let activeOvRequests = 0;

// Per-IP rate limit: sliding 1-minute window.
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_IP = 30;
const ipRequestLog = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipRequestLog.get(ip);
  if (!entry || now >= entry.resetAt) {
    ipRequestLog.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_REQUESTS_PER_IP;
}

// Prune expired rate-limit entries to prevent unbounded map growth.
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of ipRequestLog) {
    if (now >= entry.resetAt) ipRequestLog.delete(ip);
  }
}, RATE_WINDOW_MS);

// ─────────────────────────────────────────────────────────────────────────────

function formatGeneration(g: typeof generationsTable.$inferSelect) {
  return {
    id: g.id,
    text: g.text,
    engine: g.engine,
    voiceName: g.voiceName,
    language: g.language,
    styleTone: g.styleTone,
    emotion: g.emotion,
    steadiness: g.steadiness,
    speed: g.speed,
    pitch: g.pitch,
    emotionExaggeration: g.emotionExaggeration,
    audioUrl: g.audioUrl ?? null,
    duration: g.duration ?? null,
    cloned: g.cloned,
    status: g.status,
    createdAt: g.createdAt.toISOString(),
  };
}

router.post("/tts/generate", async (req: Request, res: Response) => {
  // Rate limiting
  const clientIp =
    (req.headers["x-forwarded-for"] as string | undefined)
      ?.split(",")[0]
      ?.trim() ??
    req.socket.remoteAddress ??
    "unknown";
  if (checkRateLimit(clientIp)) {
    res.status(429).json({ error: "Too many requests. Please slow down." });
    return;
  }

  const parsed = GenerateSpeechBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body", details: parsed.error });
    return;
  }

  const data = parsed.data;

  let voiceName = "Default";
  let isCloned = false;
  let referenceAudioB64: string | null = null;

  if (data.voiceId) {
    const [voice] = await db
      .select()
      .from(voicesTable)
      .where(eq(voicesTable.id, data.voiceId));
    if (voice) {
      voiceName = voice.name;
      isCloned = voice.isCloned;
      referenceAudioB64 = voice.referenceAudioPath ?? null;
    }
  }

  const estimatedDuration =
    Math.round((data.text.split(" ").length / 150) * 60 * 100) / 100;
  let audioUrl: string | null = null;
  let actualDuration = estimatedDuration;
  let status = "completed";

  // Prune expired / oversized audio files on every generate request so the
  // directory stays bounded regardless of which engine is used.
  enforceAudioRetention();

  // ── Kokoro TTS (local on-device, runs via ONNX Runtime) ──────────────────
  if (data.engine === "kokoro") {
    if (activeOvRequests >= MAX_OV_CONCURRENCY) {
      res.status(429).json({ error: "TTS server is busy. Please try again shortly." });
      return;
    }
    activeOvRequests += 1;
    try {
      const voice = isKokoroVoice(data.kokoroVoice) ? data.kokoroVoice : "af_heart";
      const kSpeed = Math.max(0.5, Math.min(2.0, data.speed ?? 1.0));
      const tts = await getKokoroTTS();
      const audio = await tts.generate(data.text, { voice, speed: kSpeed });
      const wavBuf = Buffer.from(audio.toWav());
      if (wavBuf.length === 0) {
        status = "failed";
        req.log?.warn("Kokoro returned empty audio");
      } else if (wavBuf.length > MAX_AUDIO_RESPONSE_BYTES) {
        status = "failed";
        req.log?.warn({ bytes: wavBuf.length }, "Kokoro audio exceeded size limit");
      } else {
        const hasCapacity = enforceAudioRetention();
        if (!hasCapacity) {
          status = "failed";
          logger.warn("Audio directory at quota; refusing to write new audio file");
        } else {
          const filename = `gen_${Date.now()}.wav`;
          const filePath = path.join(AUDIO_DIR, filename);
          fs.writeFileSync(filePath, wavBuf);
          audioUrl = `/audio/${filename}`;
          const sr = (audio as { sampling_rate?: number }).sampling_rate ?? 24000;
          actualDuration = Math.round(((wavBuf.length - 44) / (sr * 2)) * 100) / 100;
          if (actualDuration < 0.1) actualDuration = estimatedDuration;
          enforceAudioRetention();
        }
      }
    } catch (err: unknown) {
      status = "failed";
      req.log?.warn(
        { error: err instanceof Error ? err.message : String(err) },
        "Kokoro TTS request failed"
      );
    } finally {
      activeOvRequests -= 1;
    }
  }

  // ── OpenAI TTS (cloud-hosted, no local server required) ──────────────────
  if (data.engine === "openai-tts") {
    if (activeOvRequests >= MAX_OV_CONCURRENCY) {
      res.status(429).json({ error: "TTS server is busy. Please try again shortly." });
      return;
    }
    activeOvRequests += 1;
    try {
      const voice = data.openaiVoice ?? "alloy";
      const audioBuffer = await textToSpeech(data.text, voice, "wav");
      if (audioBuffer.length === 0) {
        status = "failed";
        req.log?.warn("OpenAI TTS returned empty audio");
      } else if (audioBuffer.length > MAX_AUDIO_RESPONSE_BYTES) {
        status = "failed";
        req.log?.warn({ bytes: audioBuffer.length }, "OpenAI TTS response exceeded size limit");
      } else {
        const hasCapacity = enforceAudioRetention();
        if (!hasCapacity) {
          status = "failed";
          logger.warn("Audio directory at quota; refusing to write new audio file");
        } else {
          const filename = `gen_${Date.now()}.wav`;
          const filePath = path.join(AUDIO_DIR, filename);
          fs.writeFileSync(filePath, audioBuffer);
          audioUrl = `/audio/${filename}`;
          actualDuration = Math.round((audioBuffer.length / (24000 * 2)) * 100) / 100;
          if (actualDuration < 0.1) actualDuration = estimatedDuration;
          enforceAudioRetention();
        }
      }
    } catch (err: unknown) {
      status = "failed";
      req.log?.warn(
        { error: err instanceof Error ? err.message : String(err) },
        "OpenAI TTS request failed"
      );
    } finally {
      activeOvRequests -= 1;
    }
  }

  const [generation] = await db
    .insert(generationsTable)
    .values({
      text: data.text,
      engine: data.engine ?? "kokoro",
      voiceId: data.voiceId ?? null,
      voiceName,
      language: data.language ?? "en-US",
      styleTone: data.styleTone ?? "conversational",
      emotion: data.emotion ?? "neutral",
      steadiness: data.steadiness ?? "balanced",
      speed: data.speed ?? 1.0,
      pitch: data.pitch ?? 1.0,
      emotionExaggeration: data.emotionExaggeration ?? 0.6,
      duration: actualDuration,
      cloned: isCloned,
      status,
      audioUrl,
      referenceAudioPath: data.referenceAudioPath ?? null,
    })
    .returning();

  res.json({
    id: generation.id,
    status: generation.status,
    audioUrl: generation.audioUrl ?? null,
    duration: generation.duration ?? null,
    createdAt: generation.createdAt.toISOString(),
  });
});

router.get("/tts/history", async (req: Request, res: Response) => {
  const parsed = GetGenerationHistoryQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query params" });
    return;
  }
  const limit = parsed.data.limit ?? 20;
  const offset = parsed.data.offset ?? 0;
  const [totalResult] = await db
    .select({ count: count() })
    .from(generationsTable);
  const items = await db
    .select()
    .from(generationsTable)
    .orderBy(desc(generationsTable.createdAt))
    .limit(limit)
    .offset(offset);
  res.json({
    items: items.map(formatGeneration),
    total: Number(totalResult.count),
    offset,
    limit,
  });
});

router.get("/tts/history/:id", async (req: Request, res: Response) => {
  const parsed = GetGenerationParams.safeParse({ id: req.params.id });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [generation] = await db
    .select()
    .from(generationsTable)
    .where(eq(generationsTable.id, parsed.data.id));
  if (!generation) {
    res.status(404).json({ error: "Generation not found" });
    return;
  }
  res.json(formatGeneration(generation));
});

router.delete("/tts/history", async (_req: Request, res: Response) => {
  // Wipe every generation row and best-effort delete each audio file from disk.
  const rows = await db
    .select({ audioUrl: generationsTable.audioUrl })
    .from(generationsTable);

  await db.delete(generationsTable);

  for (const row of rows) {
    if (!row.audioUrl) continue;
    const filename = path.basename(row.audioUrl);
    const filePath = path.join(AUDIO_DIR, filename);
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Already gone — ignore
    }
  }

  res.json({ success: true, deletedCount: rows.length });
});

router.delete("/tts/history/:id", async (req: Request, res: Response) => {
  const parsed = DeleteGenerationParams.safeParse({ id: req.params.id });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  // Fetch the record first so we can clean up the audio file from disk
  const [generation] = await db
    .select({ id: generationsTable.id, audioUrl: generationsTable.audioUrl })
    .from(generationsTable)
    .where(eq(generationsTable.id, parsed.data.id));

  await db
    .delete(generationsTable)
    .where(eq(generationsTable.id, parsed.data.id));

  // Remove the audio file — best-effort; missing files are not an error
  if (generation?.audioUrl) {
    const filename = path.basename(generation.audioUrl);
    const filePath = path.join(AUDIO_DIR, filename);
    try {
      fs.unlinkSync(filePath);
    } catch {
      // File already gone or never written — ignore
    }
  }

  res.json({ success: true });
});

router.get("/tts/stats", async (_req: Request, res: Response) => {
  const [totalGensResult] = await db
    .select({ count: count() })
    .from(generationsTable);
  const [totalVoicesResult] = await db
    .select({ count: count() })
    .from(voicesTable);
  const durationResult = await db
    .select({ total: sql<number>`COALESCE(SUM(duration), 0)` })
    .from(generationsTable);
  const byEngine = await db
    .select({ engine: generationsTable.engine, count: count() })
    .from(generationsTable)
    .groupBy(generationsTable.engine);
  const recentGens = await db
    .select()
    .from(generationsTable)
    .orderBy(desc(generationsTable.createdAt))
    .limit(5);
  const generationsByEngine: Record<string, number> = {};
  for (const row of byEngine)
    generationsByEngine[row.engine] = Number(row.count);
  res.json({
    totalGenerations: Number(totalGensResult.count),
    totalVoices: Number(totalVoicesResult.count),
    totalDurationSeconds: Number(durationResult[0]?.total ?? 0),
    generationsByEngine,
    recentGenerations: recentGens.map(formatGeneration),
  });
});

export default router;
