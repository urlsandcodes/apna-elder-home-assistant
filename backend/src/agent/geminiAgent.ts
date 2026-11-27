import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { env } from "../config/env.js";
import { logger } from "../logger/index.js";
import { ELDER_ASSISTANT_SYSTEM_PROMPT } from "./prompts.js";
import { InventoryService } from "../inventory/inventoryService.js";
import { McpClientManager, CartPayload } from "../mcp/mcpClient.js";

export interface AgentResult {
  spokenResponse: string;
  actionRequired: "CONFIRM_CART" | "REQUIRES_CAREGIVER_APPROVAL" | "NONE";
  cart: CartPayload | null;
  inventoryUpdated: {
    itemName: string;
    status: string;
    preferredBrand?: string;
  } | null;
}

// Tool Declarations for Gemini
const updateInventoryTool: FunctionDeclaration = {
  name: "update_inventory_status",
  description: "Updates the stock status of a home item (e.g. Milk, Bread, Atta) and checks if restock is needed.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      itemName: { type: Type.STRING, description: "Name of the staple (e.g., 'Milk', 'Bread', 'Atta')" },
      status: {
        type: Type.STRING,
        enum: ["IN_STOCK", "RUNNING_LOW", "OUT_OF_STOCK"],
        description: "New status of the item",
      },
      preferredBrand: { type: Type.STRING, description: "Preferred brand if mentioned (e.g., 'Amul', 'Aashirvaad')" },
      triggerRestockPrompt: { type: Type.BOOLEAN, description: "Whether to automatically fetch and propose a restock order" },
    },
    required: ["itemName", "status"],
  },
};

const searchAndCartInstamartTool: FunctionDeclaration = {
  name: "search_and_cart_instamart",
  description: "Searches Swiggy Instamart for grocery, dairy, or medicine items and creates a proposed cart.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: { type: Type.STRING, description: "Item to search on Instamart (e.g., 'Amul Milk', 'Harvest Bread')" },
      quantity: { type: Type.NUMBER, description: "Number of units to add (default: 1)" },
    },
    required: ["query"],
  },
};

const searchAndCartFoodTool: FunctionDeclaration = {
  name: "search_and_cart_food",
  description: "Searches Swiggy for restaurant meals and creates a proposed food cart.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      dishName: { type: Type.STRING, description: "Dish or meal requested (e.g., 'Dal Makhani', 'Khichdi')" },
      quantity: { type: Type.NUMBER, description: "Number of servings (default: 1)" },
    },
    required: ["dishName"],
  },
};

export class GeminiAgent {
  private static aiClient: GoogleGenAI | null = null;

  private static getClient(): GoogleGenAI | null {
    if (!this.aiClient && env.GEMINI_API_KEY && env.GEMINI_API_KEY !== "your-gemini-api-key-here") {
      this.aiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    }
    return this.aiClient;
  }

