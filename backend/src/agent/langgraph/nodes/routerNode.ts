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

  // 3. Cancellation & Deferral ("Nahi", "Rehne do", "Thodi der mein mangana", "Baad mein", "Cancel", "No", "Later")
  const cancelRegex = /(nahi|nahin|नहीं|rehne\s*do|rehendo|रहने\s*दो|cancel|कैंसिल|mat\s*karo|मत\s*करो|mat\s*manga|मत\s*मंगा|thodi\s*der|थोड़ी\s*देर|baad\s*mein|baad\s*me|बाद\s*में|ruk\s*jao|रुक\s*जाओ|later|not\s*now|\bno\b|nope|don'?t)/i;
  if (cancelRegex.test(text)) {
    return { classifiedIntent: "CANCELLATION" };
  }

  // 4. Cart Inquiries ("Cart me kya hai?", "कार्ट में क्या है?", "कार्ड में क्या है?", "Total kitna hua?")
  const cartInquiryRegex = /(cart|कार्ट|कार्ड|card\s+me|total|टोटल|kitna|कितना|कितने|price|कीमत|kya\s+hai|क्या\s+है|bill|बिल)/i;
  if (cartInquiryRegex.test(text)) {
    return { classifiedIntent: "CART_INQUIRY" };
  }

  // 5. Grocery / Food / Restock requests (Devanagari + Hinglish + English)
  const commerceRegex = /(doodh|दूध|milk|bread|ब्रेड|atta|आटा|chai|चाय|tea|cheeni|चीनी|sugar|dawai|दवाई|दवा|medicine|dolo|डोलो|khana|खाना|खाने|samosa|समोसा|dhokla|ढोकला|gulab\s*jamun|गुलाब\s*जामुन|mithai|मिठाई|paneer|पनीर|dal|दाल|khichdi|खिचड़ी|guest|गेस्ट|mehman|मेहमान|snacks|नाश्ता|party|पार्टी|khatam|khatm|खत्म|ख़त्म|nahi\s+hai|नहीं\s+है|swiggy|instamart)/i;
  if (commerceRegex.test(text)) {
    return { classifiedIntent: "COMMERCE_RESTOCK" };
  }

  // 6. Affirmation / Confirmation ("Haan", "Hah", "Thik hai", "Kar do", "Yes", "Okay", "Confirm")
  const confirmRegex = /(haan|han|hah|हां|हाँ|thik\s*hai|theek\s*hai|ठीक\s*है|kar\s*do|kardo|कर\s*दो|करदो|mangwa\s*do|manga\s*do|मंगवा\s*दो|मंगा\s*दो|okay|\bok\b|confirm|कन्फर्म|\byes\b|yeah|yep|sure|go\s*ahead|do\s*it)/i;
  if (confirmRegex.test(text)) {
    // GATE: Only allow confirmation if there is an active cart in PENDING_CONFIRMATION state!
    if (state.activeCart && state.status === "PENDING_CONFIRMATION") {
      return { classifiedIntent: "AFFIRMATION" };
    }
    // If no active cart, route to OUT_OF_SCOPE with explanatory response
    return { classifiedIntent: "OUT_OF_SCOPE" };
  }

  // 7. Generic order verb without item ("manga do", "order karo")
  if (/(manga\s*do|mangwa\s*do|order|मंगा\s*दो|मंगवा\s*दो|ऑर्डर)/i.test(text)) {
    return { classifiedIntent: "COMMERCE_RESTOCK" };
  }

  // 8. General / Out of scope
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
