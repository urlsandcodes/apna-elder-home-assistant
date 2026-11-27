import { AIMessage } from "@langchain/core/messages";
import { ApnaAgentStateType } from "../state.js";

/**
 * Cart Inquiry Node:
 * Explains cart contents and pricing without modifying or resetting in-flight state.
 */
export async function cartInquiryNode(state: ApnaAgentStateType): Promise<Partial<ApnaAgentStateType>> {
  const { activeCart, elderName } = state;
  const title = elderName.toLowerCase().includes("papa") ? "Papa" : "Ma";

  if (!activeCart || !activeCart.items || activeCart.items.length === 0) {
    const spoken = `${title}, abhi aapka cart khali hai. Aapko jo bhi grocery ya khana chahiye, bas bol dijiye main jod dunga.`;
    return {
      messages: [new AIMessage(spoken)],
    };
  }

  const itemsDesc = activeCart.items.map((i) => `${i.quantity} packet ${i.name}`).join(", ");
  const spoken = `${title}, aapke cart mein ${itemsDesc} hai. Items ka ₹${activeCart.subtotal} aur delivery ka ₹${activeCart.deliveryFee}, kul milakar ₹${activeCart.grandTotal} hua hai. Kya main order confirm kar doon?`;

  return {
    messages: [new AIMessage(spoken)],
  };
}
