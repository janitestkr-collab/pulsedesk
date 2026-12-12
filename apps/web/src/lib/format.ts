import { ApiError } from "./api";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const usd = (amount: number) => currency.format(amount);
export const clock = (seconds: number) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");

export function friendlyError(error: unknown) {
  if (!(error instanceof ApiError)) return "Something interrupted this step. Check your connection and try again.";
  if (error.code === "HOLD_EXPIRED") return "Time’s up. Cancel the reservation to release your deposit.";
  if (error.status === 404) return "This room is no longer available. Return to the experts to start again.";
  if (error.status === 402) return "There’s too little left in the demo budget. End this session or choose a lower rate.";
  if (error.status === 409) return "The room changed. Check your total before continuing.";
  return "We couldn’t confirm that step. Check your connection and try again.";
}

export function requestedExpert(): string | null {
  const ids = new URLSearchParams(location.search).getAll("expert");
  if (!ids.length) return null;
  return ids.length === 1 && /^[a-z0-9-]{1,64}$/.test(ids[0]) ? ids[0] : "";
}

export function expertLink(id: string) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("expert", id);
  return url.href;
}
