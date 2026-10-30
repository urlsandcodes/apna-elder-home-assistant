import { getPrismaClient } from "../db/prisma.js";
import { logger } from "../logger/index.js";

export type InventoryStatus = "IN_STOCK" | "RUNNING_LOW" | "OUT_OF_STOCK";

export interface InventoryItem {
  id: string;
  householdId: string;
  itemName: string;
  normalizedName: string;
  category: string;
  quantity?: string | null;
  status: InventoryStatus;
  preferredBrand?: string | null;
  notes?: string | null;
  lastRestockedAt?: Date | null;
  updatedAt: Date;
}

// In-memory fallback if Supabase DB is not yet connected during local dev
const fallbackStore = new Map<string, InventoryItem>();

// Seed initial essential Indian household staples
function initializeDefaultStaples(householdId: string) {
  const defaults = [
    { name: "Milk (Doodh)", cat: "Dairy", brand: "Amul Taaza", qty: "1 Litre", status: "IN_STOCK" as const },
    { name: "Bread", cat: "Bakery", brand: "Harvest Gold", qty: "1 Packet", status: "IN_STOCK" as const },
    { name: "Atta (Wheat Flour)", cat: "Grains", brand: "Aashirvaad Shudh Chakki", qty: "5 kg", status: "IN_STOCK" as const },
    { name: "Tea (Chai Patti)", cat: "Beverages", brand: "Taj Mahal", qty: "500g", status: "IN_STOCK" as const },
    { name: "Sugar (Cheeni)", cat: "Pantry", brand: "Madhur Pure", qty: "1 kg", status: "IN_STOCK" as const },
    { name: "Paracetamol 650", cat: "Medicines", brand: "Dolo 650", qty: "1 Strip", status: "IN_STOCK" as const },
  ];

  for (const d of defaults) {
    const key = `${householdId}:${d.name.toLowerCase()}`;
    if (!fallbackStore.has(key)) {
      fallbackStore.set(key, {
        id: "mem_" + Math.random().toString(36).substring(2, 9),
        householdId,
        itemName: d.name,
        normalizedName: d.name.toLowerCase(),
        category: d.cat,
        preferredBrand: d.brand,
        quantity: d.qty,
        status: d.status,
        updatedAt: new Date(),
      });
    }
  }
}

initializeDefaultStaples("default_household");

export class InventoryService {
  /**
   * List all items for a household
   */
  static async list(householdId: string): Promise<InventoryItem[]> {
    const prisma = getPrismaClient();
    if (prisma) {
      try {
        let rows = await prisma.householdInventory.findMany({
          where: { householdId },
          orderBy: { itemName: "asc" },
        });

        // Seed initial staples if database is freshly initialized
        if (rows.length === 0) {
          const defaults = [
            { name: "Milk (Doodh)", cat: "Dairy", brand: "Amul Taaza", qty: "1 Litre" },
            { name: "Bread", cat: "Bakery", brand: "Harvest Gold", qty: "1 Packet" },
            { name: "Atta (Wheat Flour)", cat: "Grains", brand: "Aashirvaad Shudh Chakki", qty: "5 kg" },
            { name: "Tea (Chai Patti)", cat: "Beverages", brand: "Taj Mahal", qty: "500g" },
            { name: "Sugar (Cheeni)", cat: "Pantry", brand: "Madhur Pure", qty: "1 kg" },
            { name: "Paracetamol 650", cat: "Medicines", brand: "Dolo 650", qty: "1 Strip" },
          ];

          for (const d of defaults) {
            await prisma.householdInventory.create({
              data: {
                householdId,
                itemName: d.name,
                normalizedName: d.name.toLowerCase(),
                category: d.cat,
                preferredBrand: d.brand,
                quantity: d.qty,
                status: "IN_STOCK",
              },
            });
          }

          rows = await prisma.householdInventory.findMany({
            where: { householdId },
            orderBy: { itemName: "asc" },
          });
        }

        return rows as unknown as InventoryItem[];
      } catch (err) {
        logger.error({ err }, "Prisma list inventory failed, falling back to memory store");
      }
    }

    return Array.from(fallbackStore.values()).filter((item) => item.householdId === householdId);
  }

  /**
   * Find item by name (supports fuzzy/case-insensitive search)
   */
  static async findItem(householdId: string, query: string): Promise<InventoryItem | null> {
    const normalized = query.trim().toLowerCase();
    const prisma = getPrismaClient();

    if (prisma) {
      try {
        const item = await prisma.householdInventory.findFirst({
          where: {
            householdId,
            OR: [
              { normalizedName: { contains: normalized, mode: "insensitive" } },
              { itemName: { contains: normalized, mode: "insensitive" } },
            ],
          },
        });
        if (item) return item as unknown as InventoryItem;
      } catch (err) {
        logger.error({ err }, "Prisma findItem failed, checking fallback store");
      }
    }

    // Fallback match
    for (const item of fallbackStore.values()) {
      if (
        item.householdId === householdId &&
        (item.normalizedName.includes(normalized) || item.itemName.toLowerCase().includes(normalized))
      ) {
        return item;
      }
    }

    return null;
  }

  /**
   * Update or create an inventory item status (e.g. marked OUT_OF_STOCK)
   */
  static async updateStatus(params: {
    householdId: string;
    itemName: string;
    status: InventoryStatus;
    category?: string;
    preferredBrand?: string;
    quantity?: string;
  }): Promise<InventoryItem> {
    const { householdId, itemName, status, category = "Pantry", preferredBrand, quantity } = params;
    const normalized = itemName.trim().toLowerCase();
    const prisma = getPrismaClient();

    if (prisma) {
      try {
        const updated = await prisma.householdInventory.upsert({
          where: {
            householdId_normalizedName: {
              householdId,
              normalizedName: normalized,
            },
          },
          update: {
            status,
            ...(preferredBrand ? { preferredBrand } : {}),
            ...(quantity ? { quantity } : {}),
            ...(status === "IN_STOCK" ? { lastRestockedAt: new Date() } : {}),
          },
          create: {
            householdId,
            itemName,
            normalizedName: normalized,
            category,
            status,
            preferredBrand,
            quantity,
            lastRestockedAt: status === "IN_STOCK" ? new Date() : null,
          },
        });
        return updated as unknown as InventoryItem;
      } catch (err) {
        logger.error({ err }, "Prisma updateStatus failed, updating memory store");
      }
    }

    // Memory fallback
    const key = `${householdId}:${normalized}`;
    const existing = fallbackStore.get(key);
    const item: InventoryItem = {
      id: existing?.id || "mem_" + Math.random().toString(36).substring(2, 9),
      householdId,
      itemName: existing?.itemName || itemName,
      normalizedName: normalized,
      category: existing?.category || category,
      quantity: quantity || existing?.quantity,
      preferredBrand: preferredBrand || existing?.preferredBrand,
      status,
      lastRestockedAt: status === "IN_STOCK" ? new Date() : existing?.lastRestockedAt,
      updatedAt: new Date(),
    };
    fallbackStore.set(key, item);
    return item;
  }
}
