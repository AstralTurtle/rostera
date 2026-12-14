from datetime import date
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from licensing.main import LicenseVerificationRequest, verify_license


class FakeCursor:
    def __init__(self, result):
        self.result = result
        self.query = None
        self.params = None

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def execute(self, query, params):
        self.query = query
        self.params = params

    def fetchone(self):
        return self.result


class FakeConnection:
    def __init__(self, result):
        self.fake_cursor = FakeCursor(result)

    def cursor(self):
        return self.fake_cursor


@pytest.fixture
def mock_settings(monkeypatch):
    monkeypatch.setattr(
        "licensing.main.get_settings",
        lambda: SimpleNamespace(service_auth_token="test-token"),
    )


def test_valid_license_with_active_subscription(mock_settings):
    conn = FakeConnection({
        "institution_id": 1,
        "institution_name": "Test College",
        "subscription_id": 10,
        "subscription_status": "active",
        "start_date": date(2026, 1, 1),
        "end_date": date(2027, 1, 1),
        "plan_name": "Standard",
        "max_instances": 5,
    })

    result = verify_license(
        LicenseVerificationRequest(license_key="valid-key"),
        conn,
        authorization="Bearer test-token",
    )

    assert result["valid"] is True
    assert result["institution_name"] == "Test College"
    assert result["plan_name"] == "Standard"


def test_license_not_found(mock_settings):
    conn = FakeConnection(None)

    result = verify_license(
        LicenseVerificationRequest(license_key="unknown-key"),
        conn,
        authorization="Bearer test-token",
    )

    assert result["valid"] is False
    assert result["reason"] == "license_not_found"


def test_license_without_active_subscription(mock_settings):
    conn = FakeConnection({
        "institution_id": 1,
        "institution_name": "Test College",
        "subscription_id": None,
        "subscription_status": None,
        "start_date": None,
        "end_date": None,
        "plan_name": None,
        "max_instances": None,
    })

    result = verify_license(
        LicenseVerificationRequest(license_key="inactive-key"),
        conn,
        authorization="Bearer test-token",
    )

    assert result["valid"] is False
    assert result["reason"] == "no_active_subscription"


def test_invalid_service_token(mock_settings):
    conn = FakeConnection(None)

    with pytest.raises(HTTPException) as exc:
        verify_license(
            LicenseVerificationRequest(license_key="valid-key"),
            conn,
            authorization="Bearer wrong-token",
        )

    assert exc.value.status_code == 401


def test_add_ons_are_returned_for_active_subscription(mock_settings):
    conn = FakeConnection({
        "institution_id": 1,
        "institution_name": "Test College",
        "subscription_id": 10,
        "subscription_status": "active",
        "start_date": date(2026, 1, 1),
        "end_date": date(2027, 1, 1),
        "plan_name": "Standard",
        "max_instances": 5,
        "add_ons": ["analytics", "hosting"],
    })

    result = verify_license(
        LicenseVerificationRequest(license_key="valid-key"),
        conn,
        authorization="Bearer test-token",
    )

    assert result["add_ons"] == ["analytics", "hosting"]


def test_no_add_ons_without_active_subscription(mock_settings):
    conn = FakeConnection({
        "institution_id": 1,
        "institution_name": "Test College",
        "subscription_id": None,
        "subscription_status": None,
        "start_date": None,
        "end_date": None,
        "plan_name": None,
        "max_instances": None,
        "add_ons": [],
    })

    result = verify_license(
        LicenseVerificationRequest(license_key="inactive-key"),
        conn,
        authorization="Bearer test-token",
    )

    assert result["add_ons"] == []
