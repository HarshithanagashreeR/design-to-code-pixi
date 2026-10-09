# WasteWise AI — Save Food. Reduce Waste. Multiply Impact.

An AI-assisted food-waste app for Indian households, cafés and NGOs. The loop is **Detect → Predict → Decide → Act → Measure**.

## Setup

```sh
bun install
bun run dev        # http://localhost:8080
bunx vitest run    # tests for the risk-scoring module
```

The backend is Lovable Cloud (Postgres, Auth, Storage). Migrations are in `drizzle/migrations/`.

## Environment variables and secrets (names only)

| Name | Where | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` | browser | public backend connection |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | server | backend connection inside server functions |
| `GOOGLE_API_KEY` | server secret | your own Gemini key, used by all AI features |
| `YOUTUBE_API_KEY` | server secret | optional; real recipe videos (falls back to a YouTube search link) |
| `VITE_ENABLE_DEMO` | build flag | set to `true` to turn on Judge Mode (off by default) |
| `LOVABLE_API_KEY` | server secret | Lovable AI Gateway, used when `GOOGLE_API_KEY` is missing |

The browser code never contains secrets. AI calls go through authenticated server functions in `src/lib/ai.functions.ts`.

## Judge Mode

Judge Mode is off by default. Set `VITE_ENABLE_DEMO=true` to show it. New accounts start with an empty workspace.

1. Sign up or sign in, then open **Dashboard** and press **Start Guided Demo**.
2. This loads a demo workspace for your account only. It includes 15 inventory items (4 are urgent, 1 has no expiry date), 30 days of history, your own demo listing with simulated recipients, and shared demo listings in every status. Every demo row is stored with `is_demo = true` and shows a "Demo" label.
3. A **DEMO DATA** bar stays at the top of the screen. It has a **Donor / Recipient** switcher so one judge can play both sides, and a **Reset** button. A step card in the corner walks through the main flow.
4. **Reset** (here or in Settings) deletes only *your* `is_demo` rows, then reseeds them. Your real records are never touched. The role switcher changes the view only and grants no permissions.

## 3-minute demo script

| Time | Step |
| --- | --- |
| 0:00 | Dashboard → **Start Guided Demo**. Point out the DEMO DATA bar. |
| 0:20 | **Inventory** → **Scan photo / receipt**. Upload a fridge photo and edit the suggested rows; each has a confidence score and an "unverified" typical shelf life. Save only the ticked rows. |
| 0:50 | **Priority Queue**. Show the risk scores with plain-English reasons, the "How we score" panel and the disclaimer that this is not a spoilage test. Press **Optimize My Inventory** to get a 3-day plan. |
| 1:20 | **Recipes**. Generate a recipe from at-risk items; it is tagged "Live AI" or "Offline fallback". Press **I cooked this**, review the deductions and confirm. |
| 1:50 | **Rescue**. As **Donor**, list surplus food (the safety checklist must pass). Switch to **Recipient**, claim a demo listing, then confirm pickup and complete it in "My claims". |
| 2:30 | **Impact**. kg saved, ₹ saved and CO₂e (an illustrative estimate) all update. Hover "How is this calculated?" and download the CSV or the share image. |
| 2:50 | Press **Reset** to show that only demo rows are recreated. |

## Status

| Area | Implemented | Tested | Depends on credentials |
| --- | --- | --- | --- |
| Auth (email/password, Google), role picker, route protection | ✅ | ✅ browser | – |
| Inventory CRUD, filters, outcomes in one database transaction | ✅ | ✅ browser + RLS | – |
| Rule-based risk engine + Priority Queue + 3-day plan | ✅ | ✅ 10 unit tests | AI wording optional |
| Photo/receipt scan with editable confirmation table | ✅ | ⚠️ upload path only | Gemini/AI gateway; falls back to manual entry |
| Recipes (26 curated Indian recipes as fallback, allergen filtering, I cooked this) | ✅ | ✅ fallback | Live AI needs a key |
| Food rescue: locked claims, status flow, photo upload | ✅ | ✅ race test (2 claims for the last 1 kg) | – |
| Impact analytics, CSV, share image | ✅ | ✅ page load | – |
| Assistant chat (curated FAQ fallback) | ✅ | ✅ fallback | Live AI needs a key |
| Judge Mode (guided demo, role switcher, safe reset) | ✅ | ✅ reset RPC | – |

Notes: a server function (not a separate Edge Function) does the vision scan, because this stack runs server logic inside the app. Notifications are saved as preferences only; no email or SMS is sent.
