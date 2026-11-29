"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, RefreshCw, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { CountryLabel, PageHeader } from "@/components/app/bits";
import { ScrollTable } from "@/components/app/scroll-table";
import { CompanyDialog } from "@/components/company/company-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, Callout, Checkbox, EmptyState } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/overlay";
import { useApi, useErrorMessage } from "@/hooks/use-api";
import { api } from "@/lib/api";

interface Item {
  id: string; name: string; legal_name: string | null; address: string | null; city: string | null; postal_code: string | null;
  country: string | null; phone: string | null; email: string | null; website: string | null; socials: number; reasons: string[]; source: string | null;
}
type Decision = { kind: "approve" | "reject"; ids: string[] | null; count: number };

const PAGE_SIZE = 100;
const REASONS = ["invalid_name", "no_contact_channel"] as const;

function ReviewView() {
  const t = useTranslations();
  const qc = useQueryClient();
  const err = useErrorMessage();
  const [reason, setReason] = useState<string>("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const h = setTimeout(() => { setSearch(q); setPage(1); }, 300);
    return () => clearTimeout(h);
  }, [q]);
  const qs = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
  if (reason) qs.set("reason", reason);
  if (search) qs.set("q", search);
  const { data } = useApi<{ total: number; counts: Record<string, number>; items: Item[] }>(["quality", reason, search, page], `/companies/quality/items?${qs}`);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
  const items = data?.items ?? [];
  const refresh = () => ["quality", "companies", "company-facets", "dashboard", "countries"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const decide = async (d: Decision) => {
    const body = d.ids ? { ids: d.ids } : { all: true, reason: reason || null };
    try {
      const r = await api<{ approved?: number; rejected?: number; job_id?: string }>(`/companies/quality/${d.kind}`, { body });
      if (r.job_id) toast.success(t("quality.rejectQueued"));
      else toast.success(d.kind === "approve" ? t("quality.approved", { count: r.approved ?? 0 }) : t("quality.rejected", { count: r.rejected ?? 0 }));
      setSelected([]);
      refresh();
    } catch (e) {
      toast.error(err(e));
    }
  };
  const rescan = async () => {
    try {
      await api("/companies/quality/scan", { body: {} });
      toast.success(t("quality.scanQueued"));
    } catch (e) {
      toast.error(err(e));
    }
  };
  const allOnPage = items.length > 0 && items.every((i) => selected.includes(i.id));
  return (
    <>
      <PageHeader title={t("quality.title")} description={t("quality.subtitle")}
        actions={<Button size="sm" onClick={rescan}><RefreshCw />{t("quality.rescan")}</Button>} />
      <Callout className="mb-3">{t("quality.help")}</Callout>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant={!reason ? "primary" : "secondary"} onClick={() => { setReason(""); setPage(1); }}>
          {t("common.all")} <span className="num text-[11px] opacity-70">{data?.counts.all ?? 0}</span>
        </Button>
        {REASONS.map((r) => (
          <Button key={r} size="sm" variant={reason === r ? "primary" : "secondary"} onClick={() => { setReason(r); setPage(1); }}>
            {t(`quality.reasons.${r}`)} <span className="num text-[11px] opacity-70">{data?.counts[r] ?? 0}</span>
          </Button>
        ))}
      </div>
      <ScrollTable
        toolbar={<>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-2 top-2 size-4 text-muted" />
            <Input className="pl-8" placeholder={t("companies.searchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <span className="ml-auto flex flex-wrap gap-2">
            {selected.length ? (
              <>
                <Button size="sm" onClick={() => setDecision({ kind: "approve", ids: selected, count: selected.length })}><Check />{t("quality.approveSelected", { count: selected.length })}</Button>
                <Button size="sm" variant="danger" onClick={() => setDecision({ kind: "reject", ids: selected, count: selected.length })}><X />{t("quality.rejectSelected", { count: selected.length })}</Button>
              </>
            ) : data?.total ? (
              <>
                <Button size="sm" onClick={() => setDecision({ kind: "approve", ids: null, count: data.total })}><Check />{t("quality.approveAll", { count: data.total })}</Button>
                <Button size="sm" variant="danger" onClick={() => setDecision({ kind: "reject", ids: null, count: data.total })}><X />{t("quality.rejectAll", { count: data.total })}</Button>
              </>
            ) : null}
          </span>
        </>}
        footer={<>
          <span className="num">{t("common.rows", { count: data?.total ?? 0 })}</span>
          <span className="flex items-center gap-2">
            <span className="num">{t("common.pageOf", { page, pages })}</span>
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("common.previous")}</Button>
            <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t("common.next")}</Button>
          </span>
        </>}>
        {data && !items.length ? <EmptyState title={t("quality.empty")} /> : (
          <table className="w-full min-w-[1000px] text-[13px]">
            <thead><tr className="text-left text-[12px] text-muted">
              <th className="w-10 px-4 py-2"><Checkbox label={t("common.selectAll")} checked={allOnPage} onCheckedChange={(v) => setSelected(v ? Array.from(new Set([...selected, ...items.map((i) => i.id)])) : selected.filter((s) => !items.some((i) => i.id === s)))} /></th>
              <th className="px-2 py-2 font-medium">{t("companies.col.company")}</th>
              <th className="px-2 py-2 font-medium">{t("company.legalName")}</th>
              <th className="px-2 py-2 font-medium">{t("company.address")}</th>
              <th className="px-2 py-2 font-medium">{t("company.phone")}</th>
              <th className="px-2 py-2 font-medium">{t("quality.online")}</th>
              <th className="px-2 py-2 font-medium">{t("quality.reason")}</th>
              <th className="px-4 py-2" />
            </tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} className="border-t border-border align-top">
                  <td className="px-4 py-2"><Checkbox label={i.name} checked={selected.includes(i.id)} onCheckedChange={(v) => setSelected(v ? [...selected, i.id] : selected.filter((s) => s !== i.id))} /></td>
                  <td className="max-w-56 px-2 py-2">
                    <button type="button" onClick={() => setOpen(i.id)} className="block max-w-full truncate text-left font-medium hover:underline">{i.name || "—"}</button>
                    <CountryLabel code={i.country} short />
                  </td>
                  <td className="max-w-48 truncate px-2 py-2 text-muted">{i.legal_name ?? "—"}</td>
                  <td className="max-w-64 px-2 py-2 text-[12px] text-muted">{[i.address, i.postal_code, i.city].filter(Boolean).join(", ") || "—"}</td>
                  <td className="num px-2 py-2 text-[12px]">{i.phone ?? "—"}</td>
                  <td className="px-2 py-2 text-[12px] text-muted">
                    {[i.website ? t("company.website") : null, i.email ? t("company.email") : null, i.socials ? t("quality.socials", { count: i.socials }) : null].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="px-2 py-2"><span className="flex flex-wrap gap-1">{i.reasons.map((r) => <Badge key={r} tone="warning">{t(`quality.reasons.${r}`)}</Badge>)}</span></td>
                  <td className="px-4 py-2">
                    <span className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => decide({ kind: "approve", ids: [i.id], count: 1 })}><Check />{t("quality.approve")}</Button>
                      <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDecision({ kind: "reject", ids: [i.id], count: 1 })}><X />{t("quality.reject")}</Button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ScrollTable>
      <ConfirmDialog open={decision !== null} onOpenChange={(v) => !v && setDecision(null)} danger={decision?.kind === "reject"}
        title={decision?.kind === "reject" ? t("quality.reject") : t("quality.approve")}
        message={decision ? (decision.kind === "reject" ? t("quality.rejectConfirm", { count: decision.count }) : t("quality.approveConfirm", { count: decision.count })) : null}
        confirmLabel={decision?.kind === "reject" ? t("quality.reject") : t("quality.approve")} cancelLabel={t("common.cancel")}
        onConfirm={() => decision && decide(decision)} />
      <CompanyDialog id={open} onOpenChange={(v) => !v && setOpen(null)} />
    </>
  );
}

export default function QualityReviewPage() {
  return <Suspense><ReviewView /></Suspense>;
}
