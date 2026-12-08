
"""Manage add-ons assigned to subscriptions."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from licensing.db import LicensingConn
from licensing.routers.licensing import get_current_platform_admin


router = APIRouter(
    prefix="/licensing/subscriptions/{subscription_id}/add-ons",
    tags=["licensing-subscription-add-ons"],
    dependencies=[Depends(get_current_platform_admin)],
)


class SubscriptionAddOnCreate(BaseModel):
    add_on_id: int = Field(gt=0)


@router.post("", status_code=status.HTTP_201_CREATED)
def attach_add_on(
    subscription_id: int,
    data: SubscriptionAddOnCreate,
    conn: LicensingConn,
):
    with conn.cursor() as cur:
        # Verify that the subscription exists.
        cur.execute(
            """
            SELECT subscription_id
            FROM subscriptions
            WHERE subscription_id = %s
            """,
            (subscription_id,),
        )

        if cur.fetchone() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subscription not found",
            )

        # Verify that the add-on exists.
        cur.execute(
            """
            SELECT add_on_id, add_on_name, category, price, billing
            FROM add_ons
            WHERE add_on_id = %s
            """,
            (data.add_on_id,),
        )
        add_on = cur.fetchone()

        if add_on is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Add-on not found",
            )

        # Attach the add-on without creating a duplicate relationship.
        cur.execute(
            """
            INSERT INTO subscription_add_ons (
                subscription_id,
                add_on_id
            )
            VALUES (%s, %s)
            ON CONFLICT (subscription_id, add_on_id) DO NOTHING
            RETURNING subscription_id, add_on_id, added_at
            """,
            (subscription_id, data.add_on_id),
        )

        relationship = cur.fetchone()

        if relationship is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This add-on is already assigned to the subscription",
            )

    return {
        **relationship,
        "add_on": add_on,
    }


@router.get("")
def list_subscription_add_ons(
    subscription_id: int,
    conn: LicensingConn,
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT subscription_id
            FROM subscriptions
            WHERE subscription_id = %s
            """,
            (subscription_id,),
        )

        if cur.fetchone() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subscription not found",
            )

        cur.execute(
            """
            SELECT
                sa.subscription_id,
                sa.add_on_id,
                sa.added_at,
                a.add_on_name,
                a.category,
                a.price,
                a.billing
            FROM subscription_add_ons sa
            JOIN add_ons a ON a.add_on_id = sa.add_on_id
            WHERE sa.subscription_id = %s
            ORDER BY sa.added_at
            """,
            (subscription_id,),
        )

        return cur.fetchall()


@router.delete("/{add_on_id}")
def remove_subscription_add_on(
    subscription_id: int,
    add_on_id: int,
    conn: LicensingConn,
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT subscription_id
            FROM subscriptions
            WHERE subscription_id = %s
            """,
            (subscription_id,),
        )

        if cur.fetchone() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subscription not found",
            )
        cur.execute(
            """
            DELETE FROM subscription_add_ons
            WHERE subscription_id = %s
              AND add_on_id = %s
            RETURNING subscription_id, add_on_id
            """,
            (subscription_id, add_on_id),
        )

        relationship = cur.fetchone()

    if relationship is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription add-on relationship not found",
        )

    return {
        "message": "Add-on removed from subscription",
        **relationship,
    }
