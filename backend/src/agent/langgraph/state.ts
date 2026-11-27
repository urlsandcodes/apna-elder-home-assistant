import { Annotation, messagesStateReducer } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";
import { CartPayload } from "../../mcp/mcpClient.js";

export type AgentConfirmationStatus = "NONE" | "PENDING_CONFIRMATION" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
export type AgentIntent = 
  | "EMERGENCY_SOS" 
  | "PRESCRIPTION_ALERT" 
  | "COMMERCE_RESTOCK" 
  | "CART_INQUIRY" 
  | "AFFIRMATION" 
  | "CANCELLATION" 
  | "OUT_OF_SCOPE";

/**
 * Pure JSON-serializable LangGraph state definition for Apna.
 * Note: Business methods (like duplicate check) are encapsulated in CartValidator service,
 * keeping the state checkpointable across turns in Postgres/Memory.
 */
export const ApnaAgentState = Annotation.Root({
  // Canonical multi-turn messages channel
  messages: Annotation<BaseMessage[]>({
    reducer: messagesStateReducer,
    default: () => [],
  }),

  // Household & User Context
  householdId: Annotation<string>(),
  elderName: Annotation<string>(),
  approvalLimit: Annotation<number>(),

  // Current turn input
  latestUtterance: Annotation<string>(),
  classifiedIntent: Annotation<AgentIntent>(),

  // In-flight Cart & Order State
  activeCart: Annotation<CartPayload | null>(),
  status: Annotation<AgentConfirmationStatus>(),
  
  // Guardrail Flags (Data only, evaluated by domain services)
  isEmergencySos: Annotation<boolean>(),
  isPrescriptionDrug: Annotation<boolean>(),
  isDuplicateOrder: Annotation<boolean>(),
  requiresCaregiverApproval: Annotation<boolean>(),

  // Inventory tracking effect
  inventoryUpdated: Annotation<{ itemName: string; status: string; preferredBrand?: string } | null>(),
  
  // Helper cash advice
  cashReminder: Annotation<string | null>(),
});

export type ApnaAgentStateType = typeof ApnaAgentState.State;
