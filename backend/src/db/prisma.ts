import { PrismaClient } from "@prisma/client";
import { env } from "../config/env.js";
import { logger } from "../logger/index.js";

let prismaInstance: PrismaClient | null = null;

export function getPrismaClient(): PrismaClient | null {
  if (!env.DATABASE_URL) {
    logger.warn("⚠️ DATABASE_URL is not set. Supabase operations will fall back to local in-memory store.");
    return null;
  }

  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      log:
        env.NODE_ENV === "development"
          ? [
              { emit: "event", level: "query" },
              { emit: "event", level: "error" },
              { emit: "event", level: "warn" },
            ]
          : [{ emit: "event", level: "error" }],
    });

    if (env.NODE_ENV === "development") {
      // @ts-expect-error prisma query events
      prismaInstance.$on("query", (e: { query: string; duration: number }) => {
        logger.debug({ query: e.query, durationMs: e.duration }, "Prisma Query");
      });
    }

    // @ts-expect-error prisma error events
    prismaInstance.$on("error", (e: { message: string }) => {
      logger.error({ err: e.message }, "Prisma Database Error");
    });
  }

  return prismaInstance;
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    logger.info("Prisma database connection closed cleanly.");
  }
}
