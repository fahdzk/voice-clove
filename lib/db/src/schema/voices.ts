import { pgTable, text, serial, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const voicesTable = pgTable("voices", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  language: text("language").notNull().default("en-US"),
  isCloned: boolean("is_cloned").notNull().default(false),
  isBuiltin: boolean("is_builtin").notNull().default(false),
  referenceAudioPath: text("reference_audio_path"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertVoiceSchema = createInsertSchema(voicesTable).omit({ id: true, createdAt: true });
export type InsertVoice = z.infer<typeof insertVoiceSchema>;
export type Voice = typeof voicesTable.$inferSelect;
