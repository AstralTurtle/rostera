
"""Subscription plan management endpoints."""
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from licensing.db import LicensingConn
from licensing.routers.licensing import get_current_platform_admin


router = APIRouter(
    prefix="/licensing/plans",
    tags=["licensing-plans"],
    dependencies=[Depends(get_current_platform_admin)],
)


class PlanCreate(BaseModel):
    plan_name: str = Field(min_length=2, max_length=100)
    pricing_basis: str = Field(pattern="^(per_faculty|per_class)$")
    annual_fee: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    max_instances: int = Field(gt=0)
    @field_validator("plan_name")
    @classmethod
    def validate_plan_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Plan name must contain at least 2 characters")
        return value


class PlanUpdate(BaseModel):
    plan_name: str | None = Field(default=None, min_length=2, max_length=100)
    pricing_basis: str | None = Field(
        default=None, pattern="^(per_faculty|per_class)$"
    )
    annual_fee: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    max_instances: int | None = Field(default=None, gt=0)
    @field_validator("plan_name")
    @classmethod
    def validate_plan_name(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Plan name must contain at least 2 characters")
        return value


@router.post("", status_code=status.HTTP_201_CREATED)
def create_plan(data: PlanCreate, conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO plans (
                plan_name, pricing_basis, annual_fee, max_instances
            )
            VALUES (%s, %s, %s, %s)
            RETURNING plan_id, plan_name, pricing_basis,
                      annual_fee, max_instances
            """,
            (
                data.plan_name.strip(),
                data.pricing_basis,
                data.annual_fee,
                data.max_instances,
            ),
        )
        return cur.fetchone()


@router.get("")
def list_plans(conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT plan_id, plan_name, pricing_basis,
                   annual_fee, max_instances
            FROM plans
            ORDER BY plan_id
            """
        )
        return cur.fetchall()


@router.get("/{plan_id}")
def get_plan(plan_id: int, conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT plan_id, plan_name, pricing_basis,
                   annual_fee, max_instances
            FROM plans
            WHERE plan_id = %s
            """,
            (plan_id,),
        )
        plan = cur.fetchone()

    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan not found",
        )

    return plan


@router.patch("/{plan_id}")
def update_plan(plan_id: int, data: PlanUpdate, conn: LicensingConn):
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

    if "plan_name" in updates:
        updates["plan_name"] = updates["plan_name"].strip()
        if not updates["plan_name"]:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Plan name cannot be empty",
            )

    set_clause = ", ".join(f"{column} = %s" for column in updates)
    values = list(updates.values()) + [plan_id]

    with conn.cursor() as cur:
        cur.execute(
            f"""
            UPDATE plans
            SET {set_clause}
            WHERE plan_id = %s
            RETURNING plan_id, plan_name, pricing_basis,
                      annual_fee, max_instances
            """,
            values,
        )
        plan = cur.fetchone()

    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan not found",
        )

    return plan
