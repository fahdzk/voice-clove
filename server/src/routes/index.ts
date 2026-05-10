import express, { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import voicesRouter from "./voices.js";
import ttsRouter from "./tts.js";
import settingsRouter from "./settings.js";
import { requireAuth } from "../middlewares/auth.js";

const router: IRouter = Router();

// Path-specific body parsers must be mounted BEFORE route handlers.
// express.json() skips re-parsing once req._body is true, so the FIRST matching
// parser wins. Most-specific paths are listed first.
//
//   /tts/generate  →  100 KB  (text + small params; reference audio via DB)
//   /voices/*      →  15 MB   (POST /voices carries base64 reference audio)
//   everything else →   1 MB  (auth password, settings objects, history params)
router.use("/tts/generate", express.json({ limit: "100kb" }));
router.use("/voices", express.json({ limit: "15mb" }));
router.use(express.json({ limit: "1mb" }));

// Route handlers (body already parsed by the matching parser above)
router.use(healthRouter);
router.use(authRouter);
router.use(requireAuth, voicesRouter);
router.use(requireAuth, ttsRouter);
router.use(requireAuth, settingsRouter);

export default router;
