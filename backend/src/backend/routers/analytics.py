"""Whether this deployment has the analytics add-on (#11).

The course page asks this to decide whether to show the Analytics link. The
answer comes from the license checked at startup (services/analytics_access.py).
"""
from fastapi import APIRouter, Request
from pydantic import BaseModel

from backend.auth import CurrentUserDep

router = APIRouter(prefix="/analytics", tags=["analytics"])


class AnalyticsStatus(BaseModel):
    enabled: bool


@router.get("/status")
def analytics_status(request: Request, user: CurrentUserDep) -> AnalyticsStatus:
    """True when the institution's license includes the analytics add-on."""
    return AnalyticsStatus(enabled=getattr(request.app.state, "analytics_enabled", False))
