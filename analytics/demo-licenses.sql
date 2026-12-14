-- Demo licenses for showing the analytics add-on (#11). Dev and demo only:
-- load it by hand into the licensing database, never in production.
--
--   docker compose exec -T licensing-db psql -U license_app -d licensing -v ON_ERROR_STOP=1 < analytics/demo-licenses.sql
--
-- Two demo institutions, each with an active one-year subscription:
--   Demo State University     DEMO-PREMIUM-KEY   Premium plan + analytics add-on
--   Demo Community College    DEMO-STANDARD-KEY  Standard plan, no add-ons
--
-- Each Rostera deployment serves one institution, chosen by
-- ROSTERA_LICENSE_KEY in .env. Point it at DEMO-PREMIUM-KEY and every
-- instructor in the demo (e.g. mchen@example.edu) is a professor at the
-- premium school and sees the Analytics dashboard; DEMO-STANDARD-KEY shows
-- the same app without it. Safe to run more than once.

BEGIN;

INSERT INTO plans (plan_name, pricing_basis, annual_fee, max_instances) VALUES
    ('Standard', 'per_faculty', 1200.00, 1),
    ('Premium',  'per_faculty', 3000.00, 1)
ON CONFLICT (plan_name) DO NOTHING;

INSERT INTO add_ons (add_on_name, category, price, billing) VALUES
    ('Attendance analytics', 'analytics', 500.00, 'annual')
ON CONFLICT (add_on_name) DO NOTHING;

INSERT INTO institutions (institution_name, contact_email, license_key) VALUES
    ('Demo State University',  'it@demo-state.example.edu', 'DEMO-PREMIUM-KEY'),
    ('Demo Community College', 'it@demo-cc.example.edu',    'DEMO-STANDARD-KEY')
ON CONFLICT (license_key) DO NOTHING;

-- An active subscription for each, unless it already has one.
INSERT INTO subscriptions (institution_id, plan_id, start_date, end_date, status)
SELECT i.institution_id, p.plan_id, CURRENT_DATE - 30, CURRENT_DATE + 335, 'active'
FROM (VALUES ('DEMO-PREMIUM-KEY', 'Premium'),
             ('DEMO-STANDARD-KEY', 'Standard')) AS d (license_key, plan_name)
JOIN institutions i ON i.license_key = d.license_key
JOIN plans p ON p.plan_name = d.plan_name
WHERE NOT EXISTS (
    SELECT FROM subscriptions s
    WHERE s.institution_id = i.institution_id
      AND s.status = 'active'
      AND CURRENT_DATE BETWEEN s.start_date AND s.end_date
);

-- The analytics add-on, on the premium school's active subscription only.
INSERT INTO subscription_add_ons (subscription_id, add_on_id)
SELECT s.subscription_id, a.add_on_id
FROM institutions i
JOIN subscriptions s ON s.institution_id = i.institution_id AND s.status = 'active'
JOIN add_ons a ON a.add_on_name = 'Attendance analytics'
WHERE i.license_key = 'DEMO-PREMIUM-KEY'
ON CONFLICT DO NOTHING;

COMMIT;
