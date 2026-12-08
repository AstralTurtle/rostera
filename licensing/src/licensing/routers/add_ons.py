
"""Add-on management endpoints."""
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from licensing.db import LicensingConn
from licensing.routers.licensing import get_current_platform_admin


router = APIRouter(
    prefix="/licensing/add-ons",
    tags=["licensing-add-ons"],
    dependencies=[Depends(get_current_platform_admin)],
)


AddOnCategory = Literal["hosting", "analytics", "setup", "training"]
BillingType = Literal["annual", "one_time"]


class AddOnCreate(BaseModel):
    add_on_name: str = Field(min_length=2, max_length=100)
    category: AddOnCategory
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    billing: BillingType
    @field_validator("add_on_name")
    @classmethod
    def validate_add_on_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Add-on name must contain at least 2 characters")
        return value


class AddOnUpdate(BaseModel):
    add_on_name: str | None = Field(
        default=None, min_length=2, max_length=100
    )
    category: AddOnCategory | None = None
    price: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    billing: BillingType | None = None
    @field_validator("add_on_name")
    @classmethod
    def validate_add_on_name(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Add-on name must contain at least 2 characters")
        return value


@router.post("", status_code=status.HTTP_201_CREATED)
def create_add_on(data: AddOnCreate, conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO add_ons (add_on_name, category, price, billing)
            VALUES (%s, %s, %s, %s)
            RETURNING add_on_id, add_on_name, category, price, billing
            """,
            (
                data.add_on_name,
                data.category,
                data.price,
                data.billing,
            ),
        )
        return cur.fetchone()


@router.get("")
def list_add_ons(conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT add_on_id, add_on_name, category, price, billing
            FROM add_ons
            ORDER BY add_on_id
            """
        )
        return cur.fetchall()


@router.get("/{add_on_id}")
def get_add_on(add_on_id: int, conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT add_on_id, add_on_name, category, price, billing
            FROM add_ons
            WHERE add_on_id = %s
            """,
            (add_on_id,),
        )
        add_on = cur.fetchone()

    if add_on is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Add-on not found",
        )

    return add_on


@router.patch("/{add_on_id}")
def update_add_on(
    add_on_id: int,
    data: AddOnUpdate,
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

    set_clause = ", ".join(f"{column} = %s" for column in updates)
    values = list(updates.values()) + [add_on_id]

    with conn.cursor() as cur:
        cur.execute(
            f"""
            UPDATE add_ons
            SET {set_clause}
            WHERE add_on_id = %s
            RETURNING add_on_id, add_on_name, category, price, billing
            """,
            values,
        )
        add_on = cur.fetchone()

    if add_on is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Add-on not found",
        )

    return add_on