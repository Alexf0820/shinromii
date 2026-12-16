import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";

// Per-instance backoff only. Keep neither raw addresses nor credentials in the counters.
// Do not trust client supplied forwarding headers outside the hosting platform.
const salt = randomBytes(32);
const failed = new Map<string, {count: number; until: number}>();
const windowMs = 5 * 60_000;
const maximum = 1024;

export function loginAttempts(request: Request, now = Date.now()) {
  const ip = process.env.VERCEL === "1" && request.headers.get("x-vercel-forwarded-for")?.trim();
  if (!ip || !isIP(ip)) return null;
  const key = createHmac("sha256", salt).update(ip).digest("hex");
  for (const [id, entry] of failed) if (entry.until <= now) failed.delete(id);
  const state = failed.get(key) ?? {count:0, until:now + windowMs};
  return {
    blocked: state.count >= 5,
    success() { failed.delete(key); },
    failure() {
      if (!failed.has(key) && failed.size >= maximum) {
        const oldest = failed.keys().next().value;
        if (oldest) failed.delete(oldest);
      }
      state.count += 1;
      failed.set(key, state);
    },
  };
}
