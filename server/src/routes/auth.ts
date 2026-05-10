import { Router } from "express";

const router = Router();

router.get("/auth/session", (_req, res) => {
  res.json({ authenticated: true, managed: false });
});

router.post("/auth/login", (_req, res) => {
  res.json({ authenticated: true });
});

router.post("/auth/logout", (_req, res) => {
  res.json({ authenticated: false });
});

export default router;
