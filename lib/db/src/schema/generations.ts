import { pgTable, text, serial, boolean, timestamp, real, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { voicesTable } from "./voices";

export const generationsTable = pgTable("generations", {
  id: serial("id").primaryKey(),
  text: text("text").notNull(),
  engine: text("engine").notNull().default("kokoro"),
  voiceId: integer("voice_id").references(() => voicesTable.id),
  voiceName: text("voice_name").notNull().default("Default"),
  language: text("language").notNull().default("en-US"),
  styleTone: text("style_tone").notNull().default("conversational"),
  emotion: text("emotion").notNull().default("neutral"),
  steadiness: text("steadiness").notNull().default("balanced"),
  speed: real("speed").notNull().default(1.0),
  pitch: real("pitch").notNull().default(1.0),
  emotionExaggeration: real("emotion_exaggeration").notNull().default(0.6),
  audioUrl: text("audio_url"),
  duration: real("duration"),
  cloned: boolean("cloned").notNull().default(false),
  status: text("status").notNull().default("completed"),
  referenceAudioPath: text("reference_audio_path"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertGenerationSchema = createInsertSchema(generationsTable).omit({ id: true, createdAt: true });
export type InsertGeneration = z.infer<typeof insertGenerationSchema>;
export type Generation = typeof generationsTable.$inferSelect;
