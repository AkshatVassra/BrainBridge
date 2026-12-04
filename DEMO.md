# BrainBridge — 5-minute demo script

Live app: https://brainbridge-self.vercel.app · Use **Chrome or Edge** (voice needs them).

## Demo accounts
All seeded accounts use the password **`BrainBridge@2026`**. Sign out (user card, bottom-left → **Sign out**) to switch person.

| Person | Email | Role |
|---|---|---|
| Priya Shah | priya@acme.test | Admin |
| Dana Ruiz | dana@acme.test | Manager |
| Marcus Hill | marcus@acme.test | Reviewer |
| Theo Brooks | theo@acme.test | Employee (the expert) |
| Samira Okafor | samira@acme.test | Successor |
| Gwen Ito | gwen@globex.test | Admin of a different company |

Anyone can also **Create an organization** on the sign-in page; they become its Admin and can add teammates under Administration.

## Before you present
1. Sign in as **priya@acme.test** → Administration → **Reset demo data** (only resets the two demo companies).
2. Allow the microphone once on the AI Interview page (browser address bar).
3. Check speakers are on. If the room mic or Wi-Fi is unreliable, use **Use sample answer** for each question.

## The story: "People leave. Knowledge shouldn't."

| # | Who | Where | Do | Say |
|---|-----|-------|----|-----|
| 1 | Priya (Admin) | **Dashboard → Risk** | Open *Payments platform* | "Theo owns all of our payments knowledge. No backup. The risk engine shows *why*: concentration, documentation gap, staleness, no successor." |
| 2 | **Theo** (Employee) | **AI Interview** | Topic: *Gateway failover runbook*, choose **Voice conversation**, **Begin** | "BrainBridge interviews the expert by voice." |
| 3 | Theo | Interview | Answer 3–4 questions aloud (or **Use sample answer**), **Submit answer** each time | "It tracks which topics are covered and skips what you already answered. Questions adapt to the answers." |
| 4 | Theo | **Open handover document** | Scroll, then **Download PDF** / **Download Word** | "Five minutes of talking becomes a structured handover: steps, exceptions, contacts, tools, readiness checklist, gaps, and the transcript as evidence." |
| 5 | **Marcus** (Reviewer) | **Review queue** | **Approve for verification** | "AI drafts; humans verify. The owner can't approve their own knowledge." |
| 6 | **Samira** (Successor) | **Assistant** | Ask *"How do I fail over the payment gateway?"* | "Answers come only from verified knowledge, with citations. If there's no evidence, it says so instead of guessing." |
| 7 | **Dana** (Manager) | **Transfers** | Open *Payments platform continuity*, then as Samira click tasks to *Completed*; as Marcus **Verify readiness** | "The successor proves readiness with evidence." |
| 8 | Dana | **Risk** | Show *Payments platform* score dropped | "Continuity verified. Risk is down." |

**Bonus (security):** sign in as **Gwen (Globex)**: she sees none of Acme's data. Tenant isolation is enforced on the server.

## Likely questions
- **Is the AI a real LLM?** The interview engine and retrieval are deterministic and provider-free, so the demo never depends on an API key. They sit behind an interface, so an LLM (e.g. Claude) can replace them without changing the business logic. The spec calls for replaceable AI providers.
- **Where is voice processed?** In the browser (Web Speech API). Voice only produces text, so voice and typed interviews share the same logic.
- **Backend and data?** Python **FastAPI** service (`backend/`) on Vercel, with **PostgreSQL (Neon)** and **pgvector**. Every table is scoped by organization; the assistant uses hybrid retrieval (keywords + vector similarity over an HNSW index) and stores the embedding model/version on every chunk. The Next.js site proxies `/api` to FastAPI.
- **Login security?** Passwords are hashed with scrypt; sessions are signed, HTTP-only cookies; every API call re-checks the user and their organization on the server.
- **Tests?** `npm test` runs end-to-end API tests: tenant isolation, roles, interview → review → assistant, risk after transfer, documents, handover export.
