"""Demo data (port of src/lib/seed.ts) and the demo reset (port of resetStore)."""
from __future__ import annotations

from datetime import timedelta

import psycopg

from . import embeddings
from .common import now
from .db import jsonb, one
from .security import hash_password

DEMO_PASSWORD = "BrainBridge@2026"
ACME = "org-acme"
GLOBEX = "org-globex"
DEMO_ORG_IDS = [ACME, GLOBEX]

_hash: str | None = None


def _demo_hash() -> str:
    global _hash
    if _hash is None:
        _hash = hash_password(DEMO_PASSWORD)
    return _hash


ORGS = [(ACME, "Acme Payments", "Growth"), (GLOBEX, "Globex Logistics", "Starter")]

USERS = [
    ("u-priya", ACME, "Priya Shah", "priya@acme.test", "Admin", "Operations"),
    ("u-dana", ACME, "Dana Ruiz", "dana@acme.test", "Manager", "Payments"),
    ("u-marcus", ACME, "Marcus Hill", "marcus@acme.test", "Reviewer", "Payments"),
    ("u-theo", ACME, "Theo Brooks", "theo@acme.test", "Employee", "Payments"),
    ("u-samira", ACME, "Samira Okafor", "samira@acme.test", "Successor", "Payments"),
    ("u-helen", ACME, "Helen Park", "helen@acme.test", "HR", "People"),
    ("u-maya", ACME, "Maya Chen", "maya@acme.test", "Employee", "Finance"),
    ("u-nina", ACME, "Nina Patel", "nina@acme.test", "Employee", "Platform"),
    ("u-jordan", ACME, "Jordan Lee", "jordan@acme.test", "Employee", "Customer success"),
    ("u-luis", ACME, "Luis Garcia", "luis@acme.test", "Successor", "Customer success"),
    ("u-ari", ACME, "Ari Williams", "ari@acme.test", "Employee", "Engineering"),
    ("u-gwen", GLOBEX, "Gwen Ito", "gwen@globex.test", "Admin", "Operations"),
    ("u-omar", GLOBEX, "Omar Haddad", "omar@globex.test", "Employee", "Logistics"),
]

