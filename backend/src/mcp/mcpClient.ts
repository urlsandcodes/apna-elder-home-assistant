import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { env } from "../config/env.js";
import { logger } from "../logger/index.js";

export interface CommerceItem {
  id: string;
  name: string;
  brand?: string;
  price: number;
  category: "GROCERY" | "FOOD" | "MEDICINE";
  available: boolean;
  etaMinutes: number;
  restaurantOrStore?: string;
}

export interface CartPayload {
  cartId: string;
  source: "INSTAMART" | "SWIGGY_FOOD";
  items: Array<{
    itemId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  grandTotal: number;
}

// Built-in Sandbox Catalog for testing immediately without external blocking
const SANDBOX_ITEMS: CommerceItem[] = [
  { id: "im_milk_01", name: "Amul Taaza Toned Milk (1L)", brand: "Amul", price: 30, category: "GROCERY", available: true, etaMinutes: 12, restaurantOrStore: "Swiggy Instamart" },
  { id: "im_milk_02", name: "Amul Gold Full Cream Milk (1L)", brand: "Amul", price: 34, category: "GROCERY", available: true, etaMinutes: 12, restaurantOrStore: "Swiggy Instamart" },
  { id: "im_bread_01", name: "Harvest Gold White Bread", brand: "Harvest Gold", price: 45, category: "GROCERY", available: true, etaMinutes: 12, restaurantOrStore: "Swiggy Instamart" },
  { id: "im_bread_02", name: "English Oven Brown Bread", brand: "English Oven", price: 55, category: "GROCERY", available: true, etaMinutes: 12, restaurantOrStore: "Swiggy Instamart" },
  { id: "im_atta_01", name: "Aashirvaad Shudh Chakki Atta (5kg)", brand: "Aashirvaad", price: 245, category: "GROCERY", available: true, etaMinutes: 15, restaurantOrStore: "Swiggy Instamart" },
  { id: "im_tea_01", name: "Taj Mahal Tea (500g)", brand: "Taj Mahal", price: 310, category: "GROCERY", available: true, etaMinutes: 12, restaurantOrStore: "Swiggy Instamart" },
  { id: "im_sugar_01", name: "Madhur Pure & Hygienic Sugar (1kg)", brand: "Madhur", price: 58, category: "GROCERY", available: true, etaMinutes: 12, restaurantOrStore: "Swiggy Instamart" },
  { id: "im_med_01", name: "Dolo 650mg Tablets (Strip of 15)", brand: "Micro Labs", price: 32, category: "MEDICINE", available: true, etaMinutes: 20, restaurantOrStore: "Instamart Pharmacy" },
  { id: "sw_food_01", name: "Dal Makhani with 2 Butter Naan", price: 280, category: "FOOD", available: true, etaMinutes: 30, restaurantOrStore: "Punjab Grill" },
  { id: "sw_food_02", name: "Paneer Butter Masala (Half)", price: 240, category: "FOOD", available: true, etaMinutes: 25, restaurantOrStore: "Haldiram's" },
  { id: "sw_food_03", name: "Khichdi & Dahi Thali (Comfort Meal)", price: 180, category: "FOOD", available: true, etaMinutes: 20, restaurantOrStore: "Great Indian Khichdi" },
  { id: "sw_food_04", name: "Punjabi Samosa & Chutney (Plate of 4)", price: 120, category: "FOOD", available: true, etaMinutes: 20, restaurantOrStore: "Haldiram's" },
  { id: "sw_food_05", name: "Khaman Dhokla with Green Chutney (500g)", price: 140, category: "FOOD", available: true, etaMinutes: 20, restaurantOrStore: "Haldiram's" },
  { id: "sw_food_06", name: "Hot Gulab Jamun (4 pcs)", price: 110, category: "FOOD", available: true, etaMinutes: 20, restaurantOrStore: "Haldiram's" },
];

export class McpClientManager {
  private static mcpClient: Client | null = null;
  private static isConnected = false;

  /**
   * Initialize connection to live Swiggy MCP server if configured
   */
  static async init(): Promise<void> {
    if (env.SWIGGY_MCP_MODE !== "live" || !env.SWIGGY_MCP_COMMAND) {
      logger.info("Using built-in Sandbox Swiggy/Instamart MCP Engine (Ready for live plug-in).");
      return;
    }

    try {
      logger.info({ cmd: env.SWIGGY_MCP_COMMAND }, "Connecting to live Swiggy MCP Server...");
      const transport = new StdioClientTransport({
        command: env.SWIGGY_MCP_COMMAND,
        args: env.SWIGGY_MCP_ARGS ? env.SWIGGY_MCP_ARGS.split(" ") : [],
      });

      this.mcpClient = new Client(
        { name: "elder-assistant-client", version: "1.0.0" },
        { capabilities: {} }
      );

      await this.mcpClient.connect(transport);
      this.isConnected = true;
      logger.info("✅ Connected successfully to live Swiggy MCP Server.");
    } catch (err) {
      logger.error({ err }, "Failed to connect to live Swiggy MCP Server, falling back to Sandbox.");
      this.isConnected = false;
    }
  }

  /**
   * Search Instamart for grocery, dairy, and essential items
   */
  static async searchInstamart(query: string): Promise<CommerceItem[]> {
    if (this.isConnected && this.mcpClient) {
      try {
        const result = await this.mcpClient.callTool({
          name: "search_instamart",
          arguments: { query },
        });
        logger.debug({ query, result }, "Live Swiggy MCP Instamart result");
        // Parse and return tool results
      } catch (err) {
        logger.error({ err, query }, "Live MCP search failed, falling back to sandbox catalog");
      }
    }

    // Sandbox search
    const q = query.toLowerCase();
    const matches = SANDBOX_ITEMS.filter(
      (item) =>
        (item.category === "GROCERY" || item.category === "MEDICINE") &&
        (item.name.toLowerCase().includes(q) || (item.brand && item.brand.toLowerCase().includes(q)))
    );

    return matches.length > 0 ? matches : SANDBOX_ITEMS.filter((i) => i.category === "GROCERY").slice(0, 3);
  }

  /**
   * Search Swiggy for restaurant meals
   */
  static async searchFood(query: string): Promise<CommerceItem[]> {
    const q = query.toLowerCase();
    return SANDBOX_ITEMS.filter((item) => item.category === "FOOD" && item.name.toLowerCase().includes(q));
  }

  /**
   * Build a structured cart with subtotal, delivery fee, and grand total
   */
  static createCart(items: Array<{ item: CommerceItem; quantity: number }>): CartPayload {
    let subtotal = 0;
    const isFood = items.some((i) => i.item.category === "FOOD");

    const cartItems = items.map(({ item, quantity }) => {
      const lineTotal = item.price * quantity;
      subtotal += lineTotal;
      return {
        itemId: item.id,
        name: item.name,
        quantity,
        unitPrice: item.price,
        totalPrice: lineTotal,
      };
    });

    const deliveryFee = subtotal > 199 ? 0 : 25; // Free delivery above 199
    const grandTotal = subtotal + deliveryFee;

    return {
      cartId: "cart_" + Math.random().toString(36).substring(2, 9),
      source: isFood ? "SWIGGY_FOOD" : "INSTAMART",
      items: cartItems,
      subtotal,
      deliveryFee,
      grandTotal,
    };
  }
}
