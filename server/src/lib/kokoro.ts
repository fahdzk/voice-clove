import { KokoroTTS } from "kokoro-js";
import { logger } from "./logger.js";

const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
const DTYPE = "q8" as const;

let ttsPromise: Promise<KokoroTTS> | null = null;

export function getKokoroTTS(): Promise<KokoroTTS> {
  if (!ttsPromise) {
    logger.info({ model: MODEL_ID, dtype: DTYPE }, "Loading Kokoro TTS model (first use)");
    const start = Date.now();
    ttsPromise = KokoroTTS.from_pretrained(MODEL_ID, { dtype: DTYPE, device: "cpu" })
      .then((tts) => {
        logger.info({ ms: Date.now() - start }, "Kokoro TTS model loaded");
        return tts;
      })
      .catch((err) => {
        ttsPromise = null;
        logger.error({ err: err instanceof Error ? err.message : String(err) }, "Failed to load Kokoro TTS model");
        throw err;
      });
  }
  return ttsPromise;
}

export const KOKORO_VOICES = [
  "af_heart","af_alloy","af_aoede","af_bella","af_jessica","af_kore",
  "af_nicole","af_nova","af_river","af_sarah","af_sky",
  "am_adam","am_echo","am_eric","am_fenrir","am_liam","am_michael","am_onyx","am_puck","am_santa",
  "bf_alice","bf_emma","bf_isabella","bf_lily",
  "bm_daniel","bm_fable","bm_george","bm_lewis",
] as const;

export type KokoroVoice = typeof KOKORO_VOICES[number];

export function isKokoroVoice(v: string | null | undefined): v is KokoroVoice {
  return !!v && (KOKORO_VOICES as readonly string[]).includes(v);
}
