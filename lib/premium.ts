import type { Profile } from "./types";

export const PREMIUM_PRICE = 5000; // IDR per month
export const TRIAL_DAYS = 14;
const DAY = 86400000;

export type Plan = { premium: boolean; status: "demo" | "trial" | "active" | "expired"; until: Date | null; daysLeft: number };

export function planOf(profile: Profile | null, demo: boolean, now = new Date()): Plan {
  if (demo) return { premium: true, status: "demo", until: null, daysLeft: 0 };
  if (!profile) return { premium: false, status: "expired", until: null, daysLeft: 0 };
  const paid = profile.premium_until ? new Date(profile.premium_until) : null;
  if (paid && paid > now) return { premium: true, status: "active", until: paid, daysLeft: Math.ceil((paid.getTime() - now.getTime()) / DAY) };
  const created = profile.created_at ? new Date(profile.created_at) : now;
  const trialEnd = new Date(created.getTime() + TRIAL_DAYS * DAY);
  if (trialEnd > now) return { premium: true, status: "trial", until: trialEnd, daysLeft: Math.ceil((trialEnd.getTime() - now.getTime()) / DAY) };
  return { premium: false, status: "expired", until: paid, daysLeft: 0 };
}
