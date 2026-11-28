import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./logger/index.js";
import { McpClientManager } from "./mcp/mcpClient.js";
import { disconnectPrisma, initPrismaHealth } from "./db/prisma.js";

async function bootstrap() {
  // Check DB reachability once on boot (avoids 4s timeout per request if offline/paused)
  await initPrismaHealth();
  // Initialize MCP connection (live or sandbox)
  await McpClientManager.init();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`🚀 Elder Assistant Backend running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    logger.info(`📡 Health Check: http://localhost:${env.PORT}/healthz`);
  });

  // Graceful Shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Graceful shutdown initiated...");

    server.close(async () => {
      logger.info("HTTP server closed.");
      await disconnectPrisma();
      logger.info("All connections closed. Exiting process.");
      process.exit(0);
    });

    // Force exit if shutdown hangs beyond 10s
    setTimeout(() => {
      logger.error("Forceful shutdown triggered after timeout.");
      process.exit(1);
    }, 10000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, "Fatal error during bootstrap");
  process.exit(1);
});
