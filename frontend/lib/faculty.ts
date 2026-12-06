// Types and small helpers shared by the faculty pages.

export type Role = "instructor" | "ta" | "student";

/** One row of GET /faculty/classes. */
export type FacultyClass = {
  class_id: number;
  class_name: string;
  section: string;
  role: Role;
  open_session_id: number | null;
};

/** GET /auth/me: the user and their role in each class they belong to. */
export type Me = {
  user_id: number;
  full_name: string;
  email: string;
  enrollments: {
    class_id: number;
    class_name: string;
    section: string;
    role: Role;
  }[];
};

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** "CSC 336 Database Systems" -> code "CSC 336", title "Database Systems". */
export function splitName(name: string): { code: string | null; title: string } {
  const m = name.match(/^([A-Za-z]{2,5}\s?\d{2,4}[A-Za-z]?)\s+(.+)$/);
  return m ? { code: m[1], title: m[2] } : { code: null, title: name };
}
