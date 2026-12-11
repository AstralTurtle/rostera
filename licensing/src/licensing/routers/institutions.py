
"""Institution management endpoints."""
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from licensing.db import LicensingConn
from licensing.routers.licensing import get_current_platform_admin


router = APIRouter(
    prefix="/licensing/institutions",
    tags=["licensing-institutions"],
    dependencies=[Depends(get_current_platform_admin)],
)


class InstitutionCreate(BaseModel):
    institution_name: str = Field(min_length=2, max_length=255)
    contact_email: str = Field(min_length=3, max_length=255)
    @field_validator("institution_name", "contact_email")
    @classmethod
    def strip_and_validate(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Field cannot be empty")
        return value


class InstitutionUpdate(BaseModel):
    institution_name: str | None = Field(
        default=None, min_length=2, max_length=255
    )
    contact_email: str | None = Field(
        default=None, min_length=3, max_length=255
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_institution(
    data: InstitutionCreate,
    conn: LicensingConn,
):
    license_key = secrets.token_urlsafe(32)

    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO institutions (
                institution_name,
                contact_email,
                license_key
            )
            VALUES (%s, %s, %s)
            RETURNING institution_id, institution_name,
                      contact_email, license_key
            """,
            (
                data.institution_name.strip(),
                data.contact_email.strip().lower(),
                license_key,
            ),
        )
        institution = cur.fetchone()

    return institution


@router.get("")
def list_institutions(conn: LicensingConn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT institution_id, institution_name, contact_email
            FROM institutions
            ORDER BY institution_id
            """
        )
        return cur.fetchall()


@router.get("/{institution_id}")
def get_institution(
    institution_id: int,
    conn: LicensingConn,
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT institution_id, institution_name, contact_email
            FROM institutions
            WHERE institution_id = %s
            """,
            (institution_id,),
        )
        institution = cur.fetchone()

    if institution is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Institution not found",
        )

    return institution


@router.get("/{institution_id}/license-key")
def get_institution_license_key(
    institution_id: int,
    conn: LicensingConn,
):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT license_key
            FROM institutions
            WHERE institution_id = %s
            """,
            (institution_id,),
        )
        institution = cur.fetchone()

    if institution is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Institution not found",
        )

    return {"license_key": institution["license_key"]}


@router.patch("/{institution_id}")
def update_institution(
    institution_id: int,
    data: InstitutionUpdate,
    conn: LicensingConn,
):
    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one field must be provided",
        )

    if any(value is None or not value.strip() for value in updates.values()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Fields cannot be empty",
        )

    if "institution_name" in updates:
        updates["institution_name"] = updates["institution_name"].strip()

    if "contact_email" in updates:
        updates["contact_email"] = updates["contact_email"].strip().lower()

    set_clause = ", ".join(
        f"{column} = %s" for column in updates
    )
    values = list(updates.values()) + [institution_id]

    with conn.cursor() as cur:
        cur.execute(
            f"""
            UPDATE institutions
            SET {set_clause}
            WHERE institution_id = %s
            RETURNING institution_id, institution_name, contact_email
            """,
            values,
        )
        institution = cur.fetchone()

    if institution is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Institution not found",
        )

    return institution
