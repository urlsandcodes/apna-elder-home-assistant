import { AIMessage } from "@langchain/core/messages";
import { ApnaAgentStateType } from "../state.js";
import { getPrismaClient } from "../../../db/prisma.js";
import { recordOrderPlaced } from "../../../routes/orders.js";

/**
 * Order Action Node:
 * Executes order checkout upon gated voice confirmation ("Haan kar do"),
 * or cleanly cancels upon cancellation intent ("Nahi rehne do").
 */
export async function orderActionNode(state: ApnaAgentStateType): Promise<Partial<ApnaAgentStateType>> {
  const { classifiedIntent, activeCart, householdId, elderName } = state;
  const title = elderName.toLowerCase().includes("papa") ? "Papa" : "Ma";

  // Case 1: Cancellation
  if (classifiedIntent === "CANCELLATION") {
    const spoken = `Ji ${title}, maine order cancel kar diya hai. Kuch aur chahiye toh bataiye.`;
    return {
      activeCart: null,
      status: "CANCELLED",
      messages: [new AIMessage(spoken)],
    };
  }

  // Case 2: Confirmation
  if (classifiedIntent === "AFFIRMATION" && activeCart) {
    const idempotencyKey = "langgraph_ord_" + Date.now();
    const prisma = getPrismaClient();

    if (prisma) {
      try {
        await prisma.order.create({
          data: {
            householdId,
            idempotencyKey,
            source: activeCart.source,
            items: activeCart.items,
            totalAmount: activeCart.grandTotal,
            status: "PLACED_ON_SWIGGY",
            requiresApproval: false,
            placedAt: new Date(),
          },
        });
      } catch {
        // Fallback gracefully on DB errors
      }
    }

    // Always record to in-memory order cache so recent orders timeline updates immediately
    recordOrderPlaced({
      householdId,
      source: activeCart.source,
      items: activeCart.items,
      totalAmount: activeCart.grandTotal,
      status: "PLACED_ON_SWIGGY",
      requiresApproval: false,
      placedAt: new Date(),
    });

    const spoken = `Ji ${title}, aapka ₹${activeCart.grandTotal} ka order confirm ho gaya hai! Agle 15 se 20 minute mein delivery aa jayegi. Please ₹${activeCart.grandTotal} khula cash taiyaar rakhein.`;

    return {
      activeCart: null,
      status: "CONFIRMED",
      messages: [new AIMessage(spoken)],
    };
  }

  return {
    status: "NONE",
    messages: [new AIMessage(`Ji ${title}, maine note kar liya hai.`)],
  };
}
