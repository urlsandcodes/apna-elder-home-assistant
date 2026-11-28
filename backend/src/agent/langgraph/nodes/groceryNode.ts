import { AIMessage } from "@langchain/core/messages";
import { ApnaAgentStateType } from "../state.js";
import { CartValidator } from "../cartValidator.js";
import { McpClientManager } from "../../../mcp/mcpClient.js";
import { InventoryService } from "../../../inventory/inventoryService.js";

/**
 * Grocery & Food Restock Node:
 * - Updates pantry stock status
 * - Performs 24-hour duplicate order check
 * - Calls Swiggy MCP to create cart
 * - Enforces ₹500 spend guardrail
 */
export async function groceryNode(state: ApnaAgentStateType): Promise<Partial<ApnaAgentStateType>> {
  const text = state.latestUtterance.toLowerCase();
  const { householdId, approvalLimit, elderName } = state;

  // 1. Party / Large Food Order (> ₹500 Guardrail test)
  if (/(party|पार्टी|4 dal makhani|6 paneer)/i.test(text)) {
    const dalItem = (await McpClientManager.searchFood("dal makhani"))[0];
    const paneerItem = (await McpClientManager.searchFood("paneer"))[0];
    const cart = McpClientManager.createCart([
      { item: dalItem, quantity: 2 },
      { item: paneerItem, quantity: 2 },
    ]);

    const title = elderName.toLowerCase().includes("papa") ? "Papa" : "Ma";
    const spoken = `${title}, yeh party order ₹${cart.grandTotal} ka hai, jo ₹${approvalLimit} ki auto-limit se zyada hai. Maine beta ke WhatsApp par approval bhej diya hai.`;

    return {
      activeCart: cart,
      status: "NONE",
      requiresCaregiverApproval: true,
      messages: [new AIMessage(spoken)],
    };
  }

  // 2. Identify staple or food item (supports Devanagari + Hinglish + English)
  let matchedItem = "Doodh";
  let isFood = false;

  if (/(samosa|समोसा|guest|गेस्ट|मेहमान|snacks|नाश्ता)/i.test(text)) {
    matchedItem = "samosa";
    isFood = true;
  } else if (/(bread|ब्रेड)/i.test(text)) {
    matchedItem = "Bread";
  } else if (/(atta|आटा)/i.test(text)) {
    matchedItem = "Atta";
  } else if (/(chai|चाय|tea)/i.test(text)) {
    matchedItem = "Tea";
  } else if (/(cheeni|चीनी|sugar)/i.test(text)) {
    matchedItem = "Sugar";
  } else if (/(dawai|दवाई|दवा|dolo|डोलो|medicine|paracetamol)/i.test(text)) {
    matchedItem = "Paracetamol 650";
  } else if (/(paneer|पनीर)/i.test(text)) {
    matchedItem = "paneer";
    isFood = true;
  } else if (/(dal|दाल)/i.test(text)) {
    matchedItem = "dal makhani";
    isFood = true;
  } else if (/(khichdi|खिचड़ी|khana|खाना|खाने)/i.test(text)) {
    matchedItem = "khichdi";
    isFood = true;
  }

  const title = elderName.toLowerCase().includes("papa") ? "Papa" : "Ma";

  // 2b. Pantry Availability Inquiry ("bread h kya?", "doodh hai kya?", "atta bacha hai?")
  const isPantryInquiry =
    /(hai\s*kya|h\s*kya|है\s*क्या|bacha\s*hai|बचा\s*है|stock|ghar\s*mein\s*hai|ghar\s*par\s*hai|do\s+we\s+have)/i.test(text) &&
    !/(khatam|khatm|खत्म|manga\s*do|mangwa\s*do|मंगा\s*दो|order)/i.test(text);

  if (isPantryInquiry && !isFood) {
    const pantryItem = await InventoryService.findItem(householdId, matchedItem);
    if (pantryItem && pantryItem.status === "IN_STOCK") {
      const brandNote = pantryItem.preferredBrand ? ` (${pantryItem.preferredBrand})` : "";
      const spoken = `Haan ${title}, ghar par ${pantryItem.itemName}${brandNote} abhi stock mein hai. Kya aapko aur mangwana hai?`;
      return {
        status: "NONE",
        inventoryUpdated: null,
        messages: [new AIMessage(spoken)],
      };
    }
  }

  // 3. 24-Hour Duplicate Item Check
  const isDuplicate = await CartValidator.hasOrderedInLast24Hours(householdId, matchedItem);

  // 4. Update Inventory Table ONLY when user explicitly says item is finished/out of stock
  const isExplicitlyOutOfStock = /(khatam|khatm|खत्म|ख़त्म|nahi\s+hai|नहीं\s+है|finish|empty|out\s+of\s+stock)/i.test(text);
  let invUpdated = null;
  if (!isFood && isExplicitlyOutOfStock) {
    const updated = await InventoryService.updateStatus({
      householdId,
      itemName: matchedItem,
      status: "OUT_OF_STOCK",
    });
    invUpdated = {
      itemName: updated.itemName,
      status: updated.status,
      preferredBrand: updated.preferredBrand || undefined,
    };
  }

  // 5. Query Swiggy MCP Engine
  const commerceMatches = isFood 
    ? await McpClientManager.searchFood(matchedItem)
    : await McpClientManager.searchInstamart(matchedItem);

  const chosen = commerceMatches[0];
  const cart = McpClientManager.createCart([{ item: chosen, quantity: 1 }]);

  // 6. Spend Guardrail Check
  const isAboveLimit = cart.grandTotal > approvalLimit;

  let spoken = "";
  if (isAboveLimit) {
    spoken = `${title}, yeh order ₹${cart.grandTotal} ka hai, jo ₹${approvalLimit} ki limit se zyada hai. Maine caregiver ke WhatsApp par link bhej diya hai.`;
    return {
      activeCart: cart,
      status: "NONE",
      requiresCaregiverApproval: true,
      inventoryUpdated: invUpdated,
      messages: [new AIMessage(spoken)],
    };
  }

  // Under ₹500: Stage 60s confirmation modal
  if (isDuplicate) {
    spoken = `${title}, yeh item pichle 24 ghante mein bhi aaya tha. Maine ₹${cart.grandTotal} ka ${chosen.name} cart mein jod diya hai. Kya confirm kar doon?`;
  } else {
    spoken = `${title}, maine ${chosen.name} cart mein jod diya hai. Delivery ke sath kul ₹${cart.grandTotal} hua hai. Kya order confirm kar doon?`;
  }

  const cashTip = CartValidator.formatCashTip(elderName, cart.grandTotal);

  return {
    activeCart: cart,
    status: "PENDING_CONFIRMATION",
    isDuplicateOrder: isDuplicate,
    requiresCaregiverApproval: false,
    inventoryUpdated: invUpdated,
    cashReminder: cashTip,
    messages: [new AIMessage(spoken)],
  };
}
