import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { Reveal } from "./reveal";
import { HomeLogoLink, Replayable } from "./landing-replay";

// Rostera's public landing page (the Lovable design), for schools deciding
// whether to buy it. It lives on the licensing site, whose Caddyfile sends
// "/" here, and "Sign in" goes to the licensing admin login. School sites
// redirect /welcome away, so their users never see it.
//
// Its look (outlines, hard shadows, the 64px page grid) is scoped to this
// page: see `.landing` in globals.css and ./layout.tsx. The rest of the app
// keeps its own styles.
//
// Layout follows the page grid: everything sits in `.shell`, an odd number of
// 64px cells wide, so the outer edges of every row land on grid lines. Card
// rows go side by side from tablet width; on wide screens the gutter is one
// cell, so the inner edges line up too.
//
// Animations: the hero fades up in sequence, the code tiles and check-in
// squares follow, and the service cards fade up as they scroll into view.

const SIGN_IN = "/admin/login";

const delay = (ms: number) => ({ animationDelay: `${ms}ms` }) as CSSProperties;

export default function Landing() {
  return (
    <div className="flex flex-1 flex-col">
      <Header />
      {/* Remounted by either Rostera logo to play the animations again. */}
      <Replayable>
        <Hero />
        <HowItWorks />
        <Services />
        <Plans />
        <Cta />
      </Replayable>
      <Footer />
    </div>
  );
}

function SectionTitle({ tag, children }: { tag: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="tag h-8">{tag}</p>
      <h2 className="display max-w-[900px] text-4xl leading-tight md:text-5xl lg:text-6xl">
        {children}
      </h2>
    </div>
  );
}

function Header() {
  const links = [
    { label: "Product", href: "#product" },
    { label: "Services", href: "#services" },
  ];
  return (
    <header className="sticky top-0 z-20 h-16 bg-background shadow-[0_1px_0_0_var(--foreground)]">
      <div className="shell flex h-full items-center justify-between gap-6">
        <HomeLogoLink />
        <div className="flex items-center gap-5 sm:gap-8">
          <nav className="flex items-center gap-5 sm:gap-8">
            {links.map((link) => (
              <a key={link.href} href={link.href} className="hidden text-lg font-medium hover:opacity-70 sm:inline">
                {link.label}
              </a>
            ))}
          </nav>
          <Link href={SIGN_IN} className="btn btn-dark">
            Sign in
          </Link>
        </div>
      </div>
    </header>
  );
}

const CODE = ["9", "F", "D", "9", "J", "5"];
// 30 squares make two full rows of 15 in the 7-cell card.
const CLASS_SIZE = 30;
const CHECKED_IN = 23;

