
"""Subscription management endpoints."""
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, model_validator

from licensing.db import LicensingConn
from licensing.routers.licensing import get_current_platform_admin


router = APIRouter(
    prefix="/licensing/subscriptions",
    tags=["licensing-subscriptions"],
    dependencies=[Depends(get_current_platform_admin)],
)


class SubscriptionCreate(BaseModel):
    institution_id: int = Field(gt=0)
    plan_id: int = Field(gt=0)
    start_date: date
    end_date: date
    status: Literal["active", "expired", "cancelled"] = "active"
    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("End date cannot be before start date")
        return self


class SubscriptionUpdate(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    status: Literal["active", "expired", "cancelled"] | None = None
    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError("End date cannot be before start date")
        return self


def subscription_details(subscription_id: int, conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                s.subscription_id,
                s.institution_id,
                i.institution_name,
                s.plan_id,
                p.plan_name,
                s.start_date,
                s.end_date,
                s.status
            FROM subscriptions s
            JOIN institutions i
                ON i.institution_id = s.institution_id
            JOIN plans p
                ON p.plan_id = s.plan_id
            WHERE s.subscription_id = %s
            """,
            (subscription_id,),
        )
        return cur.fetchone()


@router.post("", status_code=status.HTTP_201_CREATED)
def create_subscription(data: SubscriptionCreate, conn: LicensingConn):
    if data.end_date < data.start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="End date cannot be before start date",
        )

    with conn.cursor() as cur:
        cur.execute(
            "SELECT institution_id FROM institutions WHERE institution_id = %s",
            (data.institution_id,),
        )
        if cur.fetchone() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Institution not found",
            )

        cur.execute(
            "SELECT plan_id FROM plans WHERE plan_id = %s",
            (data.plan_id,),
        )
        if cur.fetchone() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Plan not found",
            )

        cur.execute(
            """
            INSERT INTO subscriptions (
                institution_id, plan_id, start_date, end_date, status
            )
            VALUES (%s, %s, %s, %s, %s)
            RETURNING subscription_id
            """,
            (
                data.institution_id,
                data.plan_id,
                data.start_date,
                data.end_date,
                data.status,
            ),
        )
        subscription_id = cur.fetchone()["subscription_id"]

    return subscription_details(subscription_id, conn)


@router.get("")
def list_subscriptions(conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                s.subscription_id,
                s.institution_id,
                i.institution_name,
                s.plan_id,
                p.plan_name,
                s.start_date,
                s.end_date,
                s.status
            FROM subscriptions s
            JOIN institutions i
                ON i.institution_id = s.institution_id
            JOIN plans p
                ON p.plan_id = s.plan_id
            ORDER BY s.subscription_id
            """
        )
        return cur.fetchall()


@router.get("/{subscription_id}")
def get_subscription(subscription_id: int, conn: LicensingConn):
    subscription = subscription_details(subscription_id, conn)

    if subscription is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription not found",
        )

    return subscription


@router.patch("/{subscription_id}")
def update_subscription(
    subscription_id: int,
    data: SubscriptionUpdate,
    conn: LicensingConn,
):
    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one field must be provided",
        )

    if any(value is None for value in updates.values()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Fields cannot be null",
        )

    current = subscription_details(subscription_id, conn)

    if current is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription not found",
        )

    start_date = updates.get("start_date", current["start_date"])
    end_date = updates.get("end_date", current["end_date"])

    if end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="End date cannot be before start date",
        )

    set_clause = ", ".join(f"{column} = %s" for column in updates)
    values = list(updates.values()) + [subscription_id]

    with conn.cursor() as cur:
        cur.execute(
            f"""
            UPDATE subscriptions
            SET {set_clause}
            WHERE subscription_id = %s
            """,
            values,
        )

    return subscription_details(subscription_id, conn)
