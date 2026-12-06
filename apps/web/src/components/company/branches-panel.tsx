"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Crown, ExternalLink, GitBranch, Unlink } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { CrmBadge, ScoreValue } from "@/components/app/bits";
import { CompanyDialog } from "@/components/company/company-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/overlay";
import { useApi, useErrorMessage } from "@/hooks/use-api";
import { api } from "@/lib/api";

interface Branch {
  id: string; name: string; city: string | null; region: string | null; address: string | null; phone: string | null;
  email: string | null; website: string | null; domain: string | null; crm_status: string; lead_score: number | null;
}

export function useBranchActions(onDone?: () => void) {
  const t = useTranslations();
  const qc = useQueryClient();
  const err = useErrorMessage();
  return async (path: string, body?: unknown, success?: string) => {
    try {
      await api(path, { body: body ?? {} });
      ["company", "branches", "companies", "company-facets", "duplicate-groups", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success(success ?? t("common.saved"));
      onDone?.();
      return true;
    } catch (e) {
      toast.error(err(e));
      return false;
    }
  };
}

/** Branches (records linked under this main record). They are hidden from lists, CRM and duplicates. */
export function BranchesPanel({ companyId, onAdd }: { companyId: string; onAdd: () => void }) {
  const t = useTranslations();
  const { data, isLoading } = useApi<Branch[]>(["branches", companyId], `/companies/${companyId}/branches`);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "unlink" | "main"; b: Branch } | null>(null);
  const run = useBranchActions(() => setConfirm(null));
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  return (
    <Card>
      <CardHeader title={t("branches.title", { count: data?.length ?? 0 })} description={t("branches.hint")}
        actions={<Button size="sm" onClick={onAdd}><GitBranch />{t("branches.add")}</Button>} />
      {!data?.length ? <EmptyState icon={<GitBranch />} title={t("branches.empty")} description={t("branches.emptyHint")} /> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead><tr className="text-left text-[11px] text-muted">
              <th className="px-4 py-1.5 font-medium">{t("companies.col.company")}</th>
              <th className="px-2 py-1.5 font-medium">{t("company.address")}</th>
              <th className="px-2 py-1.5 font-medium">{t("company.phone")}</th>
              <th className="px-2 py-1.5 font-medium">{t("companies.col.website")}</th>
              <th className="px-2 py-1.5 font-medium">{t("companies.col.crmStatus")}</th>
              <th className="px-2 py-1.5 text-right font-medium">{t("companies.col.leadScore")}</th>
              <th className="px-4 py-1.5" />
            </tr></thead>
            <tbody>
              {data.map((b) => (
                <tr key={b.id} className="border-t border-border align-top">
                  <td className="max-w-64 px-4 py-2">
                    <button type="button" onClick={() => setOpen(b.id)} className="block max-w-full truncate text-left font-medium hover:underline">{b.name}</button>
                    {b.email ? <span className="block truncate text-[11px] text-muted">{b.email}</span> : null}
                  </td>
                  <td className="max-w-64 px-2 py-2 text-[12px] text-muted">{[b.address, b.city, b.region].filter(Boolean).join(", ") || "—"}</td>
                  <td className="num px-2 py-2 text-[12px] text-muted">{b.phone ?? "—"}</td>
                  <td className="num max-w-48 truncate px-2 py-2 text-[12px] text-muted" title={b.website ?? undefined}>{b.domain ?? b.website ?? "—"}</td>
                  <td className="px-2 py-2"><CrmBadge status={b.crm_status} /></td>
                  <td className="px-2 py-2 text-right"><ScoreValue score={b.lead_score} /></td>
                  <td className="px-4 py-1.5">
                    <span className="flex justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" asChild aria-label={t("branches.openPage")} title={t("branches.openPage")}>
                        <Link href={`/companies/${b.id}`}><ExternalLink /></Link>
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label={t("branches.makeMain")} title={t("branches.makeMain")} onClick={() => setConfirm({ kind: "main", b })}><Crown /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label={t("branches.unlink")} title={t("branches.unlink")} onClick={() => setConfirm({ kind: "unlink", b })}><Unlink /></Button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CompanyDialog id={open} onOpenChange={(v) => !v && setOpen(null)} />
      <ConfirmDialog open={confirm !== null} onOpenChange={(v) => !v && setConfirm(null)}
        title={confirm?.kind === "main" ? t("branches.makeMain") : t("branches.unlink")}
        message={confirm ? t(confirm.kind === "main" ? "branches.makeMainConfirm" : "branches.unlinkConfirm", { name: confirm.b.name }) : null}
        confirmLabel={confirm?.kind === "main" ? t("branches.makeMain") : t("branches.unlink")} cancelLabel={t("common.cancel")}
        onConfirm={() => confirm && run(`/companies/${confirm.b.id}/branches/${confirm.kind === "main" ? "make-main" : "unlink"}`)} />
    </Card>
  );
}
