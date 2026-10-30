import express, { Express } from "express";
import helmet from "helmet";
import cors from "cors";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./logger/index.js";
import { globalRateLimiter } from "./middleware/rateLimiter.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { voiceRouter } from "./routes/voice.js";
import { inventoryRouter } from "./routes/inventory.js";
import { ordersRouter } from "./routes/orders.js";
import { healthRouter } from "./routes/health.js";

import path from "path";

export function createApp(): Express {
  const app = express();

  // Security Headers (relaxed CSP in development for playground UI)
  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === "production" ? undefined : false,
    })
  );

  // CORS
  app.use(
    cors({
      origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(","),
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "x-idempotency-key", "x-request-id"],
    })
  );

  // Body Parsing
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  // HTTP Request Logging
  app.use(
    pinoHttp({
      logger,
      autoLogging: env.NODE_ENV !== "test",
    })
  );

  // Global Rate Limiting
  app.use(globalRateLimiter);

  // Serve Interactive Test Playground
  app.use(express.static(path.join(process.cwd(), "public")));

  // Health check routes (unversioned for k8s/monitoring)
  app.use("/", healthRouter);

  // API v1 Routes
  app.use("/api/v1/voice", voiceRouter);
  app.use("/api/v1/inventory", inventoryRouter);
  app.use("/api/v1/orders", ordersRouter);

  // Global Error Handler
  app.use(errorHandler);

  return app;
}
