import { AIMessage } from "@langchain/core/messages";
import { ApnaAgentStateType } from "../state.js";

/**
 * Emergency SOS Node:
 * Immediately escalates distress utterances to caregiver.
 */
export async function emergencySosNode(state: ApnaAgentStateType): Promise<Partial<ApnaAgentStateType>> {
  const { elderName } = state;
  const title = elderName.toLowerCase().includes("papa") ? "Papa" : "Ma";

  const spoken = `${title}, ghabraiye mat! Maine turant beta ke phone par emergency alert bhej diya hai. Wo aapse turant sampark kar rahe hain.`;

  return {
    isEmergencySos: true,
    status: "NONE",
    messages: [new AIMessage(spoken)],
  };
}

/**
 * Prescription Guardrail Node:
 * Enforces Indian pharmacy compliance for Schedule H drugs.
 */
export async function prescriptionGuardrailNode(state: ApnaAgentStateType): Promise<Partial<ApnaAgentStateType>> {
  const { elderName } = state;
  const title = elderName.toLowerCase().includes("papa") ? "Papa" : "Ma";

  const spoken = `${title}, yeh dawai bina doctor ke parche ke Instamart par nahi milti. Maine beta ke WhatsApp par message bhej diya hai, wo 1mg ya Apollo Pharmacy se doctor ka parcha upload karke mangwa denge.`;

  return {
    isPrescriptionDrug: true,
    status: "NONE",
    messages: [new AIMessage(spoken)],
  };
}
