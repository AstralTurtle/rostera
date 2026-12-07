
"""Manual payment management endpoints."""
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator


from licensing.db import LicensingConn
from licensing.routers.licensing import get_current_platform_admin


router = APIRouter(
    prefix="/licensing/payments",
    tags=["licensing-payments"],
    dependencies=[Depends(get_current_platform_admin)],
)


class PaymentCreate(BaseModel):
    subscription_id: int = Field(gt=0)
    add_on_id: int | None = Field(default=None, gt=0)
    amount: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    payment_reference: str = Field(min_length=3, max_length=255)
    @field_validator("payment_reference")
    @classmethod
    def validate_payment_reference(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise ValueError("Payment reference must contain at least 3 characters")
        return value


@router.post("", status_code=status.HTTP_201_CREATED)
def create_payment(data: PaymentCreate, conn: LicensingConn):
    with conn.cursor() as cur:
        # Confirm that the subscription exists.
        cur.execute(
            """
            SELECT subscription_id
            FROM subscriptions
            WHERE subscription_id = %s
            """,
            (data.subscription_id,),
        )

        if cur.fetchone() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subscription not found",
            )

        # If an add-on was supplied, confirm it is attached
        # to the specified subscription.
        if data.add_on_id is not None:
            cur.execute(
                """
                SELECT 1
                FROM subscription_add_ons
                WHERE subscription_id = %s
                AND add_on_id = %s
                """,
                (data.subscription_id, data.add_on_id),
            )
            if cur.fetchone() is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Add-on is not attached to this subscription",
                )

            cur.execute(
                """
                INSERT INTO payments (
                    subscription_id,
                    add_on_id,
                    amount,
                    payment_reference
                )
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (payment_reference) DO NOTHING
                RETURNING payment_id, subscription_id, add_on_id,
                        amount, paid_at, payment_reference
                """,
                (
                    data.subscription_id,
                    data.add_on_id,
                    data.amount,
                    data.payment_reference,
                ),
            )

            payment = cur.fetchone()

            if payment is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Payment reference already exists",
                )

            return payment


@router.get("")
def list_payments(conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                payment_id,
                subscription_id,
                add_on_id,
                amount,
                paid_at,
                payment_reference
            FROM payments
            ORDER BY paid_at DESC
            """
        )
        return cur.fetchall()


@router.get("/{payment_id}")
def get_payment(payment_id: int, conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                payment_id,
                subscription_id,
                add_on_id,
                amount,
                paid_at,
                payment_reference
            FROM payments
            WHERE payment_id = %s
            """,
            (payment_id,),
        )
        payment = cur.fetchone()

    if payment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Payment not found",
        )

    return payment