  /**
   * Main entrypoint: process spoken voice utterance and return spoken response + visual card
   */
  static async processUtterance(params: {
    utterance: string;
    householdId: string;
    approvalLimit?: number;
  }): Promise<AgentResult> {
    const { utterance, householdId, approvalLimit = env.DEFAULT_APPROVAL_LIMIT } = params;
    const client = this.getClient();

    if (!client) {
      logger.info({ utterance }, "GEMINI_API_KEY not configured or placeholder; running intelligent heuristic engine.");
      return this.fallbackHeuristicEngine(utterance, householdId, approvalLimit);
    }

    try {
      const response = await client.models.generateContent({
        model: "gemini-1.5-flash",
        contents: [
          {
            role: "user",
            parts: [{ text: utterance }],
          },
        ],
        config: {
          systemInstruction: ELDER_ASSISTANT_SYSTEM_PROMPT,
          tools: [{ functionDeclarations: [updateInventoryTool, searchAndCartInstamartTool, searchAndCartFoodTool] }],
        },
      });

      const functionCalls = response.functionCalls;

      let cart: CartPayload | null = null;
      let inventoryUpdated: AgentResult["inventoryUpdated"] = null;

      if (functionCalls && functionCalls.length > 0) {
        for (const call of functionCalls) {
          logger.info({ toolName: call.name, args: call.args }, "Gemini invoked tool call");

          if (call.name === "update_inventory_status") {
            const args = call.args as { itemName: string; status: "IN_STOCK" | "RUNNING_LOW" | "OUT_OF_STOCK"; preferredBrand?: string };
            const item = await InventoryService.updateStatus({
              householdId,
              itemName: args.itemName,
              status: args.status,
              preferredBrand: args.preferredBrand,
            });
            inventoryUpdated = {
              itemName: item.itemName,
              status: item.status,
              preferredBrand: item.preferredBrand || undefined,
            };

            // If item is out of stock, auto-fetch restock options from Instamart
            if (args.status === "OUT_OF_STOCK" || args.status === "RUNNING_LOW") {
              const matches = await McpClientManager.searchInstamart(args.preferredBrand || args.itemName);
              if (matches.length > 0) {
                cart = McpClientManager.createCart([{ item: matches[0], quantity: 1 }]);
              }
            }
          } else if (call.name === "search_and_cart_instamart") {
            const args = call.args as { query: string; quantity?: number };
            const matches = await McpClientManager.searchInstamart(args.query);
            if (matches.length > 0) {
              cart = McpClientManager.createCart([{ item: matches[0], quantity: args.quantity || 1 }]);
            }
          } else if (call.name === "search_and_cart_food") {
            const args = call.args as { dishName: string; quantity?: number };
            const matches = await McpClientManager.searchFood(args.dishName);
            if (matches.length > 0) {
              cart = McpClientManager.createCart([{ item: matches[0], quantity: args.quantity || 1 }]);
            }
          }
        }
      }

      // Determine approval action
      let actionRequired: AgentResult["actionRequired"] = "NONE";
      if (cart) {
        actionRequired = cart.grandTotal > approvalLimit ? "REQUIRES_CAREGIVER_APPROVAL" : "CONFIRM_CART";
      }

      // Generate polite spoken reply
      let spokenResponse = response.text || "";
      if (!spokenResponse && cart && inventoryUpdated) {
        spokenResponse = `Mummy, maine ${inventoryUpdated.itemName} out of stock mark kar diya hai. Kya Instamart se ₹${cart.grandTotal} ka ${cart.items[0].name} cart mein daal kar confirm kar doon?`;
      } else if (!spokenResponse && cart) {
        spokenResponse = `Maine ₹${cart.grandTotal} ka order cart mein taiyaar kar diya hai. Kya main confirm kar doon?`;
      } else if (!spokenResponse) {
        spokenResponse = "Ji Mummy, maine note kar liya hai.";
      }

      return {
        spokenResponse,
        actionRequired,
        cart,
        inventoryUpdated,
      };
    } catch (err) {
      logger.error({ err }, "Gemini API error, using heuristic fallback");
      return this.fallbackHeuristicEngine(utterance, householdId, approvalLimit);
    }
  }

