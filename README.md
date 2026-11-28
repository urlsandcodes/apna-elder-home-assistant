# Apna (अपना) - Voice-First Everyday Access for Elders

> **One spoken command replaces 15 complex taps, tiny English fonts, and OTP anxiety for elderly parents living independently in India.**

[![Docker Ready](https://img.shields.io/badge/Docker-Ready%20%28Zero%20Keys%20Required%29-2496ED?logo=docker&logoColor=white)](#-1-command-quickstart-docker)
[![Theme](https://img.shields.io/badge/Theme-Everyday%20Access%20For%20All-orange)](#)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript&logoColor=white)](#)

---

## ⚡ 1-Command Quickstart (Docker)

> **Zero Secret Keys Required:** The application starts immediately without OpenAI, Google, or Supabase credentials. If keys are omitted, the built-in intelligent heuristic engine and sandbox catalog run automatically.

```bash
# Clone the repository
git clone https://github.com/urlsandcodes/apna-elder-home-assistant.git
cd apna-elder-home-assistant

# Start with Docker Compose (Single command)
docker compose up --build
```

Open your browser at **[http://localhost:3000](http://localhost:3000)** to experience the full interactive prototype:
- **Elder Interface:** Tactile Hindi/Hinglish speech input, high-contrast visual confirmation card, and spoken response (TTS).
- **Caregiver Safety Net:** Live home inventory sync, 24-hour duplicate item warnings, ₹500 dynamic spend guardrails, and WhatsApp alert simulations.

---

## 🎯 The One Core Flow

```
1. Elder speaks (Hindi/Hinglish): "Beta doodh aur bread khatam ho gaya hai"
2. Apna Assistant:
   - Voice feedback: "Amul Taaza doodh aur Britannia bread cart me daal diya hai. Total ₹75. Mangwa du?"
   - High-contrast visual card displays price, items, and delivery estimate (~15 mins).
3. Elder confirms: "Haan kar do"
4. Apna Engine:
   - Checks ₹500 guardrail (Auto-approved).
   - Prompts elder with exact cash reminder: "Ma, ₹75 khula cash taiyaar rakhein."
   - Deducts / adds to Home Inventory and dispatches real-time summary to Caregiver.
```

---

## 🏗️ System Architecture

```
                    ┌──────────────────────────────────────────┐
                    │               Elder Screen               │
                    │   - Big Tactile Tap-to-Talk Mic          │
                    │   - Web Speech API / Android STT         │
                    │   - High-Contrast Spoken Card            │
                    └────────────────────┬─────────────────────┘
                                         │ Voice Input & Cart Confirmations
                                         ▼
                    ┌──────────────────────────────────────────┐
                    │          Apna Production Backend         │
                    │   - Express + Helmet Security            │
                    │   - Idempotency & Rate Limiting          │
                    │   - Gemini 1.5 Flash + Fallback Engine   │
                    │   - Dynamic Spend Guardrail (₹500 limit) │
                    └────────────────────┬─────────────────────┘
                                         │
                    ┌────────────────────┴─────────────────────┐
                    ▼                                          ▼
       ┌─────────────────────────┐                ┌─────────────────────────┐
       │   Supabase PostgreSQL   │                │   Swiggy Instamart MCP  │
       │  (or In-Memory Store)   │                │  (or Zero-Key Sandbox)  │
       │  - Household Inventory  │                │  - Instamart Catalog    │
       │  - Orders & Spend Limits│                │  - Restaurant Meals     │
       │  - Caregiver Policy     │                │  - Cart & Checkout      │
       └─────────────────────────┘                └─────────────────────────┘
```

---

## 🛠️ Local Development (Without Docker)

```bash
cd backend

# Install dependencies
npm install

# Generate Prisma client
npm run prisma:generate

# Build TypeScript
npm run build

# Start server
npm start
# Server starts at http://localhost:3000
```

### Environment Configuration (Optional)
If you wish to plug in your live API keys, edit `.env`:
```env
PORT=3000
NODE_ENV=production
GEMINI_API_KEY=your-gemini-key          # Optional: Falls back to heuristic engine if unset
DATABASE_URL=postgresql://...           # Optional: Falls back to in-memory store if unset
SWIGGY_MCP_MODE=mock                    # Set to "live" when production OAuth credentials are active
DEFAULT_APPROVAL_LIMIT=500
```

---

## 📡 API Endpoints

### 1. Health & Readiness
- `GET /healthz`: Basic liveness check.
- `GET /readyz`: Reports connectivity status for Supabase and MCP servers.

### 2. Voice Interaction
- `POST /api/v1/voice/interact`
  ```bash
  curl -X POST http://localhost:3000/api/v1/voice/interact \
    -H "Content-Type: application/json" \
    -d '{"utterance": "Beta doodh khatam ho gaya"}'
  ```

### 3. Inventory Management
- `GET /api/v1/inventory?householdId=default_household`: List current pantry and medicine status.
- `PATCH /api/v1/inventory/status`: Update item level (`IN_STOCK`, `RUNNING_LOW`, `OUT_OF_STOCK`).

### 4. Order Confirmation
- `GET /api/v1/orders?householdId=default_household`: View order history and guardrail status.
- `POST /api/v1/orders/confirm`: Place order, enforce spend limits, and trigger caregiver alerts.

---

## 🛡️ Production & Resilience Safeguards
1. **Zero Secret Keys Block:** Seamless fallback ensures the app runs out-of-the-box for evaluation.
2. **Noise Resilience:** 1.8-second trailing Voice Activity Detection prevents cutting off hesitating seniors.
3. **Double Confirmation:** Audible spoken confirmation + high-contrast visual card prevents unintended purchases.
4. **Duplicate Protection:** Soft warning if an item was ordered in the last 24 hours.
5. **Medicine Safeguard:** Schedule H prescription drugs automatically escalate to caregiver WhatsApp; only verified OTC medicines (Dolo, Digene) are added to Instamart carts.
