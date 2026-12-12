import asyncio
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import importlib

main = importlib.import_module("backend.main")


@asynccontextmanager
async def fake_database_lifespan(_app):
    yield


def make_settings(**overrides):
    values = {
        "database_url": "postgresql://test:test@localhost/test",
        "app_env": "production",
        "license_skip": False,
        "license_key": None,
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def make_app():
    return SimpleNamespace(state=SimpleNamespace())


def run_lifespan(app):
    async def enter_lifespan():
        async with main.app_lifespan(app):
            pass

    asyncio.run(enter_lifespan())


def test_development_license_bypass_skips_verification(monkeypatch):
    settings = make_settings(
        app_env="development",
        license_skip=True,
    )
    verify_license = AsyncMock()

    monkeypatch.setattr(main, "get_settings", lambda: settings)
    monkeypatch.setattr(main, "lifespan", fake_database_lifespan)
    monkeypatch.setattr(main, "verify_license", verify_license)

    app = make_app()
    run_lifespan(app)

    assert app.state.license == {
        "valid": True,
        "mode": "development-bypass",
    }
    verify_license.assert_not_awaited()


def test_production_rejects_license_bypass(monkeypatch):
    settings = make_settings(
        app_env="production",
        license_skip=True,
    )
    verify_license = AsyncMock()

    monkeypatch.setattr(main, "get_settings", lambda: settings)
    monkeypatch.setattr(main, "verify_license", verify_license)

    with pytest.raises(
        RuntimeError,
        match="ROSTERA_LICENSE_SKIP is only allowed",
    ):
        run_lifespan(make_app())

    verify_license.assert_not_awaited()


def test_valid_license_is_verified_when_bypass_disabled(monkeypatch):
    settings = make_settings(
        app_env="development",
        license_skip=False,
        license_key="test-license-key",
    )
    license_result = {"valid": True, "plan": "Development"}
    verify_license = AsyncMock(return_value=license_result)

    monkeypatch.setattr(main, "get_settings", lambda: settings)
    monkeypatch.setattr(main, "lifespan", fake_database_lifespan)
    monkeypatch.setattr(main, "verify_license", verify_license)

    app = make_app()
    run_lifespan(app)

    verify_license.assert_awaited_once_with("test-license-key")
    assert app.state.license == license_result
