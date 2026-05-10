import { Router } from "express";
import { db, voicesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { insertVoiceSchema } from "@workspace/db";
import { GetVoiceParams, DeleteVoiceParams, CreateVoiceBody } from "@workspace/api-zod";

const router = Router();

router.get("/voices", async (req, res) => {
  const voices = await db.select().from(voicesTable).orderBy(voicesTable.createdAt);
  res.json({ voices: voices.map(v => ({
    id: v.id,
    name: v.name,
    description: v.description ?? null,
    language: v.language,
    isCloned: v.isCloned,
    isBuiltin: v.isBuiltin,
    createdAt: v.createdAt.toISOString(),
  })) });
});

router.get("/voices/:id", async (req, res) => {
  const parsed = GetVoiceParams.safeParse({ id: req.params.id });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [voice] = await db.select().from(voicesTable).where(eq(voicesTable.id, parsed.data.id));
  if (!voice) {
    res.status(404).json({ error: "Voice not found" });
    return;
  }
  res.json({
    id: voice.id,
    name: voice.name,
    description: voice.description ?? null,
    language: voice.language,
    isCloned: voice.isCloned,
    isBuiltin: voice.isBuiltin,
    createdAt: voice.createdAt.toISOString(),
  });
});

router.post("/voices", async (req, res) => {
  const parsed = CreateVoiceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const [voice] = await db.insert(voicesTable).values({
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    language: parsed.data.language ?? "en-US",
    referenceAudioPath: parsed.data.referenceAudioPath ?? null,
    isCloned: !!parsed.data.referenceAudioPath,
    isBuiltin: false,
  }).returning();
  res.json({
    id: voice.id,
    name: voice.name,
    description: voice.description ?? null,
    language: voice.language,
    isCloned: voice.isCloned,
    isBuiltin: voice.isBuiltin,
    createdAt: voice.createdAt.toISOString(),
  });
});

router.delete("/voices/:id", async (req, res) => {
  const parsed = DeleteVoiceParams.safeParse({ id: req.params.id });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  await db.delete(voicesTable).where(eq(voicesTable.id, parsed.data.id));
  res.json({ success: true });
});

export default router;
