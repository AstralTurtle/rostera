import type { Metadata } from "next";
import { Courses } from "../courses";
import { StudentCourses } from "../student-courses";

export const metadata: Metadata = {
  title: "Courses · Rostera",
};

// Home after login, for everyone: the classes you teach (instructor or TA),
// then the classes you take. Each half hides itself when it has nothing to
// show, so a student only sees their classes and a professor only theirs.
// Title block is two grid cells tall, so the course cards start on a line.
export default function Home() {
  return (
    <div className="shell flex flex-col gap-16 pt-16 pb-32">
      <div className="flex h-32 flex-col justify-end">
        <h1 className="display text-5xl sm:text-6xl">Courses</h1>
      </div>
      <Courses />
      <StudentCourses />
    </div>
  );
}
