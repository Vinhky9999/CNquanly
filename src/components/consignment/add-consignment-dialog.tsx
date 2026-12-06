"use client";

import { useCallback, useEffect, useState } from "react";
import { Info, Link2, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { fromLocalInput, formatDateTime, STATUS_LABEL } from "@/components/consignment/format";
import { ImageGallery } from "@/components/consignment/image-gallery";
import { filesToDataUrls } from "@/components/consignment/image-tools";
import { parseEbayUrl } from "@/lib/ebay/url";
import type { ConsignmentItemDTO, ListingStatus } from "@/lib/consignment/types";

interface Draft {
  title: string;
  subject: string;
  setName: string;
  year: string;
  cardNumber: string;
  cardType: string;
  rarity: string;
  gradingCompany: string;
  grade: string;
  certNumber: string;
  condition: string;
  description: string;
  notes: string;
  seller: string;
  currency: string;
  currentPrice: string;
  bidCount: string;
  endsAt: string; // datetime-local
  listingStatus: ListingStatus;
  endPrice: string;
}

const EMPTY: Draft = {
  title: "", subject: "", setName: "", year: "", cardNumber: "", cardType: "", rarity: "", gradingCompany: "", grade: "", certNumber: "",
  condition: "", description: "", notes: "", seller: "", currency: "USD", currentPrice: "", bidCount: "", endsAt: "", listingStatus: "ACTIVE", endPrice: "",
};


interface OrderOption {
  id: string;
  code: string;
  customerName: string;
  cards: number;
}

const NEW_ORDER = "__new";
const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  // The label wraps the control, so clicking the text focuses it and screen readers announce it.
  return (
    <label className={className ? `block space-y-1.5 ${className}` : "block space-y-1.5"}>
      <span className="block text-xs font-medium leading-none">{label}</span>
      {children}
    </label>
  );
}

