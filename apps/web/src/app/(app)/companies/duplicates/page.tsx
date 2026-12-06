"use client";

import { useQueryClient } from "@tanstack/react-query";
import { GitBranch, Merge, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { CountryLabel, CrmBadge, PageHeader, ScoreValue } from "@/components/app/bits";
import { CompanyDialog } from "@/components/company/company-dialog";
import { Button } from "@/components/ui/button";
import { Badge, Callout, Card, Checkbox, EmptyState, InfoTip, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/overlay";
import { useApi, useErrorMessage } from "@/hooks/use-api";
import { api } from "@/lib/api";

interface Member {
  id: string; name: string; city: string | null; address: string | null; website: string | null; domain: string | null;
  phone: string | null; country: string | null; crm_status: string; score: number | null; created_at: string;
}
interface Group { id: string; score: number; reasons: string[]; candidate_ids: string[]; companies: Member[] }

function GroupCard({ g, onOpen }: { g: Group; onOpen: (id: string) => void }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const err = useErrorMessage();
  const [target, setTarget] = useState(g.companies[0].id);
  const [include, setInclude] = useState<string[]>(g.companies.map((c) => c.id));
  const [confirm, setConfirm] = useState<"merge" | "dismiss" | "chain" | null>(null);
  const sources = include.filter((id) => id !== target);
  const refresh = () => ["duplicate-groups", "companies", "company-facets", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const merge = async () => {
    try {
      const r = await api<{ merged: number }>("/companies/duplicates/groups/merge", { body: { target_id: target, source_ids: sources } });
      toast.success(t("duplicates.merged", { count: r.merged }));
      refresh();
    } catch (e) {
      toast.error(err(e));
    }
  };
  const chain = async () => {
    try {
      const r = await api<{ linked: number }>("/companies/branches/link", { body: { parent_id: target, company_ids: sources } });
      toast.success(t("branches.linked", { count: r.linked }));
      refresh();
    } catch (e) {
      toast.error(err(e));
    }
  };
  const dismiss = async () => {
    try {
      await api("/companies/duplicates/dismiss", { body: { candidate_ids: g.candidate_ids } });
      toast.success(t("duplicates.dismissed"));
      refresh();
    } catch (e) {
      toast.error(err(e));
    }
  };
  const targetName = g.companies.find((c) => c.id === target)?.name ?? "";
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
        <span className="text-[13px] font-semibold">{t("duplicates.groupTitle", { count: g.companies.length })}</span>
        <span className="num text-[12px] text-muted">{Math.round(g.score * 100)}%</span>
        {g.reasons.map((r) => <Badge key={r}>{t.has(`duplicates.reasons.${r}`) ? t(`duplicates.reasons.${r}`) : r}</Badge>)}
        <span className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="primary" disabled={!sources.length} onClick={() => setConfirm("merge")}><Merge />{t("duplicates.mergeSelected", { count: sources.length })}</Button>
          <Button size="sm" disabled={!sources.length} onClick={() => setConfirm("chain")} title={t("branches.chainHint")}><GitBranch />{t("branches.linkAsChain", { count: sources.length })}</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm("dismiss")}><X />{t("duplicates.notDuplicates")}</Button>
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-[13px]">
          <thead><tr className="text-left text-[11px] text-muted">
            <th className="w-20 px-4 py-1.5 font-medium"><span className="inline-flex items-center gap-1">{t("duplicates.primary")}<InfoTip>{t("duplicates.primaryInfo")}</InfoTip></span></th>
            <th className="w-16 px-2 py-1.5 font-medium">{t("duplicates.include")}</th>
            <th className="px-2 py-1.5 font-medium">{t("companies.col.company")}</th>
            <th className="px-2 py-1.5 font-medium">{t("company.address")}</th>
            <th className="px-2 py-1.5 font-medium">{t("companies.col.website")}</th>
            <th className="px-2 py-1.5 font-medium">{t("company.phone")}</th>
            <th className="px-2 py-1.5 font-medium">{t("companies.col.crmStatus")}</th>
            <th className="px-4 py-1.5 text-right font-medium">{t("companies.col.leadScore")}</th>
          </tr></thead>
          <tbody>
            {g.companies.map((c) => (
              <tr key={c.id} className="border-t border-border align-top">
                <td className="px-4 py-2">
                  <input type="radio" name={`target-${g.id}`} aria-label={t("duplicates.primary")} checked={target === c.id}
                    onChange={() => { setTarget(c.id); setInclude((s) => Array.from(new Set([...s, c.id]))); }} className="size-3.5 accent-[var(--foreground)]" />
                </td>
                <td className="px-2 py-2">
                  <Checkbox label={c.name} disabled={target === c.id} checked={include.includes(c.id)}
                    onCheckedChange={(v) => setInclude(v ? [...include, c.id] : include.filter((x) => x !== c.id))} />
                </td>
                <td className="max-w-64 px-2 py-2">
                  <button type="button" onClick={() => onOpen(c.id)} className="block max-w-full truncate text-left font-medium hover:underline">{c.name}</button>
                  <CountryLabel code={c.country} short />
                </td>
                <td className="max-w-64 px-2 py-2 text-[12px] text-muted">{[c.address, c.city].filter(Boolean).join(", ") || "—"}</td>
                <td className="num max-w-48 truncate px-2 py-2 text-[12px] text-muted" title={c.website ?? undefined}>{c.domain ?? c.website ?? "—"}</td>
                <td className="num px-2 py-2 text-[12px] text-muted">{c.phone ?? "—"}</td>
                <td className="px-2 py-2"><CrmBadge status={c.crm_status} /></td>
                <td className="px-4 py-2 text-right"><ScoreValue score={c.score} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmDialog open={confirm === "merge"} onOpenChange={(v) => !v && setConfirm(null)} title={t("duplicates.mergeTitle")}
        message={t("duplicates.mergeConfirm", { count: sources.length, name: targetName })} confirmLabel={t("duplicates.mergeSelected", { count: sources.length })}
        cancelLabel={t("common.cancel")} onConfirm={merge} />
      <ConfirmDialog open={confirm === "chain"} onOpenChange={(v) => !v && setConfirm(null)} title={t("branches.chainTitle")}
        message={t("branches.chainConfirm", { count: sources.length, name: targetName })} confirmLabel={t("branches.linkAsChain", { count: sources.length })}
        cancelLabel={t("common.cancel")} onConfirm={chain} />
      <ConfirmDialog open={confirm === "dismiss"} onOpenChange={(v) => !v && setConfirm(null)} title={t("duplicates.notDuplicates")}
        message={t("duplicates.dismissConfirm")} confirmLabel={t("duplicates.notDuplicates")} cancelLabel={t("common.cancel")} onConfirm={dismiss} />
    </Card>
  );
}

function DuplicatesView() {
  const t = useTranslations();
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading } = useApi<Group[]>(["duplicate-groups"], "/companies/duplicates/groups");
  return (
    <>
      <PageHeader title={t("companies.duplicates")} description={t("companies.duplicatesHint")} />
      <Callout className="mb-4">{t("duplicates.help")}</Callout>
      {isLoading ? <Skeleton className="h-40 w-full" /> : null}
      {data && !data.length ? <Card><EmptyState title={t("common.noResults")} /></Card> : null}
      <div className="grid gap-3">
        {data?.map((g) => <GroupCard key={`${g.id}-${g.companies.length}`} g={g} onOpen={setOpen} />)}
      </div>
      <CompanyDialog id={open} onOpenChange={(v) => !v && setOpen(null)} />
    </>
  );
}

export default function DuplicatesPage() {
  return <Suspense><DuplicatesView /></Suspense>;
}
