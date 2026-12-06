"use client";

import { useEffect, useRef, useState } from "react";
import { Radio } from "lucide-react";
import { toast } from "sonner";

import { ackMessage, readLiveMessage, stopMessage, type LiveMessage } from "@/lib/ebay/live";
import { parseEbayPage, type PageDocument, type PageParseResult } from "@/lib/ebay/page";
import { buildEndedResult, buildPageUpdate, pageUpdateChangesCard } from "@/lib/consignment/page-update";

/** Fired for every page that arrives from the bookmark button. A screen that wants it (the add dialog) sets `detail.claimed`. */
export const EBAY_IMPORT_EVENT = "cardnest:ebay-import";
/** Fired after a followed page changed a card, so the screens showing cards can reload. */
export const CONSIGNMENT_CHANGED_EVENT = "cardnest:consignment-changed";

export type ImportedPage = Extract<PageParseResult, { ok: true }> & { capturedAt: Date | null };
export interface EbayImportDetail {
  page: ImportedPage;
  live: boolean;
  claimed: boolean;
}

const parseDom = (html: string) => new DOMParser().parseFromString(html, "text/html") as unknown as PageDocument;

interface Followed {
  code: string;
  at: Date;
}

// Receives what the "Lấy sang CardNest" bookmark button sends from the eBay tab that was opened from here, and (when the page
// belongs to a card already in Ký gửi) updates that card with the page's price, bids, end time and status. The button re-sends the
// listing about every minute while both tabs stay open, so the card follows the auction. Only pages from eBay's own origins are
// accepted. Nothing is requested from eBay by this app: the pages come from the owner's own browser.
export function EbayLiveBridge() {
  const [followed, setFollowed] = useState<Record<string, Followed>>({});
  // Pages are handled one at a time, in the order they arrive.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const told = useRef<Set<string>>(new Set());

  // The button sends a page about every minute; a listing that has been silent for a few minutes is no longer followed.
  useEffect(() => {
    const timer = setInterval(() => {
      setFollowed((prev) => {
        const fresh = Object.entries(prev).filter(([, f]) => Date.now() - f.at.getTime() < 150_000);
        return fresh.length === Object.keys(prev).length ? prev : Object.fromEntries(fresh);
      });
    }, 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handle = async (event: MessageEvent, msg: LiveMessage) => {
      const source = event.source as Window | null;
      const stop = (reason: string) => {
        try {
          source?.postMessage(stopMessage(reason), event.origin);
        } catch {
          /* the tab is gone */
        }
      };

      const parsed = parseEbayPage(msg.html, { parseDom, capturedAt: msg.capturedAt, url: msg.url });
      if (!parsed.ok) {
        stop(parsed.error);
        if (!told.current.has(parsed.kind)) {
          told.current.add(parsed.kind);
          toast.error(parsed.error);
        }
        return;
      }
      const page: ImportedPage = { ...parsed, capturedAt: msg.capturedAt };

      // A screen waiting for a page (the add dialog) takes it first.
      const detail: EbayImportDetail = { page, live: msg.live, claimed: false };
      window.dispatchEvent(new CustomEvent<EbayImportDetail>(EBAY_IMPORT_EVENT, { detail }));
      if (detail.claimed) {
        // One look is enough for filling the form: the button is told to stop so it does not keep polling for nothing.
        stop("CardNest đã nhận thông tin trang. Muốn theo dõi liên tục, hãy lưu thẻ rồi mở lại trang từ thẻ đó.");
        return;
      }

      if (!page.itemId) {
        stop("Không xác định được Item ID của trang này.");
        return;
      }
      const res = await fetch(`/api/consignment/ebay/check?itemId=${encodeURIComponent(page.itemId)}`);
      const found = res.ok ? ((await res.json()) as { existing: { id: string; code: string; listingStatus: string; endPriceAuto: boolean; endPrice: number | null; currency: string; currentPrice: number | null; bidCount: number | null; endsAt: string | null; seller: string | null } | null }).existing : null;
      if (!found) {
        stop(`Item ID ${page.itemId} chưa có trong Ký gửi của CardNest. Hãy thêm thẻ trước (Thêm thẻ ký gửi → Lấy từ trang eBay).`);
        if (!told.current.has(page.itemId)) {
          told.current.add(page.itemId);
          toast.info(`Trang eBay Item ID ${page.itemId} chưa có trong Ký gửi. Hãy thêm thẻ trước.`);
        }
        return;
      }
      const confirmed = found.listingStatus === "UNSOLD" || (found.listingStatus === "SOLD" && !found.endPriceAuto);
      if (confirmed) {
        stop(`Thẻ ${found.code} đã xác nhận kết quả đấu giá nên không cập nhật nữa.`);
        return;
      }

      // An ended page that shows the winning bid gives the real End price: it replaces the automatic one.
      const ended = buildEndedResult(page.listing, page.winningBid);
      if (found.endPriceAuto && !ended) {
        stop(page.listing.ended ? "Đấu giá đã kết thúc nhưng trang không ghi giá thắng dạng USD; CardNest giữ giá tự động, hãy xác nhận giá End thực tế." : "Thẻ đã kết thúc theo giờ trong CardNest nhưng trang eBay vẫn đang đấu giá. Hãy kiểm tra giờ kết thúc của thẻ.");
        return;
      }
      const body = ended ?? buildPageUpdate(page.listing);
      if (pageUpdateChangesCard(found, body)) {
        const patch = await fetch(`/api/consignment/items/${found.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        if (!patch.ok) {
          const err = (await patch.json().catch(() => null)) as { error?: string } | null;
          stop(err?.error ?? "CardNest không cập nhật được thẻ.");
          toast.error(err?.error ?? `Không cập nhật được thẻ ${found.code}.`);
          return;
        }
        window.dispatchEvent(new CustomEvent(CONSIGNMENT_CHANGED_EVENT, { detail: { cardId: found.id, itemId: page.itemId } }));
      }
      setFollowed((prev) => ({ ...prev, [page.itemId as string]: { code: found.code, at: new Date() } }));

      if (page.listing.ended) {
        stop(ended ? "Đấu giá đã kết thúc. CardNest đã ghi giá thắng từ trang eBay làm giá End." : "Đấu giá đã kết thúc. CardNest đã ghi trạng thái; hãy xác nhận giá End thực tế.");
        setFollowed((prev) => {
          const next = { ...prev };
          delete next[page.itemId as string];
          return next;
        });
        toast.success(ended ? `Đấu giá ${found.code} đã kết thúc: giá End ${page.winningBid} USD lấy từ trang eBay.` : `Đấu giá ${found.code} đã kết thúc. Vào thẻ để xác nhận giá End.`);
      }
    };

    const onMessage = (event: MessageEvent) => {
      const msg = readLiveMessage(event.data, event.origin);
      if (!msg) return;
      // Always answer, so the button knows CardNest is listening and does not fall back to the clipboard.
      try {
        (event.source as Window | null)?.postMessage(ackMessage(), event.origin);
      } catch {
        /* the tab is gone */
      }
      queue.current = queue.current.then(() => handle(event, msg)).catch(() => {});
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const entries = Object.values(followed);
  if (entries.length === 0) return null;
  const latest = entries.reduce((a, b) => (a.at > b.at ? a : b));
  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-xl border border-sky-500/40 bg-card/95 px-3 py-2 text-xs shadow-lg backdrop-blur"
    >
      <Radio className="h-3.5 w-3.5 shrink-0 animate-pulse text-sky-500" />
      <span>
        Đang theo dõi {entries.length} đấu giá eBay ({entries.map((e) => e.code).join(", ")}) · cập nhật lúc{" "}
        {new Intl.DateTimeFormat("vi-VN", { timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(latest.at)}
      </span>
    </div>
  );
}