// "Thêm thẻ ký gửi": the card is typed in by hand and its photos are uploaded from the device. The eBay link is optional and only
// saved as a reference (nothing is read from eBay). Nothing is saved before "Lưu ký gửi".
export function AddConsignmentDialog({ onCreated }: { onCreated?: (item: ConsignmentItemDTO) => void }) {
  const [open, setOpen] = useState(false);

  const [orders, setOrders] = useState<OrderOption[]>([]);
  const [orderCode, setOrderCode] = useState(NEW_ORDER);
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");

  const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [uploads, setUploads] = useState<string[]>([]);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [keepAdding, setKeepAdding] = useState(false);

  const set = (changes: Partial<Draft>) => setDraft((d) => ({ ...d, ...changes }));

  const loadOrders = useCallback(() => {
    fetch("/api/consignment/orders")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setOrders(j.orders ?? []))
      .catch(() => {});
  }, []);

  const resetCard = useCallback(() => {
    setUrl("");
    setDraft(EMPTY);
    setUploads([]);
  }, []);

  useEffect(() => {
    if (!open) return;
    resetCard();
    setOrderCode(NEW_ORDER);
    setCustomerName("");
    setCustomerContact("");
    setKeepAdding(false);
    loadOrders();
  }, [open, resetCard, loadOrders]);

  const chosenOrder = orders.find((o) => o.code === orderCode);

  async function pickFiles(files: FileList) {
    setProcessing(true);
    try {
      const { urls, errors } = await filesToDataUrls(files);
      errors.forEach((e) => toast.error(e));
      if (urls.length) setUploads((prev) => [...prev, ...urls].slice(0, 12));
    } finally {
      setProcessing(false);
    }
  }

  async function save() {
    if (!draft.title.trim()) {
      toast.error("Nhập tên sản phẩm.");
      return;
    }
    if (orderCode === NEW_ORDER && !customerName.trim()) {
      toast.error("Nhập tên khách hàng (hoặc chọn một đơn ký gửi có sẵn).");
      return;
    }
    if (draft.listingStatus === "SOLD" && !(Number(draft.endPrice) > 0)) {
      toast.error("Đã bán thì phải nhập giá End.");
      return;
    }
    if (draft.currentPrice.trim() && !/^[A-Za-z]{3}$/.test(draft.currency.trim())) {
      toast.error("Nhập loại tiền của giá (3 chữ cái, ví dụ USD).");
      return;
    }
    // The link is optional; when given it must be a real eBay item link (its Item ID is saved so the same card is not added twice).
    const typed = url.trim() ? parseEbayUrl(url) : null;
    if (typed && !typed.ok) {
      toast.error(typed.error);
      return;
    }
    setSaving(true);
    try {
      const body = {
        orderCode: orderCode === NEW_ORDER ? null : orderCode,
        customerName: orderCode === NEW_ORDER ? customerName : null,
        customerContact: orderCode === NEW_ORDER ? customerContact : null,
        ebayUrl: typed?.ok ? typed.value.url : null,
        ebayMarketplace: typed?.ok ? typed.value.marketplace : null,
        dataSource: "MANUAL",
        title: draft.title,
        subject: draft.subject, setName: draft.setName, year: draft.year, cardNumber: draft.cardNumber, cardType: draft.cardType, rarity: draft.rarity,
        gradingCompany: draft.gradingCompany, grade: draft.grade, certNumber: draft.certNumber, condition: draft.condition,
        description: draft.description, notes: draft.notes, seller: draft.seller, currency: draft.currency || "USD",
        currentPrice: draft.currentPrice, bidCount: draft.bidCount, endsAt: fromLocalInput(draft.endsAt),
        listingStatus: draft.listingStatus, endPrice: draft.listingStatus === "SOLD" ? draft.endPrice : null,
        imageUrls: [], uploads,
      };
      const res = await fetch("/api/consignment/items", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Không lưu được thẻ ký gửi.");
      const item = json.item as ConsignmentItemDTO;
      toast.success(`Đã lưu ${item.code}`);
      onCreated?.(item);
      if (keepAdding) {
        // Next card of the same customer: stay in the same order.
        resetCard();
        setOrderCode(item.order.code);
        loadOrders();
      } else {
        setOpen(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không lưu được thẻ ký gửi.");
    } finally {
      setSaving(false);
    }
  }

  const galleryImages = uploads.map((src, i) => ({ id: `u${i}`, src, label: "Ảnh tải lên" }));
  const removeImage = (id: string) => setUploads((prev) => prev.filter((_, i) => i !== Number(id.slice(1))));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-10 rounded-xl bg-brand-gradient px-4 text-white shadow-md shadow-primary/25 hover:opacity-95">
          <Plus className="h-4 w-4" />
          Thêm thẻ ký gửi
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Thêm thẻ ký gửi</DialogTitle>
          <DialogDescription>Nhập thông tin thẻ và tải ảnh lên từ thiết bị. Link eBay là tuỳ chọn, chỉ để lưu tham khảo.</DialogDescription>
        </DialogHeader>

        {/* Customer / order */}
        <section className="grid gap-3 rounded-2xl border border-border/60 bg-card/40 p-3 sm:grid-cols-3" aria-label="Khách hàng và đơn ký gửi">
          <Field label="Đơn ký gửi">
            <Select value={orderCode} onValueChange={setOrderCode}>
              <SelectTrigger aria-label="Chọn đơn ký gửi">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NEW_ORDER}>Đơn mới (khách mới hoặc khách cũ)</SelectItem>
                {orders.map((o) => (
                  <SelectItem key={o.id} value={o.code}>
                    {o.code} · {o.customerName} ({o.cards} thẻ)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {orderCode === NEW_ORDER ? (
            <>
              <Field label="Tên khách hàng">
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nguyễn Văn A" maxLength={120} />
              </Field>
              <Field label="Liên hệ (SĐT / Zalo / FB)">
                <Input value={customerContact} onChange={(e) => setCustomerContact(e.target.value)} maxLength={160} />
              </Field>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2">
              <Info className="h-4 w-4 shrink-0" />
              Thẻ mới sẽ thêm vào đơn <span className="font-semibold text-foreground">{chosenOrder?.code}</span> của khách <span className="font-semibold text-foreground">{chosenOrder?.customerName}</span>, có mã riêng.
            </p>
          )}
        </section>

        <section className="space-y-2" aria-label="Link eBay">
          <Label className="flex items-center gap-1.5 text-xs">
            <Link2 className="h-3.5 w-3.5" />
            Link sản phẩm eBay (tuỳ chọn)
          </Label>
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.ebay.com/itm/123456789012" aria-label="Link eBay" />
        </section>

        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Hình ảnh ({galleryImages.length})</p>
            <ImageGallery images={galleryImages} alt={draft.title || "Ảnh thẻ"} onDelete={removeImage} onPickFiles={pickFiles} busy={processing} />
            <p className="text-[11px] text-muted-foreground">Ảnh tải lên được thu nhỏ trước khi lưu.</p>
          </div>

          <div className="space-y-4">
              <Field label="Tên sản phẩm (Title)">
                <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} maxLength={300} required />
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Tên Pokémon / Vận động viên / Nhân vật"><Input value={draft.subject} onChange={(e) => set({ subject: e.target.value })} /></Field>
                <Field label="Set / Series"><Input value={draft.setName} onChange={(e) => set({ setName: e.target.value })} /></Field>
                <Field label="Năm phát hành"><Input value={draft.year} onChange={(e) => set({ year: e.target.value })} /></Field>
                <Field label="Card Number"><Input value={draft.cardNumber} onChange={(e) => set({ cardNumber: e.target.value })} /></Field>
                <Field label="Loại thẻ"><Input value={draft.cardType} onChange={(e) => set({ cardType: e.target.value })} /></Field>
                <Field label="Độ hiếm"><Input value={draft.rarity} onChange={(e) => set({ rarity: e.target.value })} /></Field>
                <Field label="Grading Company (PSA, BGS, CGC…)"><Input value={draft.gradingCompany} onChange={(e) => set({ gradingCompany: e.target.value })} /></Field>
                <Field label="Grade"><Input value={draft.grade} onChange={(e) => set({ grade: e.target.value })} /></Field>
                <Field label="Certification Number"><Input value={draft.certNumber} onChange={(e) => set({ certNumber: e.target.value })} /></Field>
                <Field label="Tình trạng sản phẩm"><Input value={draft.condition} onChange={(e) => set({ condition: e.target.value })} /></Field>
              </div>

              <div className="grid gap-3 rounded-2xl border border-border/60 bg-card/40 p-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Trạng thái đấu giá">
                  <Select value={draft.listingStatus} onValueChange={(v) => set({ listingStatus: v as ListingStatus })}>
                    <SelectTrigger aria-label="Trạng thái đấu giá"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(STATUS_LABEL) as ListingStatus[]).map((k) => (
                        <SelectItem key={k} value={k}>{STATUS_LABEL[k]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Giá hiện tại">
                  <Input type="number" min={0} step="0.01" value={draft.currentPrice} onChange={(e) => set({ currentPrice: e.target.value })} />
                </Field>
                <Field label="Loại tiền (USD, CAD, GBP…)">
                  <Input value={draft.currency} onChange={(e) => set({ currency: e.target.value.toUpperCase().slice(0, 3) })} maxLength={3} placeholder="USD" />
                </Field>
                <Field label="Số lượt đấu giá">
                  <Input type="number" min={0} step={1} value={draft.bidCount} onChange={(e) => set({ bidCount: e.target.value })} />
                </Field>
                <Field label="Thời gian kết thúc">
                  <Input type="datetime-local" value={draft.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
                </Field>
                <Field label="Seller"><Input value={draft.seller} onChange={(e) => set({ seller: e.target.value })} /></Field>
                {draft.listingStatus === "SOLD" && (
                  <Field label="Giá End (USD)">
                    <Input type="number" min={0} step="0.01" value={draft.endPrice} onChange={(e) => set({ endPrice: e.target.value })} required />
                  </Field>
                )}
              </div>
              {draft.endsAt && <p className="text-[11px] text-muted-foreground">Kết thúc lúc {formatDateTime(fromLocalInput(draft.endsAt))} (giờ Việt Nam).</p>}

              <Field label="Mô tả sản phẩm">
                <Textarea value={draft.description} onChange={(e) => set({ description: e.target.value })} rows={3} maxLength={6000} />
              </Field>
              <Field label="Ghi chú">
                <Input value={draft.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={1000} />
              </Field>

              <div className="flex flex-col gap-3 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={keepAdding} onChange={(e) => setKeepAdding(e.target.checked)} className="h-4 w-4 accent-primary" />
                  Lưu xong thêm thẻ khác vào cùng đơn
                </label>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                    <X className="h-4 w-4" />
                    Huỷ
                  </Button>
                  <Button type="button" onClick={save} disabled={saving || processing}>
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Lưu ký gửi
                  </Button>
                </div>
              </div>
            </div>
          </div>
      </DialogContent>
    </Dialog>
  );
}
