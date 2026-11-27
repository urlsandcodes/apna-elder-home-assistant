import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { LangGraphAgentService } from "../agent/langgraph/index.js";
import { GeminiAgent } from "../agent/geminiAgent.js";
import { voiceRateLimiter } from "../middleware/rateLimiter.js";
import { idempotencyMiddleware } from "../middleware/idempotency.js";
import { env } from "../config/env.js";

const voiceRouter = Router();

const voiceInteractSchema = z.object({
  utterance: z.string().min(1, "Utterance cannot be empty"),
  householdId: z.string().default(env.DEFAULT_HOUSEHOLD_ID),
  idempotencyKey: z.string().optional(),
});

voiceRouter.post(
  "/interact",
  voiceRateLimiter,
  idempotencyMiddleware,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const validated = voiceInteractSchema.parse(req.body);

      // Invoke stateful LangGraph agent
      const result = await LangGraphAgentService.processUtterance({
        utterance: validated.utterance,
        householdId: validated.householdId,
        approvalLimit: env.DEFAULT_APPROVAL_LIMIT,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

export { voiceRouter };
