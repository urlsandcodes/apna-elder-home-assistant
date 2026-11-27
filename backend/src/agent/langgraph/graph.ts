import { StateGraph, MemorySaver, START, END } from "@langchain/langgraph";
import { ApnaAgentState, ApnaAgentStateType } from "./state.js";
import { routerNode, routeNext } from "./nodes/routerNode.js";
import { groceryNode } from "./nodes/groceryNode.js";
import { cartInquiryNode } from "./nodes/cartInquiryNode.js";
import { orderActionNode } from "./nodes/orderActionNode.js";
import { emergencySosNode, prescriptionGuardrailNode } from "./nodes/safetyNodes.js";
import { outOfScopeNode } from "./nodes/outOfScopeNode.js";

/**
 * Builds the compiled, stateful LangGraph agent for Apna.
 * Checkpointed using MemorySaver (in-memory for zero-key/mock mode)
 * with multi-tenant isolation via thread_id = householdId.
 */
export function createApnaGraph() {
  const workflow = new StateGraph(ApnaAgentState)
    // 1. Register Nodes
    .addNode("router_node", routerNode)
    .addNode("grocery_node", groceryNode)
    .addNode("cart_inquiry_node", cartInquiryNode)
    .addNode("order_action_node", orderActionNode)
    .addNode("emergency_sos_node", emergencySosNode)
    .addNode("prescription_guardrail_node", prescriptionGuardrailNode)
    .addNode("out_of_scope_node", outOfScopeNode)

    // 2. Entry point
    .addEdge(START, "router_node")

    // 3. Conditional Routing from Router
    .addConditionalEdges("router_node", routeNext, [
      "grocery_node",
      "cart_inquiry_node",
      "order_action_node",
      "emergency_sos_node",
      "prescription_guardrail_node",
      "out_of_scope_node",
    ])

    // 4. All leaf nodes terminate to END
    .addEdge("grocery_node", END)
    .addEdge("cart_inquiry_node", END)
    .addEdge("order_action_node", END)
    .addEdge("emergency_sos_node", END)
    .addEdge("prescription_guardrail_node", END)
    .addEdge("out_of_scope_node", END);

  const checkpointer = new MemorySaver();
  return workflow.compile({ checkpointer });
}

// Singleton compiled graph instance
export const apnaGraph = createApnaGraph();
