# Thread & Co. — Centralized Enquiry, Workflow & Conversation AI Platform

> **Forward Deployed Engineer — Build Assignment (Thread & Co., Bengaluru)**
> Built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS v4**, and persistent JSON CRM storage (`data/crm-store.json`).

---

## 1. System Architecture Overview

```mermaid
flowchart TB
    Visitor["Cold Visitor / Corporate Buyer / Individual Client"] --> Funnel["Smart Adaptive Funnel (/)"]
    Funnel -->|"Real-time calculation (Ranges only)"| Estimator["Indicative Estimator (pricing.ts)"]
    Funnel -->|"POST /api/enquiries"| Dedup["10-Min Deduplication Guard"]
    Dedup -->|"WF-01 Router (workflow.ts)"| Split{"3-Way Split"}

    Split -->|"Bulk >= 25 pcs"| Bulk["Branch B: Priority — Bulk / Rush"]
    Split -->|"Individual MTM"| MTM["Branch C: Qualifying / Priority if Rush"]
    Split -->|"< 25 Printed / Alterations / Fabric-only"| Disq["Branch A: Not a Fit / Closed"]

    Bulk -->|"Immediate (bypasses quiet hours)"| MeeraAlert["Meera Priority Alert (<1hr SLA)"]
    Bulk --> QuietGuard{"Quiet Hours Guard (9 PM – 8 AM IST)"}
    MTM -->|"If Rush: Immediate Meera Alert"| MeeraAlert
    MTM --> QuietGuard
    Disq --> QuietGuard

    QuietGuard -->|"08:00–21:00 IST"| SendNow["WhatsApp & Email Sent + Added to Chat"]
    QuietGuard -->|"21:00–08:00 IST"| Queue8AM["Queued for 08:00 AM IST"]

    WhatsAppIn["Customer WhatsApp Reply / Cold Inbound"] -->|"POST /api/chat"| BotCheck{"botActive === true?"}
    BotCheck -->|"No (Meera took over)"| Silent["Bot Stays Silent"]
    BotCheck -->|"Yes"| AIEngine["Conversation AI (bot.ts)"]
    AIEngine -->|"25+ pcs clarified"| Requalify["Auto-Requalify -> Priority — Bulk / Rush"]
    AIEngine -->|"Rush / Firm Quote / Human"| Handover["Lock botActive=false + Alert Meera"]
```

---

## 2. How Meera's 5 Non-Negotiable Rules Are Enforced in Code

| # | Rule from Brief | Where & How Enforced |
|---|---|---|
| **1** | **Never quote a final price automatically** (ranges only; firm quotes come from Meera or Rohit) | [`pricing.ts`](src/lib/pricing.ts) computes tier ranges only with explicit disclaimers. [`bot.ts`](src/lib/bot.ts) refuses firm quotes and hands over to Meera/Rohit. |
| **2** | **Politely turn away `<25` printed items & unsupported work** (never ignore them) | [`workflow.ts`](src/lib/workflow.ts) routes `<25` printed items, single-piece prints, fabric-only sales, and outside alterations to `Branch A (Disqualified)` and sends an immediate polite explanation. |
| **3** | **Corporate/bulk enquiries reach a human faster than individual ones** | `Branch B` moves leads directly to `Priority — Bulk / Rush` (`<1 hr SLA` badge in `/crm`) and fires an immediate `internal_alert` to Meera. |
| **4** | **Zero customer messages between 9:00 PM and 8:00 AM IST** | [`quietHours.ts`](src/lib/quietHours.ts) evaluates `Asia/Kolkata` before every customer WhatsApp, Email, and Conversation AI reply. Off-hours messages are marked `queued_quiet_hours` for `08:00 AM IST`, while Meera's internal alerts still fire immediately. |
| **5** | **Rush jobs always go to a human** (never promise a rush timeline) | Selecting `Rush (7–10 days)` or mentioning rush/urgent in WhatsApp triggers `priority:rush`, alerts Meera for a 9-tailor capacity check, and never promises a date. |

---

## 3. Project Structure & Key Modules

* **`src/app/page.tsx`** — Adaptive Smart Funnel (`/`) that dynamically tailors fields between Bulk Corporate (`25+` pcs), Individual Made-to-Measure (`Home Visit Rs 300`, auto-waived above `Rs 10,000`), and Unsupported enquiries, paired with a live Indicative Estimator and full pricing tables.
* **`src/app/thank-you/page.tsx`** — Dynamic confirmation (`/thank-you?id=...`) showing the exact workflow branch, tags, quiet-hours status, and generated dispatches.
* **`src/app/crm/page.tsx`** — Centralized Operations Hub (`/crm`) uniting 5 views in one place:
  1. **3-Column Inbox & AI Inspector** (Priority Queue, Live WhatsApp AI Simulator, `+ Simulate Cold WhatsApp Lead`, Meera Human Takeover & Firm Quote actions, `WF-01` Trace, Outbox)
  2. **Pipeline Kanban Board** (6 stages with one-click stage transitions)
  3. **Contacts & Custom Fields Directory**
  4. **Bot Knowledge Base & Rules**
  5. **Build Document & Part 5 Analysis**
* **`src/lib/pricing.ts`** — Exact Thread & Co. bulk tier pricing, screen print (`+Rs 40/pc`), embroidery (`+Rs 90/pc`), 1 free mock-up (`Rs 500/extra revision`), MTM starting prices, and home-visit waiver logic.
* **`src/lib/workflow.ts`** — `WF-01: Thread & Co. — New Enquiry Router` with verified merge-field rendering (`{{contact.first_name}}`, `{{estimate.per_piece}}`, etc.).
* **`src/lib/bot.ts`** — Multi-turn Conversation AI grounded strictly in the Thread & Co. brief (handles plural items, bare numeric replies like `"30"`, `<25` → `25+` auto-requalification, and permanent pause on human takeover).
* **`src/lib/quietHours.ts`** — `Asia/Kolkata` 8:00 AM – 9:00 PM enforcement + simulator controls (`Live IST`, `11 PM Quiet`, `8 AM Release`).
* **`verify-e2e.mjs`** — Automated end-to-end verification suite testing all 5 rules, deduplication, auto-requalification, and bot handover lock.

---

## 4. Part 5 Edge-Case Safeguards Built

1. **WhatsApp Auto-Requalification (`<25` → `25+`):** If a lead enters `<25` on the form (placed in `Not a Fit / Closed`) and later replies on WhatsApp `"Actually we need 60 hoodies"`, the bot updates their quantity, removes `status:disqualified-under-25`, moves them to `Priority — Bulk / Rush`, and alerts Meera.
2. **10-Minute Deduplication Guard:** Rapid repeat submissions with the same phone/email merge into the existing contact instead of creating duplicate opportunities.
3. **Permanent Bot Lock on Human Takeover:** Once Meera sends a manual reply or Firm Quote, `botActive` locks to `false` so the bot never double-messages.
4. **Quiet Hours on Both Workflows & Bot Replies:** Both `WF-01` and `POST /api/chat` check `evaluateQuietHours()` so neither automated workflows nor the AI bot message customers between 9 PM and 8 AM IST.

---

## 5. Running & Testing Locally

```bash
npm install
npm run build
node verify-e2e.mjs   # Runs full E2E verification across all rules
npm run start         # Starts production server
```
