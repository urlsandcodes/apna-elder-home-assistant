import { ApnaAgentStateType, AgentIntent } from "../state.js";
import { CartValidator } from "../cartValidator.js";

/**
 * Router Node: Classifies intent and applies safety gating.
 * A confirmation ("Haan kar do") is GATED: it only routes to order execution
 * if an active cart is waiting in PENDING_CONFIRMATION status.
 */
export async function routerNode(state: ApnaAgentStateType): Promise<Partial<ApnaAgentStateType>> {
  const text = state.latestUtterance.toLowerCase().trim();

  // 1. Emergency Check
  if (CartValidator.isEmergencyDistress(text)) {
    return {
      classifiedIntent: "EMERGENCY_SOS",
      isEmergencySos: true,
    };
  }

  // 2. Prescription Drug Check
  if (CartValidator.isPrescriptionDrug(text)) {
    return {
      classifiedIntent: "PRESCRIPTION_ALERT",
      isPrescriptionDrug: true,
    };
  }

  // 3. Affirmation / Confirmation ("Haan", "Kar do", "Okay", "Confirm")
  const confirmWords = ["haan kar do", "kar do", "kardo", "mangwa do", "theek hai kar do", "okay", "confirm", "haan beta", "haan"];
  if (confirmWords.some((w) => text === w || text.startsWith(w) || text.includes("haan kar do"))) {
    // GATE: Only allow confirmation if there is an active cart in PENDING_CONFIRMATION state!
    if (state.activeCart && state.status === "PENDING_CONFIRMATION") {
      return { classifiedIntent: "AFFIRMATION" };
    }
    // If no active cart, route to OUT_OF_SCOPE with explanatory response
    return { classifiedIntent: "OUT_OF_SCOPE" };
  }

  // 4. Cancellation ("Nahi rehne do", "Cancel", "Mat karo")
  const cancelWords = ["nahi rehne do", "rehne do", "cancel", "mat karo", "nahi chahiye", "rehendo"];
  if (cancelWords.some((w) => text.includes(w))) {
    return { classifiedIntent: "CANCELLATION" };
  }

  // 5. Cart Inquiries ("Cart me kya hai?", "Total kitna hua?")
  if (text.includes("cart me kya") || text.includes("cart mein kya") || text.includes("kya hai cart") ||
      text.includes("total") || text.includes("kitna hua") || text.includes("price") || text.includes("kitne rupaye")) {
    return { classifiedIntent: "CART_INQUIRY" };
  }

  // 6. Grocery / Food / Restock requests
  const commerceKeywords = ["doodh", "milk", "bread", "atta", "chai", "tea", "cheeni", "sugar",
    "dawai", "medicine", "dolo", "khana", "paneer", "dal makhani", "khatam", "khatm", "nahi hai",
    "manga do", "mangwa do", "order", "swiggy", "instamart"];
  if (commerceKeywords.some((w) => text.includes(w))) {
    return { classifiedIntent: "COMMERCE_RESTOCK" };
  }

  // 7. General / Out of scope
  return { classifiedIntent: "OUT_OF_SCOPE" };
}

/**
 * Conditional Edge Selector: Routes from routerNode to destination nodes
 */
export function routeNext(state: ApnaAgentStateType): string {
  switch (state.classifiedIntent) {
    case "EMERGENCY_SOS":
      return "emergency_sos_node";
    case "PRESCRIPTION_ALERT":
      return "prescription_guardrail_node";
    case "AFFIRMATION":
      return "order_action_node";
    case "CANCELLATION":
      return "order_action_node";
    case "CART_INQUIRY":
      return "cart_inquiry_node";
    case "COMMERCE_RESTOCK":
      return "grocery_node";
    case "OUT_OF_SCOPE":
    default:
      return "out_of_scope_node";
  }
}
