import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import router from "./routes";
import { logger } from "./lib/logger";
import { requireAuth } from "./middlewares/auth";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const app: Express = express();
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:5173",
  process.env.FRONTEND_URL,
  process.env.PREVIEW_URL,
].filter(Boolean) as string[];

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:"],
        mediaSrc: ["'self'", "blob:"],
        connectSrc: ["'self'", ...allowedOrigins],
      },
    },
  }),
);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      if (origin.endsWith(".vercel.app")) return callback(null, true);
      return callback(new Error(`CORS blocked: ${origin} is not in the allowed list`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);
app.use(cookieParser(process.env.SESSION_SECRET ?? "dev-unsigned-fallback"));

// Body parsers are applied per-route in routes/index.ts with appropriate size
// limits for each route group. There is intentionally no global express.json()
// here so that chunked-transfer requests cannot bypass per-route limits.
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

app.use(
  "/api/tts/generate",
  rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);
app.use("/api", router);

// Serve generated audio files (protected — requires valid session or Bearer token)
const audioDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../audio"
);
if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });
app.use("/audio", requireAuth, express.static(audioDir));

// Serve frontend static files
const frontendDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../client/dist"
);
app.use(express.static(frontendDist));
app.get("/{*splat}", (_req, res) => {
  res.sendFile(path.join(frontendDist, "index.html"));
});

export default app;
