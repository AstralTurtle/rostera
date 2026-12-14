"""Standalone Rostera licensing API."""

from hmac import compare_digest

from fastapi import FastAPI, Header, HTTPException, status
from pydantic import BaseModel

from licensing.config import get_settings
from licensing.db import LicensingConn, lifespan
from licensing.routers import (
    add_ons,
    institutions,
    licensing as licensing_admin,
    payments,
    plans,
    subscription_add_ons,
    subscriptions,
)

app = FastAPI(
    title="Rostera Licensing API",
    lifespan=lifespan,
)

app.include_router(licensing_admin.router)
app.include_router(institutions.router)
app.include_router(plans.router)
app.include_router(subscriptions.router)
app.include_router(add_ons.router)
app.include_router(payments.router)
app.include_router(subscription_add_ons.router)


@app.get("/health")
def health():
    return {"status": "ok"}


class LicenseVerificationRequest(BaseModel):
    license_key: str


@app.post("/internal/licenses/verify")
def verify_license(
    request: LicenseVerificationRequest,
    conn: LicensingConn,
    authorization: str | None = Header(default=None),
):
    settings = get_settings()

    expected = f"Bearer {settings.service_auth_token}"

    if authorization is None or not compare_digest(
        authorization, expected
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid service credentials",
        )

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                i.institution_id,
                i.institution_name,
                i.license_key,
                s.subscription_id,
                s.status AS subscription_status,
                s.start_date,
                s.end_date,
                p.plan_name,
                p.max_instances,
                -- Categories of the add-ons on the active subscription, e.g.
                -- {analytics}. The attendance API turns features on from these.
                COALESCE(
                    (
                        SELECT array_agg(DISTINCT a.category ORDER BY a.category)
                        FROM subscription_add_ons sa
                        JOIN add_ons a ON a.add_on_id = sa.add_on_id
                        WHERE sa.subscription_id = s.subscription_id
                    ),
                    '{}'
                ) AS add_ons
            FROM institutions i
            LEFT JOIN LATERAL (
                SELECT *
                FROM subscriptions
                WHERE institution_id = i.institution_id
                  AND status = 'active'
                  AND CURRENT_DATE BETWEEN start_date AND end_date
                ORDER BY end_date DESC
                LIMIT 1
            ) s ON TRUE
            LEFT JOIN plans p
                ON p.plan_id = s.plan_id
            WHERE i.license_key = %s
            """,
            (request.license_key,),
        )
        result = cur.fetchone()

    if result is None:
        return {
            "valid": False,
            "reason": "license_not_found",
        }

    valid = result["subscription_id"] is not None

    return {
        "valid": valid,
        "reason": None if valid else "no_active_subscription",
        "institution_id": result["institution_id"],
        "institution_name": result["institution_name"],
        "plan_name": result["plan_name"],
        "max_instances": result["max_instances"],
        "subscription_status": result["subscription_status"],
        # Add-on categories ("analytics", "hosting", ...). Empty without an
        # active subscription.
        "add_ons": list(result.get("add_ons") or []) if valid else [],
        "end_date": (
            result["end_date"].isoformat()
            if result["end_date"]
            else None
        ),
    }
