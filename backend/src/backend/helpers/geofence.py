"""Geofence check for check-ins (#7).

A check-in is never rejected for its location. geofence_flag() returns the
flag_reason to save with a 'flagged' attendance row, or None for 'present'.
The check-in route (#6) calls it with the student's position.
"""
from math import asin, cos, radians, sin, sqrt

from backend.config import get_settings
from backend.helpers.locations import Location, get_session_location

EARTH_RADIUS_M = 6_371_000.0

# GPS accuracy (the radius the device is ~68% sure of) from both devices is
# added to the geofence radius, so a poor fix indoors doesn't flag a student
# who is in the room. Capped so a wild reading can't open the fence up.
MAX_ACCURACY_SLACK_M = 100.0

# The flag_reason values. The live view and CSV export show these.
OUTSIDE_GEOFENCE = "outside_geofence"
STUDENT_LOCATION_UNAVAILABLE = "student_location_unavailable"
INSTRUCTOR_LOCATION_UNAVAILABLE = "instructor_location_unavailable"


def distance_m(a: Location, b: Location) -> float:
    """Great-circle (haversine) distance between two points, in meters."""
    lat1, lat2 = radians(a.latitude), radians(b.latitude)
    dlat = lat2 - lat1
    dlon = radians(b.longitude - a.longitude)
    h = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 2 * EARTH_RADIUS_M * asin(sqrt(min(1.0, h)))


def geofence_flag(session_id: str, student: Location | None) -> str | None:
    """Why a check-in should be flagged, or None if it's inside the geofence.

    `student` is None when the browser couldn't give a position (denied,
    timed out, unsupported).
    """
    instructor = get_session_location(session_id)
    if instructor is None:
        return INSTRUCTOR_LOCATION_UNAVAILABLE
    if student is None:
        return STUDENT_LOCATION_UNAVAILABLE

    slack = min(
        (instructor.accuracy or 0.0) + (student.accuracy or 0.0),
        MAX_ACCURACY_SLACK_M,
    )
    allowed = get_settings().geofence_radius_m + slack
    if distance_m(instructor, student) > allowed:
        return OUTSIDE_GEOFENCE
    return None
