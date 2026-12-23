import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const hasEnvVars =
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Base address of the app, e.g. http://localhost:3000 */
export function siteUrl(fallbackOrigin: string) {
  return (process.env.NEXT_PUBLIC_SITE_URL || fallbackOrigin).replace(/\/+$/, "");
}