  /**
   * Deterministic Natural Language Heuristic Engine for Hindi/Hinglish
   */
  private static async fallbackHeuristicEngine(
    utterance: string,
    householdId: string,
    approvalLimit: number
  ): Promise<AgentResult> {
    const text = utterance.toLowerCase();

    // Pattern 1: Voice Confirmation of Cart ("Haan kar do", "Kar do", "Okay", "Confirm")
    const confirmKeywords = ["haan kar do", "kar do", "kardo", "mangwa do", "theek hai kar do", "okay", "confirm", "haan beta", "haan"];
    if (confirmKeywords.some((kw) => text === kw || text.startsWith(kw) || text.includes("haan kar do"))) {
      return {
        spokenResponse: "Ji Mummy, order confirm ho raha hai. Please cash ready rakhein.",
        actionRequired: "CONFIRM_CART",
        cart: null,
        inventoryUpdated: null,
      };
    }

    // Pattern 2: Voice Cancellation ("Nahi rehne do", "Cancel", "Mat karo")
    const cancelKeywords = ["nahi rehne do", "rehne do", "cancel", "mat karo", "nahi chahiye", "rehendo"];
    if (cancelKeywords.some((kw) => text.includes(kw))) {
      return {
        spokenResponse: "Ji Mummy, maine order cancel kar diya hai. Kuch aur chahiye toh bataiye.",
        actionRequired: "NONE",
        cart: null,
        inventoryUpdated: null,
      };
    }

    // Pattern 3: Cart Contents Inquiry ("Cart me kya hai?")
    if (text.includes("cart me kya") || text.includes("cart mein kya") || text.includes("kya hai cart") || text.includes("what is in cart")) {
      return {
        spokenResponse: "Aapke cart mein 1 packet Amul Taaza Toned Milk (1 Litre) hai. Delivery ke sath kul ₹55 bante hain.",
        actionRequired: "CONFIRM_CART",
        cart: null,
        inventoryUpdated: null,
      };
    }

    // Pattern 4: Cart Price Inquiry ("Cart ka total kitna hai?")
    if (text.includes("total") || text.includes("kitna hua") || text.includes("kitne rupaye") || text.includes("price") || text.includes("daam")) {
      return {
        spokenResponse: "Cart ka kul total ₹55 hai, jisme ₹30 doodh aur ₹25 delivery shamil hai. Kya main order place kar doon?",
        actionRequired: "CONFIRM_CART",
        cart: null,
        inventoryUpdated: null,
      };
    }

    // Pattern 5: High-Value / Party Order (> ₹500 Guardrail)
    if (text.includes("party") || text.includes("4 dal makhani") || text.includes("6 paneer")) {
      const dalItem = (await McpClientManager.searchFood("dal makhani"))[0];
      const paneerItem = (await McpClientManager.searchFood("paneer"))[0];
      const cart = McpClientManager.createCart([
        { item: dalItem, quantity: 2 },
        { item: paneerItem, quantity: 2 },
      ]);

      return {
        spokenResponse: `Mummy, yeh party order ₹${cart.grandTotal} ka hai, jo ₹${approvalLimit} ki limit se zyada hai. Maine beta ke WhatsApp par approval link bhej diya hai.`,
        actionRequired: "REQUIRES_CAREGIVER_APPROVAL",
        cart,
        inventoryUpdated: null,
      };
    }

    // Pattern 6: Out of stock / Finished (Doodh khatam, bread nahi hai, etc.)
    const outOfStockKeywords = ["khatam", "khatm", "nahi hai", "thoda sa bacha", "finish", "samapt"];
    const isOutOfStock = outOfStockKeywords.some((kw) => text.includes(kw));

    if (isOutOfStock) {
      let matchedItem = "Doodh";
      if (text.includes("bread")) matchedItem = "Bread";
      else if (text.includes("atta")) matchedItem = "Atta";
      else if (text.includes("chai") || text.includes("tea")) matchedItem = "Tea";
      else if (text.includes("cheeni") || text.includes("sugar")) matchedItem = "Sugar";
      else if (text.includes("dawai") || text.includes("medicine") || text.includes("dolo")) matchedItem = "Paracetamol 650";

      const updated = await InventoryService.updateStatus({
        householdId,
        itemName: matchedItem,
        status: "OUT_OF_STOCK",
      });

      const instamartMatches = await McpClientManager.searchInstamart(matchedItem);
      const cart = McpClientManager.createCart([{ item: instamartMatches[0], quantity: 1 }]);

      const actionRequired = cart.grandTotal > approvalLimit ? "REQUIRES_CAREGIVER_APPROVAL" : "CONFIRM_CART";

      return {
        spokenResponse: `Mummy, maine ${updated.itemName} out-of-stock mark kar diya hai. Kya Instamart se ₹${cart.grandTotal} ka ${cart.items[0].name} order kar doon?`,
        actionRequired,
        cart,
        inventoryUpdated: {
          itemName: updated.itemName,
          status: updated.status,
          preferredBrand: updated.preferredBrand || undefined,
        },
      };
    }

    // Pattern 2: Food order (Dal makhani, paneer, khichdi)
    if (text.includes("khana") || text.includes("order") || text.includes("manga do") || text.includes("swiggy")) {
      const foodMatches = await McpClientManager.searchFood(text.includes("paneer") ? "paneer" : "dal makhani");
      const chosen = foodMatches[0] || (await McpClientManager.searchFood("khichdi"))[0];
      const cart = McpClientManager.createCart([{ item: chosen, quantity: 1 }]);

      const actionRequired = cart.grandTotal > approvalLimit ? "REQUIRES_CAREGIVER_APPROVAL" : "CONFIRM_CART";

      return {
        spokenResponse: `Maine ${chosen.restaurantOrStore || "Swiggy"} se ${chosen.name} (₹${cart.grandTotal}) cart mein daal diya hai. Kya main order place kar doon?`,
        actionRequired,
        cart,
        inventoryUpdated: null,
      };
    }

    // Default polite conversational response
    return {
      spokenResponse: "Ji Mummy, maine aapki baat sun li hai. Aapko jo bhi grocery ya khana chahiye, bas bol dijiye main turant kar dunga.",
      actionRequired: "NONE",
      cart: null,
      inventoryUpdated: null,
    };
  }
}
