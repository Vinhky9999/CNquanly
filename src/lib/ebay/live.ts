import { MAX_PAGE_CHARS } from "@/lib/ebay/page";
import { isEbayHost } from "@/lib/ebay/url";

// Messages between the eBay tab (the "Lấy sang CardNest" bookmark button) and the CardNest tab that opened it.
// The bookmark button sends the page it is looking at; CardNest answers with an acknowledgement, and can tell it to stop.

export interface LiveMessage {
  html: string;
  url: string | null;
  capturedAt: Date | null;
  /** true when the button is following the listing (it keeps sending), false for a single copy. */
  live: boolean;
}

/** A page message is accepted only from an eBay origin, with the expected shape and a sane size. */
export function readLiveMessage(data: unknown, origin: string): LiveMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;
  if (d.cardnest !== "ebay-page" || d.v !== 1 || typeof d.html !== "string" || d.html.length === 0 || d.html.length > MAX_PAGE_CHARS) return null;
  let host: string;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:") return null;
    host = parsed.hostname;
  } catch {
    return null;
  }
  if (!isEbayHost(host)) return null;
  const when = typeof d.capturedAt === "string" ? new Date(d.capturedAt) : null;
  return {
    html: d.html,
    url: typeof d.url === "string" ? d.url.slice(0, 1000) : null,
    capturedAt: when && !Number.isNaN(when.getTime()) ? when : null,
    live: d.live === true,
  };
}

export const ackMessage = () => ({ cardnest: "ebay-ack", v: 1 });
export const stopMessage = (reason: string) => ({ cardnest: "ebay-stop", v: 1, reason });
