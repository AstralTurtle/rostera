
"""Platform administrator authentication for Rostera."""

from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from licensing.config import get_settings
from licensing.db import LicensingConn
from licensing.security import DUMMY_HASH, verify_password


router = APIRouter(
    prefix="/licensing/admin",
    tags=["licensing-admin"],
)

bearer_scheme = HTTPBearer()

ADMIN_TOKEN_TYPE = "platform_admin"
ADMIN_TOKEN_AUDIENCE = "rostera-platform-admin"
ALGORITHM = "HS256"


class AdminLoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1)


def create_admin_access_token(admin_id: int) -> str:
    settings = get_settings()

    expires = datetime.now(UTC) + timedelta(
        minutes=settings.jwt_expire_minutes
    )

    payload = {
        "sub": str(admin_id),
        "exp": expires,
        "aud": ADMIN_TOKEN_AUDIENCE,
        "token_type": ADMIN_TOKEN_TYPE,
    }

    return jwt.encode(
        payload,
        settings.jwt_secret,
        algorithm=ALGORITHM,
    )


def get_current_platform_admin(
    credentials: Annotated[
        HTTPAuthorizationCredentials,
        Depends(bearer_scheme),
    ],
    conn: LicensingConn,
) -> dict[str, Any]:
    settings = get_settings()

    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=[ALGORITHM],
            audience=ADMIN_TOKEN_AUDIENCE,
            options={
                "require": ["sub", "exp", "aud", "token_type"]
            },
        )

        if payload["token_type"] != ADMIN_TOKEN_TYPE:
            raise jwt.InvalidTokenError("Invalid token type")

        admin_id = int(payload["sub"])

    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired administrator token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT admin_id, email, created_at
            FROM platform_admins
            WHERE admin_id = %s
            """,
            (admin_id,),
        )
        admin = cur.fetchone()

    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Administrator account not found",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return admin


@router.post("/login")
def admin_login(
    data: AdminLoginRequest,
    conn: LicensingConn,
):
    email = data.email.strip().lower()

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT admin_id, email, password_hash
            FROM platform_admins
            WHERE email = %s
            """,
            (email,),
        )
        admin = cur.fetchone()

    if admin is None:
        verify_password(data.password, DUMMY_HASH)

    if admin is None or not verify_password(
        data.password,
        admin["password_hash"],
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_admin_access_token(admin["admin_id"])

    return {
        "access_token": token,
        "token_type": "bearer",
        "admin": {
            "admin_id": admin["admin_id"],
            "email": admin["email"],
        },
    }


@router.get("/me")
def get_admin_profile(
    admin: Annotated[
        dict[str, Any],
        Depends(get_current_platform_admin),
    ],
):
    return {
        "admin_id": admin["admin_id"],
        "email": admin["email"],
        "created_at": admin["created_at"],
    }
