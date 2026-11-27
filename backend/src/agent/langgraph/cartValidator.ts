import { CartPayload } from "../../mcp/mcpClient.js";
import { getPrismaClient } from "../../db/prisma.js";

/**
 * Domain Service: Contains all validation, calculation, and safety check methods.
 * By keeping methods here rather than inside the LangGraph state, the state remains
 * 100% JSON-serializable and checkpointable across distributed workers.
 */
export class CartValidator {
  private static readonly PRESCRIPTION_KEYWORDS = [
    "bp ki dawai", "blood pressure", "telma", "amlodipine",
    "sugar ki dawai", "diabetes", "glycomet", "metformin", "insulin",
    "cholesterol", "atorvastatin", "thyroid", "thyronorm",
    "schedule h", "antibiotic", "sleeping pill"
  ];

  private static readonly SOS_KEYWORDS = [
    "bachao", "chot lag gayi", "gir gaye", "chakkar aa raha hai",
    "saans nahi aa rahi", "emergency", "madad karo", "help me"
  ];

  /**
   * Check if requested item is already in active cart
   */
  static isDuplicateInCart(cart: CartPayload | null, itemName: string): boolean {
    if (!cart || !cart.items || cart.items.length === 0) return false;
    const lower = itemName.toLowerCase();
    return cart.items.some((i) => i.name.toLowerCase().includes(lower));
  }

  /**
   * 24-Hour Duplicate Item Check against Order History
   */
  static async hasOrderedInLast24Hours(householdId: string, itemName: string): Promise<boolean> {
    const prisma = getPrismaClient();
    const lower = itemName.toLowerCase();

    if (prisma) {
      try {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const orders = await prisma.order.findMany({
          where: {
            householdId,
            createdAt: { gte: since },
          },
        });

        for (const order of orders) {
          const items = order.items as Array<{ name?: string }>;
          if (Array.isArray(items)) {
            if (items.some((i) => i.name && i.name.toLowerCase().includes(lower))) {
              return true;
            }
          }
        }
      } catch {
        // Fallback to false on DB errors
      }
    }
    return false;
  }

  /**
   * Check if text mentions a Schedule H prescription drug requiring doctor Rx
   */
  static isPrescriptionDrug(text: string): boolean {
    const lower = text.toLowerCase();
    return this.PRESCRIPTION_KEYWORDS.some((kw) => lower.includes(kw));
  }

  /**
   * Check if text is an emergency SOS distress call
   */
  static isEmergencyDistress(text: string): boolean {
    const lower = text.toLowerCase();
    return this.SOS_KEYWORDS.some((kw) => lower.includes(kw));
  }

  /**
   * Format friendly cash preparation reminder
   */
  static formatCashTip(elderName: string, amount: number): string {
    const title = elderName.toLowerCase().includes("papa") ? "Papa" : "Ma";
    return `💵 ${title}, ₹${amount} khula cash taiyaar rakhein (Delivery in 15 se 20 minute)`;
  }
}