# (fields, updatedDaysAgo)
KNOWLEDGE: list[tuple[dict, float]] = [
    (dict(
        id="k-1", orgId=ACME, title="Payment reconciliation workflow", type="Workflow", area="Finance operations",
        ownerId="u-maya", status="Verified", coverage=92, source="Payments handbook v3",
        description="Month-end flow for matching processor settlements to the ledger, including exception handling for delayed payouts and multi-currency batches.",
        steps=["Export processor settlement files on the 1st business day", "Run the ledger match job and review the unmatched report", "Route delayed payouts older than 3 days to the Payments Operations queue", "Convert multi-currency batches at the settlement-date rate before matching"],
        exceptions=["Delayed payouts: hold and re-run the match after 48 hours", "Multi-currency batches: use the settlement-date FX rate, not the booking rate"],
        contacts=["Payments Operations queue", "Finance controller"],
    ), 2),
    (dict(
        id="k-2", orgId=ACME, title="Gateway timeout recovery", type="Troubleshooting", area="Payments platform",
        ownerId="u-theo", status="Review", coverage=71, source="Interview with Theo Brooks",
        description="Symptoms, triage steps and escalation paths for intermittent gateway timeouts across regional payment processors.",
        steps=["Check the regional processor status dashboard", "Compare p95 latency per region", "Fail traffic over to the secondary processor if p95 exceeds 4s for 5 minutes"],
        exceptions=["EU region: failover needs compliance sign-off"],
        contacts=["On-call payments engineer"],
        gaps=["Rollback criteria after failover are not described"],
    ), 0.2),
    (dict(
        id="k-3", orgId=ACME, title="Queue selection decision record", type="Decision", area="Platform architecture",
        ownerId="u-nina", status="Verified", coverage=88, source="Architecture decision log",
        description="Why the platform chose a managed queue for event fanout, with constraints, trade-offs and the conditions that would trigger a re-evaluation.",
        steps=["Managed queue chosen for at-least-once delivery and zero ops overhead", "Re-evaluate if sustained throughput exceeds 20k msgs/s"],
    ), 8),
    (dict(
        id="k-4", orgId=ACME, title="Enterprise renewal exceptions", type="Exception", area="Customer success",
        ownerId="u-jordan", status="Outdated", coverage=49, source="CS playbook",
        description="Special handling for contract renewals with non-standard ramp schedules, credits and procurement requirements.",
        exceptions=["Ramp schedules: renew at the final-year price", "Procurement portals: submit 30 days before renewal"],
    ), 120),
    (dict(
        id="k-5", orgId=ACME, title="Incident review facilitation", type="SOP", area="Engineering enablement",
        ownerId="u-ari", status="Draft", coverage=64, source="Interview with Ari Williams",
        description="Facilitation guide for blameless incident reviews, from timeline reconstruction through action ownership and follow-up.",
        gaps=["No guidance for multi-team incidents", "Follow-up tracking owner is not named"],
    ), 1),
    (dict(
        id="k-6", orgId=ACME, title="Settlement file retry procedure", type="Workflow", area="Payments platform",
        ownerId="u-theo", status="Verified", coverage=81, source="Interview with Theo Brooks",
        description="How to safely re-request settlement files from a processor when the nightly transfer fails, without double-booking.",
        steps=["Confirm the nightly SFTP job failed in the scheduler", "Request a re-send through the processor portal using the original batch id", "Run the dedupe check before importing"],
        exceptions=["If the batch id is unknown, ask the processor account manager"],
        contacts=["Processor account manager"],
    ), 40),
    (dict(
        id="k-7", orgId=ACME, title="Chargeback dispute escalation", type="Exception", area="Payments platform",
        ownerId="u-theo", status="Verified", coverage=58, source="Interview with Theo Brooks",
        description="When and how to escalate chargeback disputes above the standard threshold, including evidence packs required by card networks.",
        steps=["Disputes above $5,000 go to the payments lead", "Assemble the evidence pack within 7 days"],
    ), 95),
    (dict(
        id="k-8", orgId=ACME, title="Lesson: double-charge incident Q1", type="Lesson", area="Platform reliability",
        ownerId="u-ari", status="Verified", coverage=77, source="Incident review notes",
        description="A retry storm caused duplicate charges. Idempotency keys are now mandatory on every payment write.",
        steps=["Every payment write must carry an idempotency key", "Retries use exponential backoff capped at 3 attempts"],
    ), 20),
    (dict(
        id="k-9", orgId=ACME, title="Payroll export credentials rotation", type="SOP", area="Finance operations",
        ownerId="u-maya", status="Verified", coverage=85, confidentiality="Restricted", source="Finance runbook",
        description="Restricted: quarterly rotation of the payroll export service account, with the vault path and approval chain.",
        steps=["Request rotation approval from the finance controller", "Rotate the key in the vault and update the export job"],
    ), 15),
    (dict(
        id="k-g1", orgId=GLOBEX, title="Cold-chain shipment exceptions", type="Exception", area="Logistics",
        ownerId="u-omar", status="Verified", coverage=80, source="Globex ops manual",
        description="Globex-only: handling temperature excursions for refrigerated payment terminals in transit.",
    ), 5),
]

# (id, org, title, area, owner, successor, status, dueAheadDays, createdAgoDays, tasks)
TRANSFERS = [
    ("t-1", ACME, "Payments platform continuity", "Payments platform", "u-theo", "u-samira", "In Progress", 18, 12, [
        ("tt-1", "Shadow settlement exception walkthrough", "Completed", "Shadowed on two month-end runs"),
        ("tt-2", "Simulate regional gateway timeout", "In Progress", None),
        ("tt-3", "Document failover decision record", "Pending", None),
        ("tt-4", "Successor runs a recovery drill", "Pending", None),
    ]),
    ("t-2", ACME, "Renewal exception playbook", "Customer success", "u-jordan", "u-luis", "In Progress", 29, 6, [
        ("tt-6", "Capture non-standard renewal exceptions", "Completed", None),
        ("tt-7", "Walk Luis through credit and ramp cases", "In Progress", None),
        ("tt-8", "Refresh the CS playbook source", "Pending", None),
    ]),
]

# (id, org, name, type, size, area, text, uploadedBy, updatedAgoDays, links)
DOCUMENTS = [
    ("d-1", ACME, "Payments handbook v3.pdf", "PDF", 4_800_000, "Finance operations", "Settlement reconciliation runs on the first business day. Delayed payouts are routed to Payments Operations.", "u-maya", 2, ["k-1"]),
    ("d-2", ACME, "Architecture decision log.docx", "DOCX", 1_200_000, "Platform architecture", "ADR-014: managed queue for event fanout.", "u-nina", 8, ["k-3"]),
    ("d-3", ACME, "CS exception playbook.txt", "TXT", 84_000, "Customer success", "Renewal exceptions for ramp schedules and procurement portals.", "u-jordan", 0.01, ["k-4"]),
    ("d-g1", GLOBEX, "Globex ops manual.pdf", "PDF", 900_000, "Logistics", "Cold chain.", "u-omar", 3, ["k-g1"]),
]

