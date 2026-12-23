"use client";

import { useEffect, useState } from "react";

function nextNewYear(now: Date) {
  return new Date(now.getFullYear() + 1, 0, 1);
}

function useNow() {
  // Starts empty so the server and the visitor's clock never disagree.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** The coming year in huge numerals, half risen over the horizon. */
export function RisingYear({ fallbackYear }: { fallbackYear: number }) {
  const now = useNow();
  const year = now ? nextNewYear(now).getFullYear() : fallbackYear;
  return (
    <p
      aria-hidden
      className="pointer-events-none select-none overflow-hidden text-center font-semibold leading-[0.74] tracking-[-0.05em] text-[#ffe9bd]"
      style={{ fontSize: "clamp(8rem, 36vw, 32rem)", height: "0.5em" }}
    >
      {year}
    </p>
  );
}

/** "8 days until 2027", in the visitor's own time zone. */
export function Countdown() {
  const now = useNow();
  if (!now) return <span className="invisible">0 days until midnight</span>;

  const target = nextNewYear(now);
  const minutes = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);

  let left: string;
  if (days >= 2) left = `${days} days`;
  else if (minutes >= 120) left = `${days * 24 + hours} hours`;
  else if (minutes >= 2) left = `${minutes} minutes`;
  else left = "Moments";

  return (
    <span>
      {left} until {target.getFullYear()}
    </span>
  );
}
