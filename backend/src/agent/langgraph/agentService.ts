import { HumanMessage } from "@langchain/core/messages";
import { apnaGraph } from "./graph.js";
import { ApnaAgentStateType } from "./state.js";
import { AgentResult } from "../geminiAgent.js";
import { env } from "../../config/env.js";
import { logger } from "../../logger/index.js";

/**
 * Service facade to invoke the LangGraph agent for a household.
 * Passes thread_id: householdId for stateful multi-turn persistence.
 */
export class LangGraphAgentService {
  static async processUtterance(params: {
    utterance: string;
    householdId: string;
    approvalLimit?: number;
  }): Promise<AgentResult> {
    const { utterance, householdId, approvalLimit = env.DEFAULT_APPROVAL_LIMIT } = params;

    logger.info({ householdId, utterance }, "Invoking LangGraph Agent workflow");

    const config = {
      configurable: {
        thread_id: householdId,
      },
    };

    // Invoke stateful graph with human utterance
    const finalState = (await apnaGraph.invoke(
      {
        householdId,
        latestUtterance: utterance,
        approvalLimit,
        elderName: env.DEFAULT_ELDER_NAME,
        messages: [new HumanMessage(utterance)],
      },
      config
    )) as ApnaAgentStateType;

    // Extract latest assistant message content
    const lastMsg = finalState.messages[finalState.messages.length - 1];
    const spokenResponse = typeof lastMsg?.content === "string" ? lastMsg.content : "Ji Mummy, maine note kar liya hai.";

    // Derive action required for frontend modal
    let actionRequired: AgentResult["actionRequired"] = "NONE";
    if (finalState.requiresCaregiverApproval) {
      actionRequired = "REQUIRES_CAREGIVER_APPROVAL";
    } else if (finalState.status === "PENDING_CONFIRMATION" && finalState.activeCart) {
      actionRequired = "CONFIRM_CART";
    }

    return {
      spokenResponse,
      actionRequired,
      cart: finalState.activeCart,
      inventoryUpdated: finalState.inventoryUpdated,
    };
  }
}

