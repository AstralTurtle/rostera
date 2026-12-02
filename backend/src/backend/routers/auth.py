from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel

from backend.auth import CurrentUserDep, Role
from backend.db import Conn
from backend.security import DUMMY_HASH, create_access_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class Enrollment(BaseModel):
    class_id: int
    class_name: str
    section: str
    role: Role


class Me(BaseModel):
    user_id: int
    full_name: str
    email: str
    enrollments: list[Enrollment]


@router.post("/login")
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], conn: Conn) -> Token:
    """Log in with email (sent as the OAuth2 `username` field) and password."""
    row = conn.execute(
        "SELECT user_id, password_hash FROM users WHERE email = %s",
        (form.username.strip().lower(),),
    ).fetchone()

    if row is None:
        verify_password(form.password, DUMMY_HASH)  # keep timing the same
        ok = False
    else:
        ok = verify_password(form.password, row["password_hash"])

    if not ok:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return Token(access_token=create_access_token(row["user_id"]))


@router.get("/me")
def me(user: CurrentUserDep, conn: Conn) -> Me:
    """The logged-in user and their role in each class they belong to."""
    rows = conn.execute(
        """
        SELECT c.class_id, c.class_name, c.section, e.role
        FROM enrollment e
        JOIN classes c ON c.class_id = e.class_id
        WHERE e.user_id = %s
        ORDER BY c.class_name, c.section
        """,
        (user.user_id,),
    ).fetchall()
    return Me(
        user_id=user.user_id,
        full_name=user.full_name,
        email=user.email,
        enrollments=[Enrollment(**r) for r in rows],
    )