AUDIT = [
    ("a-1", ACME, "u-marcus", "Knowledge approved", "Payment reconciliation workflow was verified by Marcus Hill", "success", 0.02),
    ("a-2", ACME, None, "Critical risk detected", "Payments platform needs a second active expert", "critical", 0.1),
    ("a-3", ACME, "u-samira", "Transfer task completed", "Samira completed the settlement exception walkthrough", "info", 1),
]


def _insert_seed(conn: psycopg.Connection) -> None:
    t0 = now()
    ago = lambda d: t0 - timedelta(days=d)  # noqa: E731
    ahead = lambda d: t0 + timedelta(days=d)  # noqa: E731
    pw = _demo_hash()

    for oid, name, plan in ORGS:
        conn.execute("INSERT INTO organizations (id, name, plan) VALUES (%s, %s, %s)", (oid, name, plan))
    for i, (uid, oid, name, email, role, team) in enumerate(USERS):
        # Distinct created_at keeps the seed order when listing people.
        conn.execute(
            "INSERT INTO users (id, organization_id, name, email, role, team, password_hash, created_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
            (uid, oid, name, email, role, team, pw, t0 + timedelta(milliseconds=i)),
        )
    for p, days in KNOWLEDGE:
        verified = p["status"] in ("Verified", "Outdated")
        created = ago(days + 30)
        steps, exc, contacts = p.get("steps", []), p.get("exceptions", []), p.get("contacts", [])
        conn.execute(
            """INSERT INTO knowledge_items (id, organization_id, title, type, area, owner_id, status, confidentiality, coverage,
                 description, steps, exceptions, contacts, gaps, source, review_date, verified_at, verified_by, created_at, updated_at)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            (
                p["id"], p["orgId"], p["title"], p["type"], p["area"], p["ownerId"], p["status"],
                p.get("confidentiality", "Internal"), p.get("coverage", 70), p["description"],
                jsonb(steps), jsonb(exc), jsonb(contacts), jsonb(p.get("gaps", [])), p.get("source", "Manual entry"),
                ahead(60 - days if verified else 14), ago(days) if verified else None, "u-marcus" if verified else None,
                created, ago(days),
            ),
        )
        conn.execute(
            """INSERT INTO knowledge_versions (knowledge_item_id, version, description, steps, exceptions, contacts, edited_by, created_at)
               VALUES (%s, 1, %s, %s, %s, %s, %s, %s)""",
            (p["id"], p["description"], jsonb(steps), jsonb(exc), jsonb(contacts), p["ownerId"], created),
        )
    for tid, oid, title, area, owner, succ, status, due, created, tasks in TRANSFERS:
        conn.execute(
            """INSERT INTO transfer_plans (id, organization_id, title, area, owner_id, successor_id, status, due, created_at)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            (tid, oid, title, area, owner, succ, status, ahead(due), ago(created)),
        )
        for pos, (task_id, ttitle, tstatus, evidence) in enumerate(tasks):
            conn.execute(
                "INSERT INTO transfer_tasks (id, transfer_plan_id, position, title, status, evidence) VALUES (%s,%s,%s,%s,%s,%s)",
                (task_id, tid, pos, ttitle, tstatus, evidence),
            )
    for did, oid, name, typ, size, area, text, by, upd, links in DOCUMENTS:
        conn.execute(
            """INSERT INTO documents (id, organization_id, name, type, status, size_bytes, area, text, uploaded_by, updated_at)
               VALUES (%s,%s,%s,%s,'Indexed',%s,%s,%s,%s,%s)""",
            (did, oid, name, typ, size, area, text, by, ago(upd)),
        )
        for kid in links:
            conn.execute("INSERT INTO document_links (document_id, knowledge_item_id) VALUES (%s, %s)", (did, kid))
    for aid, oid, actor, action, detail, tone, days in AUDIT:
        conn.execute(
            "INSERT INTO audit_events (id, organization_id, actor_id, action, detail, tone, created_at) VALUES (%s,%s,%s,%s,%s,%s,%s)",
            (aid, oid, actor, action, detail, tone, ago(days)),
        )
    for oid in DEMO_ORG_IDS:
        embeddings.reindex_org(conn, oid)


def seed_if_empty(conn: psycopg.Connection) -> None:
    if one(conn, "SELECT 1 AS x FROM organizations LIMIT 1"):
        return
    _insert_seed(conn)


def reset_demo(conn: psycopg.Connection) -> None:
    """Restore the demo orgs; organizations created by sign-up stay untouched (but lose any user holding a demo email)."""
    emails = [u[3].lower() for u in USERS]
    ids = [u[0] for u in USERS]
    conn.execute("DELETE FROM users WHERE lower(email) = ANY(%s) OR id = ANY(%s)", (emails, ids))
    conn.execute("DELETE FROM organizations WHERE id = ANY(%s)", (DEMO_ORG_IDS,))
    _insert_seed(conn)
