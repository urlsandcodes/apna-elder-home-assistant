import { Router, Request, Response } from "express";
import { getPrismaClient } from "../db/prisma.js";

const healthRouter = Router();

healthRouter.get("/healthz", (req: Request, res: Response) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

healthRouter.get("/readyz", async (req: Request, res: Response) => {
  const prisma = getPrismaClient();
  let dbHealthy = false;

  if (prisma) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbHealthy = true;
    } catch {
      dbHealthy = false;
    }
  }

  res.status(200).json({
    status: "ready",
    supabaseDbConnected: dbHealthy,
    timestamp: new Date().toISOString(),
  });
});

export { healthRouter };