function Hero() {
  return (
    <section className="grid-bg overflow-hidden border-b border-foreground">
      {/* Copy 9 cells, gutter 1, card 7 = the 17-cell shell on wide screens. */}
      <div className="shell grid items-center gap-16 py-32 xl:grid-cols-[576px_448px] xl:justify-between">
        <div className="flex min-w-0 flex-col gap-8">
          <h1 className="display rise text-[44px] sm:text-[60px] md:text-[72px]" style={delay(200)}>
            Attendance
            <br />
            in seconds.
          </h1>
          <p className="rise max-w-[460px] text-xl lg:text-2xl" style={delay(300)}>
            Codes, location check, live reports.
          </p>
          <div className="rise flex flex-col gap-4 pt-2 sm:flex-row" style={delay(400)}>
            <Link href={SIGN_IN} className="btn btn-primary btn-lg h-14 px-10 lg:h-16">
              Sign in
            </Link>
            <a href="#plans" className="btn btn-lg h-14 px-10 lg:h-16">
              See plans
            </a>
          </div>
        </div>

        {/* Live session preview: 7 cells wide, with one-cell shapes behind its corners. */}
        <div className="rise relative w-full max-w-[448px]" style={delay(500)}>
          <span
            aria-hidden
            className="absolute -top-16 -right-16 hidden size-16 rounded-full border border-foreground bg-pink sm:block"
          />
          <span
            aria-hidden
            className="absolute -bottom-16 -left-16 hidden size-16 border border-foreground bg-yellow sm:block"
          />
          <div aria-hidden className="relative border-2 border-foreground bg-background shadow-[8px_8px_0_0_var(--foreground)]">
            <div className="card-bar">
              <span>Session · Open</span>
              <span className="flex items-center gap-2 normal-case">
                <span className="live-dot" />
                Live
              </span>
            </div>
            <div className="flex flex-col gap-6 p-5 sm:p-7">
              <div className="flex items-stretch gap-3">
                <div className="grid min-w-0 flex-1 grid-cols-6 gap-1.5">
                  {CODE.map((ch, i) => (
                    <span
                      key={i}
                      className="rise-sm flex aspect-[3/4] items-center justify-center border-2 border-foreground bg-mint font-display text-2xl font-black sm:text-3xl"
                      style={delay(700 + i * 100)}
                    >
                      {ch}
                    </span>
                  ))}
                </div>
                <div className="flex flex-col items-center justify-center bg-foreground px-3 text-background">
                  <span className="font-mono text-[10px] uppercase opacity-70">Closes in</span>
                  <span className="font-mono text-xl font-bold">0:30</span>
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <p>
                  Checked in <span className="font-bold">{CHECKED_IN} / {CLASS_SIZE}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: CLASS_SIZE }, (_, i) => (
                    <span
                      key={i}
                      className={`pop size-5 border border-foreground ${i < CHECKED_IN ? "bg-mint" : "bg-background"}`}
                      style={delay(1100 + i * 30)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// Lucide icon paths (ISC license), drawn inline to avoid a dependency.
const ICONS = {
  userPlus: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6M22 11h-6" />
    </>
  ),
  cap: (
    <>
      <path d="M22 10 12 5 2 10l10 5 10-5Z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5M22 10v6" />
    </>
  ),
  cloud: <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />,
  chart: <path d="M3 3v18h18M18 17V9M13 17V5M8 17v-3" />,
};

function Icon({ name, fill }: { name: keyof typeof ICONS; fill: string }) {
  return (
    <span className={`${fill} flex size-14 shrink-0 items-center justify-center rounded-full border border-foreground`}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {ICONS[name]}
      </svg>
    </span>
  );
}

const SERVICES = [
  {
    icon: "userPlus",
    fill: "bg-pink",
    title: "Account & course setup",
    text: "An admin creates your users and courses, with CSV bulk import of students and classes.",
    price: "$49",
    period: "one-time",
  },
  {
    icon: "cap",
    fill: "bg-yellow",
    title: "Faculty onboarding & training",
    text: "Quick-start guides for faculty and students.",
    price: "$79",
    period: "one-time",
  },
  {
    icon: "cloud",
    fill: "bg-mint",
    title: "Managed hosting",
    text: "Docker cloud deployment, updates, database backups, monitoring and support.",
    price: "$80",
    period: "/ year",
  },
] as const;

function Services() {
  return (
    <section id="services" className="scroll-mt-16 bg-background py-32">
      <div className="shell flex flex-col gap-16">
        <SectionTitle tag="Services">Paid add-ons, delivered by people</SectionTitle>

        <div className="grid gap-6 md:grid-cols-3 lg:gap-8 xl:gap-16">
          {SERVICES.map((s, i) => (
            <Reveal as="article" key={s.title} delay={i * 100} className="card flex flex-col gap-6 p-6 lg:p-8">
              <Icon name={s.icon} fill={s.fill} />
              <div className="flex flex-grow flex-col gap-3">
                <h3 className="font-display text-2xl font-black lg:text-3xl">{s.title}</h3>
                <p className="text-lg leading-7">{s.text}</p>
              </div>
              <p className="flex items-baseline gap-2 border-t-2 border-foreground pt-4">
                <span className="font-display text-4xl font-black">{s.price}</span>
                <span className="font-mono text-sm whitespace-nowrap uppercase">{s.period}</span>
              </p>
            </Reveal>
          ))}
        </div>

        <div className="card flex flex-col gap-6 bg-orange p-6 md:flex-row md:items-center lg:p-8">
          <Icon name="chart" fill="bg-background" />
          <div className="flex flex-grow flex-col gap-2">
            <h3 className="font-display text-2xl font-black lg:text-3xl">Advanced Analytics</h3>
            <p className="text-lg leading-7">The Tableau attendance dashboard.</p>
          </div>
          <p className="flex shrink-0 items-baseline gap-2">
            <span className="font-display text-4xl font-black">$99</span>
            <span className="font-mono text-sm whitespace-nowrap uppercase">/ year</span>
          </p>
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  { title: "Start a session", text: "The professor picks a class and starts a session." },
  { title: "Show the code", text: "A short, temporary code shows on screen." },
  {
    title: "Students check in",
    text: "Students sign in and type the code. Each check-in is verified against the classroom's location, and the professor sees who's checked in live.",
  },
  {
    title: "Close and download",
    text: "Closing the session marks everyone else absent, and the attendance downloads as a CSV file.",
  },
];

function HowItWorks() {
  return (
    <section id="product" className="grid-bg scroll-mt-16 border-b border-foreground py-32">
      <div className="shell flex flex-col gap-16">
        <SectionTitle tag="Product">Class attendance with a temporary code</SectionTitle>

        <ol className="grid gap-0.5 border-2 border-foreground bg-foreground sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex flex-col gap-5 bg-background p-6 lg:p-8">
              <span className="font-display text-6xl leading-none font-black">{i + 1}</span>
              <div className="flex flex-col gap-2">
                <h3 className="font-display text-xl font-black lg:text-2xl">{step.title}</h3>
                <p className="text-base leading-7 lg:text-lg">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const PLANS = [
  { name: "Development", price: "$0", priced: "Priced per faculty", instances: 5, fill: "bg-background" },
  { name: "Standard", price: "$499", priced: "Priced per faculty", instances: 25, fill: "bg-pink" },
  { name: "Enterprise", price: "$1,499", priced: "Priced per class", instances: 100, fill: "bg-background" },
];

function Plans() {
  return (
    <section id="plans" className="scroll-mt-16 bg-background py-32">
      <div className="shell flex flex-col gap-16">
        <SectionTitle tag="Plans">Plans for your school</SectionTitle>

        <div className="grid gap-6 md:grid-cols-3 lg:gap-8 xl:gap-16">
          {PLANS.map((plan) => (
            <article
              key={plan.name}
              className={`${plan.fill} flex flex-col gap-6 border-2 border-foreground p-6 shadow-[8px_8px_0_0_var(--foreground)]`}
            >
              <h3 className="font-display text-2xl font-black lg:text-3xl">{plan.name}</h3>
              <p className="flex items-baseline gap-2">
                <span className="font-display text-5xl font-black md:text-4xl xl:text-5xl">{plan.price}</span>
                <span className="font-mono text-sm whitespace-nowrap uppercase">/ year</span>
              </p>
              <ul className="flex flex-col gap-2 border-t-2 border-foreground pt-5 text-lg">
                <li>{plan.priced}</li>
                <li>Up to {plan.instances} instances</li>
              </ul>
              <Link href={SIGN_IN} className="btn btn-dark btn-lg mt-auto h-14">
                Sign in
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Cta() {
  return (
    <section className="border-y border-foreground bg-orange py-32">
      <div className="shell flex flex-col items-center gap-10 text-center">
        <h2 className="display max-w-[820px] text-4xl text-balance sm:text-5xl lg:text-7xl">
          Your next class starts with a code
        </h2>
        <Link href={SIGN_IN} className="btn btn-dark btn-lg h-14 px-12 lg:h-16">
          Sign in
        </Link>
      </div>
    </section>
  );
}

function Footer() {
  const links = [
    { label: "Product", href: "#product" },
    { label: "Services", href: "#services" },
    { label: "Plans", href: "#plans" },
  ];
  return (
    <footer className="bg-foreground py-16 text-background">
      <div className="shell flex flex-col gap-10">
        <div className="flex flex-col justify-between gap-8 sm:flex-row">
          <div className="flex max-w-[320px] flex-col gap-4">
            <HomeLogoLink />
            <p className="opacity-75">Attendance in seconds.</p>
          </div>
          <nav className="flex flex-wrap gap-x-8 gap-y-3">
            {links.map((link) => (
              <a key={link.href} href={link.href} className="opacity-75 hover:opacity-100">
                {link.label}
              </a>
            ))}
            <Link href={SIGN_IN} className="opacity-75 hover:opacity-100">
              Sign in
            </Link>
          </nav>
        </div>
        <p className="border-t border-background/20 pt-6 text-sm opacity-60">
          © 2026 Rostera. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
