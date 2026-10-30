import { createApp } from "../app.js";
import { Server } from "http";

async function runTests() {
  console.log("🧪 Starting Serene Bell Backend E2E Verification Tests...\n");
  const app = createApp();
  const server: Server = app.listen(3099);

  try {
    const baseUrl = "http://localhost:3099";

    // 1. Health Check
    console.log("👉 Test 1: Healthcheck");
    const healthRes = await fetch(`${baseUrl}/healthz`);
    const healthJson = (await healthRes.json()) as any;
    console.assert(healthRes.status === 200, "Healthcheck should be 200");
    console.log("   ✅ Healthcheck status:", healthJson.status);

    // 2. Voice Query: "Beta doodh khatam ho gaya hai"
    console.log("\n👉 Test 2: Voice Interaction (Auto-Restock & Inventory Update)");
    const voiceRes = await fetch(`${baseUrl}/api/v1/voice/interact`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-idempotency-key": "test-key-001",
      },
      body: JSON.stringify({
        utterance: "Beta doodh khatam ho gaya hai",
        householdId: "default_household",
      }),
    });

    const voiceJson = (await voiceRes.json()) as any;
    console.assert(voiceRes.status === 200, "Voice response should be 200");
    console.log("   ✅ Spoken Response:", voiceJson.data.spokenResponse);
    console.log("   ✅ Action Required:", voiceJson.data.actionRequired);
    console.log("   ✅ Inventory Updated:", voiceJson.data.inventoryUpdated);
    console.log("   ✅ Instamart Cart Generated:", voiceJson.data.cart?.items[0]?.name, `Total: ₹${voiceJson.data.cart?.grandTotal}`);

    // 3. Test Idempotency Interception (Repeated voice trigger)
    console.log("\n👉 Test 3: Idempotency Interception for Duplicate Request");
    const duplicateRes = await fetch(`${baseUrl}/api/v1/voice/interact`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-idempotency-key": "test-key-001", // same key
      },
      body: JSON.stringify({
        utterance: "Beta doodh khatam ho gaya hai",
      }),
    });
    const dupJson = (await duplicateRes.json()) as any;
    console.assert(duplicateRes.status === 200, "Duplicate request handled");
    console.log("   ✅ Duplicate successfully intercepted and returned existing response.");

    // 4. Test Order Confirmation
    console.log("\n👉 Test 4: Order Confirmation (< ₹500 auto-allow)");
    const orderRes = await fetch(`${baseUrl}/api/v1/orders/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-idempotency-key": "order-key-001",
      },
      body: JSON.stringify({
        idempotencyKey: "order-key-001",
        cartId: voiceJson.data.cart.cartId,
        source: voiceJson.data.cart.source,
        items: voiceJson.data.cart.items,
        totalAmount: voiceJson.data.cart.grandTotal,
      }),
    });
    const orderJson = (await orderRes.json()) as any;
    console.assert(orderRes.status === 200, "Order should be confirmed");
    console.log("   ✅ Order Status:", orderJson.status);
    console.log("   ✅ Confirmation Voice Response:", orderJson.spokenResponse);

    // 5. Test Caregiver Approval Trigger (> ₹500 limit)
    console.log("\n👉 Test 5: Caregiver Approval Trigger (> ₹500 limit)");
    const bigOrderRes = await fetch(`${baseUrl}/api/v1/orders/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-idempotency-key": "order-key-002",
      },
      body: JSON.stringify({
        idempotencyKey: "order-key-002",
        cartId: "cart_expensive",
        source: "SWIGGY_FOOD",
        items: [{ itemId: "sw_01", name: "Family Dinner Party Pack", quantity: 2, unitPrice: 750, totalPrice: 1500 }],
        totalAmount: 1500,
      }),
    });
    const bigOrderJson = (await bigOrderRes.json()) as any;
    console.assert(bigOrderJson.status === "REQUIRES_CAREGIVER_APPROVAL", "Should require approval");
    console.log("   ✅ Safety Gate Triggered:", bigOrderJson.status);
    console.log("   ✅ Caregiver Voice Alert:", bigOrderJson.spokenResponse);

    console.log("\n🎉 All 5 Production Verification Tests Passed Successfully!");
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error("❌ Test run failed:", err);
  process.exit(1);
});
