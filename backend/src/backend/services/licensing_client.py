"""HTTP client for the standalone licensing service."""

import httpx

from backend.config import get_settings


async def verify_license(license_key: str) -> dict:
    settings = get_settings()

    if not settings.licensing_service_token:
        raise RuntimeError("LICENSING_SERVICE_TOKEN is not set")

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(
                f"{settings.licensing_service_url}/internal/licenses/verify",
                json={"license_key": license_key},
                headers={
                    "Authorization": (
                        f"Bearer {settings.licensing_service_token}"
                    )
                },
            )
            response.raise_for_status()
            result = response.json()

    except httpx.HTTPStatusError as exc:
        raise RuntimeError(
            "Licensing service rejected the verification request"
        ) from exc
    except httpx.RequestError as exc:
        raise RuntimeError(
            "Licensing service is unavailable"
        ) from exc
    except ValueError as exc:
        raise RuntimeError(
            "Licensing service returned an invalid response"
        ) from exc

    if not isinstance(result, dict):
        raise RuntimeError("Licensing service returned an invalid response")

    return result
