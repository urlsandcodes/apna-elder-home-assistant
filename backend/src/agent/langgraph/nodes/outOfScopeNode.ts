import { AIMessage } from "@langchain/core/messages";
import { ApnaAgentStateType } from "../state.js";

/**
 * Out of Scope Node:
 * Politely enforces capability boundaries in warm Hindi.
 */
export async function outOfScopeNode(state: ApnaAgentStateType): Promise<Partial<ApnaAgentStateType>> {
  const { elderName, latestUtterance } = state;
  const title = elderName.toLowerCase().includes("papa") ? "Papa" : "Ma";
  const lower = latestUtterance.toLowerCase();

  // If user said "Haan" but no cart was in flight
  if (lower.includes("haan") || lower.includes("kar do") || lower.includes("okay")) {
    const spoken = `Ji ${title}, abhi koi order pending nahi hai. Aapko doodh, bread, dawai ya khana mangwana hai toh batayein, main turant cart bana dunga.`;
    return {
      messages: [new AIMessage(spoken)],
    };
  }

  const spoken = `Ji ${title}, main abhi sirf aapke ghar ka ration, doodh, OTC dawai aur Swiggy ka khana mangwane mein madad kar sakta hoon. Aapko inme se kya chahiye?`;

  return {
    messages: [new AIMessage(spoken)],
  };
}
