
-- Central licensing database schema for Rostera

CREATE TABLE IF NOT EXISTS institutions (
    institution_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    institution_name VARCHAR(255) NOT NULL,
    contact_email VARCHAR(255) NOT NULL,
    license_key VARCHAR(255) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS plans (
    plan_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan_name VARCHAR(100) NOT NULL UNIQUE,
    pricing_basis VARCHAR(20) NOT NULL
        CHECK (pricing_basis IN ('per_faculty', 'per_class')),
    annual_fee NUMERIC(10, 2) NOT NULL CHECK (annual_fee >= 0),
    max_instances INTEGER NOT NULL CHECK (max_instances > 0)
);

CREATE TABLE IF NOT EXISTS subscriptions (
    subscription_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    institution_id BIGINT NOT NULL
        REFERENCES institutions(institution_id),
    plan_id BIGINT NOT NULL REFERENCES plans(plan_id),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL
        CHECK (status IN ('active', 'expired', 'cancelled')),
    CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS add_ons (
    add_on_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    add_on_name VARCHAR(100) NOT NULL UNIQUE,
    category VARCHAR(20) NOT NULL
        CHECK (category IN ('hosting', 'analytics', 'setup', 'training')),
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    billing VARCHAR(20) NOT NULL
        CHECK (billing IN ('annual', 'one_time'))
);

CREATE TABLE IF NOT EXISTS subscription_add_ons (
    subscription_id BIGINT NOT NULL
        REFERENCES subscriptions(subscription_id),
    add_on_id BIGINT NOT NULL REFERENCES add_ons(add_on_id),
    added_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (subscription_id, add_on_id)
);

CREATE TABLE IF NOT EXISTS payments (
    payment_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subscription_id BIGINT NOT NULL
        REFERENCES subscriptions(subscription_id),
    add_on_id BIGINT,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
    paid_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    payment_reference VARCHAR(255) NOT NULL UNIQUE,
    CONSTRAINT fk_payment_subscription_add_on
        FOREIGN KEY (subscription_id, add_on_id)
        REFERENCES subscription_add_ons(subscription_id, add_on_id)
);

CREATE TABLE IF NOT EXISTS platform_admins (
    admin_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
