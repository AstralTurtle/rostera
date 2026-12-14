import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Log in · Rostera",
};

// The three things Rostera does, each on one grid row with a filled cell.
const FEATURES = [
  { fill: "bg-mint", glyph: "4K", text: "A temporary code students type in" },
  { fill: "bg-yellow", glyph: "⌖", text: "A location check against the classroom" },
  { fill: "bg-pink", glyph: "✓", text: "A live list of who has checked in" },
];

// Everything here sits on the page grid: the content starts two cells below
// the header, the form card is 7 cells wide (8 on wide screens) and 8 cells
// tall, and the colored squares are exactly one cell each.
export default function LoginPage() {
  return (
    <div className="shell grid gap-16 pt-32 pb-16 xl:grid-cols-[8fr_1fr_8fr] xl:gap-0">
      <section className="hidden flex-col xl:flex">
        <p className="tag h-8">Rostera · Attendance</p>
        <h2 className="display mt-8 text-[64px] leading-[64px]">
          Attendance
          <br />
          in seconds.
        </h2>
        {/* Starts on a grid line: tag (32) + gap (32) + two heading lines
            (2 × 64) + margin (64) = 256px = 4 cells. */}
        <ul className="mt-16 flex flex-col">
          {FEATURES.map((f) => (
            <li key={f.text} className="flex h-16 items-center gap-5">
              <span
                aria-hidden
                className={`${f.fill} flex size-16 shrink-0 items-center justify-center border-2 border-foreground font-display text-xl font-black`}
              >
                {f.glyph}
              </span>
              <span className="text-lg">{f.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="relative mx-auto w-full max-w-[448px] xl:col-start-3 xl:max-w-none">
        {/* One-cell shapes tucked behind the card's corners, on the grid. */}
        <span
          aria-hidden
          className="absolute -top-16 -right-16 hidden size-16 rounded-full border-2 border-foreground bg-pink sm:block"
        />
        <span
          aria-hidden
          className="absolute -bottom-16 -left-16 hidden size-16 border-2 border-foreground bg-yellow sm:block"
        />

        <div className="card flex min-h-[512px] flex-col">
          <div className="card-bar h-12">
            <span>Sign in</span>
            <span>School account</span>
          </div>
          <div className="flex flex-1 flex-col gap-8 p-6 sm:p-8">
            <div className="flex flex-col gap-3">
              <h1 className="display text-5xl">Log in</h1>
              <p className="text-base">Use your school email and password.</p>
            </div>
            <LoginForm />
          </div>
        </div>
      </div>
    </div>
  );
}
