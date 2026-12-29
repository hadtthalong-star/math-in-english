import type { T } from "@/lib/lang";
import { Badge } from "./ui";

type P<K extends string> = { [k in K]: string } & { t: T };

export function SourceBadge({ status, t }: P<"status">) {
  if (status === "ready") return <Badge tone="right">{t("Đã trích xuất", "Extracted")}</Badge>;
  if (status === "failed") return <Badge tone="wrong">{t("Trích xuất lỗi", "Extraction failed")}</Badge>;
  return <Badge tone="gold">{status === "processing" ? t("Đang trích xuất", "Extracting") : t("Chưa trích xuất xong", "Not extracted yet")}</Badge>;
}

export function RightsBadge({ rights, t }: P<"rights">) {
  if (rights === "permitted") return <Badge tone="right">{t("Được phép sử dụng", "Permission confirmed")}</Badge>;
  if (rights === "denied") return <Badge tone="wrong">{t("Không được sử dụng", "Use not allowed")}</Badge>;
  return <Badge>{t("Chưa xác nhận quyền sử dụng", "Permission not confirmed")}</Badge>;
}

export function ReviewBadge({ status, published, t }: P<"status"> & { published: boolean }) {
  if (published) return <Badge tone="right">{t("Đã xuất bản", "Published")}</Badge>;
  if (status === "approved") return <Badge tone="gold">{t("Đã duyệt", "Approved")}</Badge>;
  if (status === "rejected") return <Badge tone="wrong">{t("Trả lại", "Sent back")}</Badge>;
  return <Badge>{t("Chờ duyệt", "To review")}</Badge>;
}
