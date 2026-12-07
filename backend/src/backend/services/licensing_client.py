"""HTTP client for the standalone licensing service."""

import httpx
from fastapi import HTTPException, status

from backend.config import get_settings


def verify_license(license_key: str) -> dict:
    settings = get_settings()

    try:
        response = httpx.get(
            settings.licensing_service_url
            + "/internal/licenses/verify",
            params={"license_key": license_key},
            headers={
                "Authorization": "Bearer "
                + settings.licensing_service_token
            },
            timeout=5.0,
        )
        response.raise_for_status()
        return response.json()

    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Licensing service request failed",
        ) from exc

    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Licensing service is unavailable",
        ) from exc
