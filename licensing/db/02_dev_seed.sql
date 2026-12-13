-- Local development seed data for the Rostera licensing database.
-- This file is loaded by Docker only when the licensing DB volume is
-- initialized for the first time. Never use this seed in production.

INSERT INTO plans (
    plan_name,
    pricing_basis,
    annual_fee,
    max_instances
)
VALUES
    ('Development', 'per_faculty', 0.00, 5),
    ('Standard', 'per_faculty', 499.00, 25),
    ('Enterprise', 'per_class', 1499.00, 100)
ON CONFLICT (plan_name) DO NOTHING;

-- Fixed local-only key so the backend can verify the seeded institution.
INSERT INTO institutions (
    institution_name,
    contact_email,
    license_key
)
VALUES (
    'Rostera Demo Institution',
    'demo@rostera.local',
    'rostera-dev-license-key-local-only'
)
ON CONFLICT (license_key) DO NOTHING;

INSERT INTO add_ons (
    add_on_name,
    category,
    price,
    billing
)
VALUES
    ('Development Hosting', 'hosting', 0.00, 'annual'),
    ('Advanced Analytics', 'analytics', 99.00, 'annual'),
    ('Initial Setup', 'setup', 49.00, 'one_time'),
    ('Staff Training', 'training', 79.00, 'one_time')
ON CONFLICT (add_on_name) DO NOTHING;

-- Give the demo institution an active Development subscription.
-- NOT EXISTS keeps this safe to run more than once.
INSERT INTO subscriptions (
    institution_id,
    plan_id,
    start_date,
    end_date,
    status
)
SELECT
    i.institution_id,
    p.plan_id,
    CURRENT_DATE,
    (CURRENT_DATE + INTERVAL '1 year')::date,
    'active'
FROM institutions AS i
CROSS JOIN plans AS p
WHERE i.license_key = 'rostera-dev-license-key-local-only'
  AND p.plan_name = 'Development'
  AND NOT EXISTS (
      SELECT 1
      FROM subscriptions AS existing
      WHERE existing.institution_id = i.institution_id
        AND existing.plan_id = p.plan_id
  );
