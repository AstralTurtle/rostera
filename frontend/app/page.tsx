import { Courses } from "./courses";
import { StudentCourses } from "./student-courses";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <h1 className="text-3xl font-bold">Courses</h1>
      <Courses />
      <StudentCourses />
    </div>
  );
}
