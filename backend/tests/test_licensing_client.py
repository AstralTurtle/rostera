import asyncio
from types import SimpleNamespace

import httpx
import pytest

from backend.services.licensing_client import verify_license


class FakeResponse:
    def __init__(self, data):
        self.data = data

    def raise_for_status(self):
        if isinstance(self.data, Exception):
            raise self.data

    def json(self):
        if isinstance(self.data, Exception):
            raise self.data
        return self.data


class FakeAsyncClient:
    def __init__(self, response=None, error=None, **kwargs):
        self.response = response
        self.error = error
        self.request_data = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        pass

    async def post(self, url, json, headers):
        self.request_data = {
            "url": url,
            "json": json,
            "headers": headers,
        }
        if self.error:
            raise self.error
        return self.response


def configure_settings(monkeypatch, token="test-token"):
    monkeypatch.setattr(
        "backend.services.licensing_client.get_settings",
        lambda: SimpleNamespace(
            licensing_service_url="http://licensing-api:8001",
            licensing_service_token=token,
        ),
    )


def test_successful_license_verification(monkeypatch):
    configure_settings(monkeypatch)

    fake_client = FakeAsyncClient(
        response=FakeResponse({"valid": True})
    )

    monkeypatch.setattr(
        "backend.services.licensing_client.httpx.AsyncClient",
        lambda **kwargs: fake_client,
    )

    result = asyncio.run(verify_license("test-license"))

    assert result["valid"] is True
    assert fake_client.request_data["json"] == {
        "license_key": "test-license"
    }
    assert fake_client.request_data["headers"]["Authorization"] == (
        "Bearer test-token"
    )


def test_missing_service_token(monkeypatch):
    configure_settings(monkeypatch, token="")

    with pytest.raises(RuntimeError, match="LICENSING_SERVICE_TOKEN"):
        asyncio.run(verify_license("test-license"))


def test_http_error(monkeypatch):
    configure_settings(monkeypatch)

    request = httpx.Request(
        "POST", "http://licensing-api:8001/internal/licenses/verify"
    )
    response = httpx.Response(401, request=request)

    fake_client = FakeAsyncClient(
        response=FakeResponse(
            httpx.HTTPStatusError(
                "Unauthorized", request=request, response=response
            )
        )
    )

    monkeypatch.setattr(
        "backend.services.licensing_client.httpx.AsyncClient",
        lambda **kwargs: fake_client,
    )

    with pytest.raises(RuntimeError, match="rejected"):
        asyncio.run(verify_license("test-license"))


def test_licensing_service_unavailable(monkeypatch):
    configure_settings(monkeypatch)

    fake_client = FakeAsyncClient(
        error=httpx.ConnectError("Connection failed")
    )

    monkeypatch.setattr(
        "backend.services.licensing_client.httpx.AsyncClient",
        lambda **kwargs: fake_client,
    )

    with pytest.raises(RuntimeError, match="unavailable"):
        asyncio.run(verify_license("test-license"))


def test_invalid_json_response(monkeypatch):
    configure_settings(monkeypatch)

    fake_client = FakeAsyncClient(
        response=FakeResponse(ValueError("Invalid JSON"))
    )

    monkeypatch.setattr(
        "backend.services.licensing_client.httpx.AsyncClient",
        lambda **kwargs: fake_client,
    )

    with pytest.raises(RuntimeError, match="invalid response"):
        asyncio.run(verify_license("test-license"))


def test_non_dictionary_response(monkeypatch):
    configure_settings(monkeypatch)

    fake_client = FakeAsyncClient(
        response=FakeResponse(["invalid", "response"])
    )

    monkeypatch.setattr(
        "backend.services.licensing_client.httpx.AsyncClient",
        lambda **kwargs: fake_client,
    )

    with pytest.raises(RuntimeError, match="invalid response"):
        asyncio.run(verify_license("test-license"))
