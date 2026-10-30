# Serene Bell: AI-Powered Personal Assistant for the Elderly

An India-focused, voice-first personal assistant designed to help elderly parents manage everyday life—smart home inventory, food ordering, and Instamart groceries—with dignity, independence, and an intelligent caregiver safety net.

---

## 🏗️ System Architecture

```
                    ┌──────────────────────────────────────────┐
                    │               Elder Device               │
                    │   - Big Tactile Tap-to-Talk Mic          │
                    │   - Android SpeechRecognizer (Free STT)  │
                    │   - Android TextToSpeech (Free TTS)      │
                    │   - Large High-Contrast Visual Card      │
                    └────────────────────┬─────────────────────┘
                                         │ Voice Input & Cart Confirmations
                                         ▼
                    ┌──────────────────────────────────────────┐
                    │          Node.js Production Backend      │
                    │   - Rate Limiting & Helmet Security      │
                    │   - Idempotency Interceptor              │
                    │   - Gemini 1.5 Flash Tool Agent          │
                    │   - Smart Home Inventory Engine          │
                    └────────────────────┬─────────────────────┘
                                         │
                   ┌─────────────────────┴─────────────────────┐
                   ▼                                           ▼
      ┌─────────────────────────┐                 ┌─────────────────────────┐
      │   Supabase PostgreSQL   │                 │  Swiggy / Instamart MCP │
      │  - Household Inventory  │                 │  - Instamart Catalog    │
      │  - Orders & Spend Limits│                 │  - Restaurant Meals     │
      │  - Caregiver Policy     │                 │  - Live Cart & Checkout │
      └─────────────────────────┘                 └─────────────────────────┘
```

---

## 🚀 Quickstart

### 1. Backend Setup

```bash
cd backend

# Copy environment variables
cp .env.example .env

# Generate Prisma Client (configured for Supabase)
npm run prisma:generate

# Start in development mode
npm run dev
```

### 2. Testing Endpoints

#### Health Check
```bash
curl http://localhost:3000/healthz
```

#### Voice Interaction (Hinglish Smart Inventory & Order Trigger)
```bash
curl -X POST http://localhost:3000/api/v1/voice/interact \
  -H "Content-Type: application/json" \
  -H "x-idempotency-key: unique-req-001" \
  -d '{"utterance": "Beta doodh khatam ho gaya hai"}'
```

Response:
```json
{
  "success": true,
  "data": {
    "spokenResponse": "Mummy, maine Doodh out-of-stock mark kar diya hai. Kya Instamart se ₹30 ka Amul Taaza Toned Milk (1L) order kar doon?",
    "actionRequired": "CONFIRM_CART",
    "cart": {
      "cartId": "cart_xyz",
      "source": "INSTAMART",
      "items": [{ "name": "Amul Taaza Toned Milk (1L)", "quantity": 1, "unitPrice": 30, "totalPrice": 30 }],
      "grandTotal": 55
    },
    "inventoryUpdated": {
      "itemName": "Doodh",
      "status": "OUT_OF_STOCK"
    }
  }
}
```

#### Confirming the Order
```bash
curl -X POST http://localhost:3000/api/v1/orders/confirm \
  -H "Content-Type: application/json" \
  -H "x-idempotency-key: unique-ord-001" \
  -d '{
    "idempotencyKey": "unique-ord-001",
    "cartId": "cart_xyz",
    "source": "INSTAMART",
    "items": [{ "itemId": "im_milk_01", "name": "Amul Taaza", "quantity": 1, "unitPrice": 30, "totalPrice": 30 }],
    "totalAmount": 55
  }'
```
