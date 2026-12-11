"""Whether the license turns analytics on (#11). No database needed."""
from backend.services.analytics_access import analytics_enabled


def test_enabled_with_analytics_add_on():
    assert analytics_enabled({"valid": True, "add_ons": ["analytics", "hosting"]})


def test_disabled_without_analytics_add_on():
    assert not analytics_enabled({"valid": True, "add_ons": ["hosting"]})


def test_disabled_when_add_ons_missing():
    # An older licensing service that doesn't send add_ons.
    assert not analytics_enabled({"valid": True})


def test_disabled_when_license_invalid():
    assert not analytics_enabled({"valid": False, "add_ons": ["analytics"]})
