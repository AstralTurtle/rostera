"""Geofence distance and flag reasons (#7). No database needed."""
import pytest

from backend.helpers.geofence import (
    INSTRUCTOR_LOCATION_UNAVAILABLE,
    MAX_ACCURACY_SLACK_M,
    OUTSIDE_GEOFENCE,
    STUDENT_LOCATION_UNAVAILABLE,
    distance_m,
    geofence_flag,
)
from backend.helpers.locations import (
    Location,
    close_session_state,
    set_session_location,
)

ROOM = Location(40.8200, -73.9493)
# One degree of latitude is ~111,195 m, so this many degrees is ~1 m.
ONE_METER = 1 / 111_195


def north(of: Location, meters: float, accuracy: float | None = None) -> Location:
    return Location(of.latitude + meters * ONE_METER, of.longitude, accuracy)


@pytest.fixture
def session(monkeypatch):
    monkeypatch.setenv("GEOFENCE_RADIUS_M", "100")
    set_session_location("g", ROOM)
    yield "g"
    close_session_state("g")


def test_distance_one_degree_latitude():
    assert distance_m(Location(0, 0), Location(1, 0)) == pytest.approx(111_195, rel=1e-4)


def test_distance_same_point_is_zero():
    assert distance_m(ROOM, ROOM) == 0


def test_distance_across_town():
    # Roughly CCNY to Times Square: about 7.5 km.
    times_square = Location(40.7580, -73.9855)
    assert distance_m(ROOM, times_square) == pytest.approx(7_540, rel=0.01)


def test_inside_radius_is_not_flagged(session):
    assert geofence_flag(session, north(ROOM, 60)) is None


def test_outside_radius_is_flagged(session):
    assert geofence_flag(session, north(ROOM, 150)) == OUTSIDE_GEOFENCE


def test_accuracy_widens_the_fence(session):
    # 150 m away, but a 60 m accuracy circle could put the student at 90 m.
    assert geofence_flag(session, north(ROOM, 150, accuracy=60)) is None


def test_accuracy_slack_is_capped(session):
    far = 100 + MAX_ACCURACY_SLACK_M + 20
    assert geofence_flag(session, north(ROOM, far, accuracy=5_000)) == OUTSIDE_GEOFENCE


def test_radius_comes_from_settings(session, monkeypatch):
    monkeypatch.setenv("GEOFENCE_RADIUS_M", "200")
    assert geofence_flag(session, north(ROOM, 150)) is None


def test_no_student_location(session):
    assert geofence_flag(session, None) == STUDENT_LOCATION_UNAVAILABLE


def test_no_instructor_location():
    assert geofence_flag("none", north(ROOM, 10)) == INSTRUCTOR_LOCATION_UNAVAILABLE
    assert geofence_flag("none", None) == INSTRUCTOR_LOCATION_UNAVAILABLE
