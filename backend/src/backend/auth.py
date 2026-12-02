"""Who is making this request, and what role do they have in a class?

Use in routes:

    @router.get("/me")
    def me(user: CurrentUserDep): ...

    @router.post("/classes/{class_id}/sessions")
    def start(member: Annotated[ClassMember, Depends(require_class_role("instructor", "ta"))]): ...

Roles are per class (see enrollment.role), so there is no global
"is faculty" check. A user can teach one class and take another.
"""
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Literal

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from backend.db import Conn
from backend.security import decode_access_token

Role = Literal["student", "instructor", "ta"]

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


@dataclass(frozen=True)
class CurrentUser:
    user_id: int
    full_name: str
    email: str


@dataclass(frozen=True)
class ClassMember:
    user: CurrentUser
    class_id: int
    role: Role


def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)], conn: Conn
) -> CurrentUser:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not logged in or session expired",
        headers={"WWW-Authenticate": "Bearer"},
    )
    user_id = decode_access_token(token)
    if user_id is None:
        raise unauthorized

    # Look the user up on every request so a deleted account stops
    # working immediately, not when its token expires.
    row = conn.execute(
        "SELECT user_id, full_name, email FROM users WHERE user_id = %s",
        (user_id,),
    ).fetchone()
    if row is None:
        raise unauthorized
    return CurrentUser(**row)


CurrentUserDep = Annotated[CurrentUser, Depends(get_current_user)]


def require_class_role(*roles: Role) -> Callable[..., ClassMember]:
    """Dependency for routes with a {class_id} path parameter.

    401 if not logged in, 403 if not enrolled in the class or enrolled
    with a role not in `roles`.
    """

    def dependency(class_id: int, user: CurrentUserDep, conn: Conn) -> ClassMember:
        row = conn.execute(
            "SELECT role FROM enrollment WHERE class_id = %s AND user_id = %s",
            (class_id, user.user_id),
        ).fetchone()
        if row is None or row["role"] not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You don't have access to this class",
            )
        return ClassMember(user=user, class_id=class_id, role=row["role"])

    return dependency
