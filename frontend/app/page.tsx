import { TodaysCourses } from "./todays-courses";

// Faculty home. The student half ("Your classes") is built in #6.
export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <h1 className="text-3xl font-bold">Today&apos;s courses</h1>
      <TodaysCourses />
    </div>
  );
}
