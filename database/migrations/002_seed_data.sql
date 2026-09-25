-- BrainBridge Seed Data Migration 002
-- Initial seed for local development and demonstration tenant

-- 1. Default Organization
INSERT INTO organizations (id, name, slug, status, subscription_status)
VALUES 
    ('a0000000-0000-0000-0000-000000000001', 'Acme Enterprise', 'acme-corp', 'ACTIVE', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 2. Users
INSERT INTO users (id, organization_id, name, email, role, title, department)
VALUES
    ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Maya Chen', 'maya@acme.corp', 'Admin', 'Knowledge Lead', 'Operations'),
    ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Theo Brooks', 'theo@acme.corp', 'Employee', 'Principal Platform Architect', 'Engineering'),
    ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Samira Okafor', 'samira@acme.corp', 'Successor', 'Senior Infrastructure Engineer', 'Engineering'),
    ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Jordan Lee', 'jordan@acme.corp', 'Manager', 'CS Team Lead', 'Customer Success')
ON CONFLICT (id) DO NOTHING;

-- 3. Knowledge Areas
INSERT INTO knowledge_areas (id, organization_id, name, description, owner_id)
VALUES
    ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Payments platform', 'Core payment gateway, reconciliation, and routing infrastructure', 'b0000000-0000-0000-0000-000000000002'),
    ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Customer success', 'Enterprise contract renewals, exceptions, and escalations', 'b0000000-0000-0000-0000-000000000004')
ON CONFLICT (id) DO NOTHING;

-- 4. Knowledge Items & Versions
INSERT INTO knowledge_items (id, organization_id, area_id, title, type, owner_id, status, coverage, review_date)
VALUES
    ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Payment reconciliation workflow', 'Workflow', 'b0000000-0000-0000-0000-000000000001', 'Verified', 92, '2025-06-14'),
    ('d0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Gateway timeout recovery', 'Troubleshooting', 'b0000000-0000-0000-0000-000000000002', 'Review', 71, '2025-05-28')
ON CONFLICT (id) DO NOTHING;

INSERT INTO knowledge_versions (id, knowledge_item_id, organization_id, version_number, title, description, content, source, author_id)
VALUES
    ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, 'Payment reconciliation workflow', 'The month-end flow for matching processor settlements to the ledger, including exception handling.', '{"steps": ["Fetch processor settlement batches", "Match against internal ledger accounts", "Flag exceptions with mismatch > $0.01", "Dispatch alerts to finance operations"]}'::jsonb, 'Payments handbook v3', 'b0000000-0000-0000-0000-000000000001'),
    ('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 1, 'Gateway timeout recovery', 'Symptoms, triage steps, and escalation paths for intermittent gateway timeouts across regional payment processors.', '{"triage": ["Check latency metrics on upstream endpoint", "Inspect queue lag", "Trigger fallback routing to secondary provider"]}'::jsonb, 'Interview with Theo Brooks', 'b0000000-0000-0000-0000-000000000002')
ON CONFLICT (id) DO NOTHING;

-- 5. Continuity Risk
INSERT INTO knowledge_risks (id, organization_id, area_id, owner_id, title, level, score, expertise_concentration, documentation_coverage, freshness, backup_availability, summary, explanation)
VALUES
    ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'Payments platform knowledge concentration', 'Critical', 86, 92, 68, 54, 88, 'One active expert owns 74% of the verified knowledge in a business-critical area.', 'Theo Brooks is the sole verified operator with deployment keys and exception handling context.')
ON CONFLICT (id) DO NOTHING;

-- 6. Transfer Plans & Tasks
INSERT INTO transfer_plans (id, organization_id, area_id, title, source_user_id, successor_user_id, status, progress, due_date)
VALUES
    ('10000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Payments platform continuity', 'b0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000003', 'In_Progress', 68, '2025-06-21')
ON CONFLICT (id) DO NOTHING;

INSERT INTO transfer_tasks (id, transfer_plan_id, organization_id, knowledge_item_id, title, description, assignee_id, sequence, status, due_date)
VALUES
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'Shadow settlement exception walkthrough', 'Walk through delayed settlement recovery with Theo', 'b0000000-0000-0000-0000-000000000003', 1, 'Completed', '2025-05-10'),
    ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'Simulate regional gateway timeout', 'Perform dry-run failover drill to secondary provider', 'b0000000-0000-0000-0000-000000000003', 2, 'In_Progress', '2025-06-01')
ON CONFLICT (id) DO NOTHING;
