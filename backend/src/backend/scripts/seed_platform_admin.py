
"""Create the first Rostera platform administrator."""

from getpass import getpass

import psycopg

from backend.config import get_settings
from backend.security import hash_password


def main() -> None:
    settings = get_settings()

    if not settings.licensing_database_url:
        raise RuntimeError("LICENSING_DATABASE_URL is not set")

    email = input("Platform admin email: ").strip().lower()

    if not email:
        print("Email cannot be empty.")
        return

    if "@" not in email or "." not in email.split("@")[-1]:
        print("Please enter a valid email address.")
        return

    password = getpass("Platform admin password: ")
    confirm_password = getpass("Confirm password: ")

    if len(password) < 12:
        print("Password must be at least 12 characters.")
        return

    if password != confirm_password:
        print("Passwords do not match.")
        return

    password_hash = hash_password(password)

    with psycopg.connect(settings.licensing_database_url) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT admin_id FROM platform_admins WHERE email = %s",
                (email,),
            )

            if cur.fetchone():
                print("An administrator with this email already exists.")
                return

            cur.execute(
                """
                INSERT INTO platform_admins (email, password_hash)
                VALUES (%s, %s)
                RETURNING admin_id
                """,
                (email, password_hash),
            )

            admin_id = cur.fetchone()[0]

    print(f"Platform administrator created successfully. ID: {admin_id}")


if __name__ == "__main__":
    main()
