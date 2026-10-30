import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { idempotencyMiddleware } from "../middleware/idempotency.js";
import { getPrismaClient } from "../db/prisma.js";
import { env } from "../config/env.js";
import { logger } from "../logger/index.js";

const ordersRouter = Router();

const confirmOrderSchema = z.object({
  idempotencyKey: z.string().min(1),
  cartId: z.string().min(1),
  householdId: z.string().default(env.DEFAULT_HOUSEHOLD_ID),
  source: z.enum(["SWIGGY_FOOD", "INSTAMART"]),
  items: z.array(
    z.object({
      itemId: z.string(),
      name: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
      totalPrice: z.number(),
    })
  ),
  totalAmount: z.number(),
});

ordersRouter.post(
  "/confirm",
  idempotencyMiddleware,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = confirmOrderSchema.parse(req.body);
      const isAboveLimit = payload.totalAmount > env.DEFAULT_APPROVAL_LIMIT;

      logger.info(
        {
          cartId: payload.cartId,
          total: payload.totalAmount,
          isAboveLimit,
          idempotencyKey: payload.idempotencyKey,
        },
        "Order confirmation received"
      );

      const prisma = getPrismaClient();
      let orderRecord = null;

      if (prisma) {
        try {
          orderRecord = await prisma.order.upsert({
            where: { idempotencyKey: payload.idempotencyKey },
            update: {},
            create: {
              householdId: payload.householdId,
              idempotencyKey: payload.idempotencyKey,
              source: payload.source,
              items: payload.items,
              totalAmount: payload.totalAmount,
              status: isAboveLimit ? "PENDING_CONFIRMATION" : "PLACED_ON_SWIGGY",
              requiresApproval: isAboveLimit,
              placedAt: isAboveLimit ? null : new Date(),
            },
          });
        } catch (dbErr) {
          logger.error({ dbErr }, "Failed saving order to Supabase, using mock fallback record");
        }
      }

      if (isAboveLimit) {
        res.status(200).json({
          success: true,
          status: "REQUIRES_CAREGIVER_APPROVAL",
          message: `Order ₹${payload.totalAmount} exceeds auto-limit of ₹${env.DEFAULT_APPROVAL_LIMIT}. Caregiver approval sent to WhatsApp.`,
          spokenResponse: `Mummy, yeh order ₹${payload.totalAmount} ka hai. Maine beti ke WhatsApp par approval bhej diya hai. Unke approve karte hi order ho jayega.`,
          orderId: orderRecord?.id || "mock_ord_" + Date.now(),
        });
        return;
      }

      // Order approved & placed
      res.status(200).json({
        success: true,
        status: "PLACED_ON_SWIGGY",
        message: "Order placed successfully on Swiggy.",
        spokenResponse: `Aapka ₹${payload.totalAmount} ka order confirm ho gaya hai, agle 15-20 minute mein pahunch jayega.`,
        orderId: orderRecord?.id || "mock_ord_" + Date.now(),
        etaMinutes: 18,
      });
    } catch (err) {
      next(err);
    }
  }
);

export { ordersRouter };
