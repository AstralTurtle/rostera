"""Turn the analytics views on or off from the license (#11).

The Tableau dashboard is a paid add-on. The licensing service lists the
active subscription's add-on categories in its verify response; when
"analytics" is there, the analytics_reader role may use the `analytics`
schema, and otherwise it may not. Migration 000002 grants SELECT on the
views but not USAGE on the schema, so access stays off until this runs.

The license is checked when the API starts, so a change to the add-on takes
effect on the next restart.
"""

from typing import Any

import psycopg

ANALYTICS_ADD_ON = "analytics"


def analytics_enabled(license_result: dict[str, Any]) -> bool:
    """Whether the verified license includes the analytics add-on."""
    add_ons = license_result.get("add_ons") or []
    return bool(license_result.get("valid")) and ANALYTICS_ADD_ON in add_ons


def sync_analytics_access(conn: psycopg.Connection[Any], enabled: bool) -> None:
    """Let analytics_reader read the analytics views, or stop it."""
    if enabled:
        conn.execute("GRANT USAGE ON SCHEMA analytics TO analytics_reader")
    else:
        conn.execute("REVOKE USAGE ON SCHEMA analytics FROM analytics_reader")
