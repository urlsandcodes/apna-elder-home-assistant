import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { logger } from "../logger/index.js";
import { env } from "../config/env.js";

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  const requestId = (req.headers["x-request-id"] as string) || "req_" + Date.now();

  logger.error(
    {
      err: err.message,
      stack: env.NODE_ENV === "development" ? err.stack : undefined,
      path: req.path,
      method: req.method,
      requestId,
    },
    "Unhandled Exception in Request"
  );

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input parameters",
        details: err.errors,
      },
      requestId,
    });
    return;
  }

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred. Please try again.",
      spokenResponse: "Maaf kijiye, abhi kuch takneeki samasya aa gayi hai. Kripya thodi der baad koshish karein.",
    },
    requestId,
  });
}
