import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { InventoryService } from "../inventory/inventoryService.js";
import { env } from "../config/env.js";

const inventoryRouter = Router();

const updateStatusSchema = z.object({
  householdId: z.string().default(env.DEFAULT_HOUSEHOLD_ID),
  itemName: z.string().min(1),
  status: z.enum(["IN_STOCK", "RUNNING_LOW", "OUT_OF_STOCK"]),
  category: z.string().optional(),
  preferredBrand: z.string().optional(),
  quantity: z.string().optional(),
});

inventoryRouter.get(
  "/",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const householdId = (req.query.householdId as string) || env.DEFAULT_HOUSEHOLD_ID;
      const items = await InventoryService.list(householdId);

      res.status(200).json({
        success: true,
        data: items,
      });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.patch(
  "/status",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = updateStatusSchema.parse(req.body);
      const updated = await InventoryService.updateStatus(body);

      res.status(200).json({
        success: true,
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }
);

export { inventoryRouter };
