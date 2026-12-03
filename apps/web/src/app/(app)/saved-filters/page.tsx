"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Filter, Pencil, Pin, PinOff, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { DateText, PageHeader } from "@/components/app/bits";
import { cleanFilter, type SavedFilter, useDescribeFilter, useSavedFilters } from "@/components/app/saved-filters";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Badge, Callout, Card, EmptyState } from "@/components/ui/misc";
import { ConfirmDialog, Dialog } from "@/components/ui/overlay";
import { useErrorMessage } from "@/hooks/use-api";
import { api } from "@/lib/api";

export default function SavedFiltersPage() {
  const t = useTranslations();
  const qc = useQueryClient();
  const err = useErrorMessage();
  const describe = useDescribeFilter();
  const { data } = useSavedFilters();
  const [rename, setRename] = useState<{ f: SavedFilter; name: string; description: string } | null>(null);
  const [remove, setRemove] = useState<SavedFilter | null>(null);
  const update = async (f: SavedFilter, patch: Partial<SavedFilter>) => {
    try {
      await api(`/saved-filters/${f.id}`, { method: "PUT", body: { name: f.name, description: f.description, is_pinned: f.is_pinned, filters: cleanFilter(f.filters), ...patch } });
      qc.invalidateQueries({ queryKey: ["saved-filters"] });
      return true;
    } catch (e) {
      toast.error(err(e));
      return false;
    }
  };
  const doRemove = async (id: string) => {
    try {
      await api(`/saved-filters/${id}`, { method: "DELETE" });
      qc.invalidateQueries({ queryKey: ["saved-filters"] });
    } catch (e) {
      toast.error(err(e));
    }
  };
  return (
    <>
      <PageHeader title={t("savedFilters.title")} description={t("savedFilters.subtitle")}
        actions={<Button size="sm" asChild><Link href="/companies"><Filter />{t("savedFilters.newOnCompanies")}</Link></Button>} />
      <Callout title={t("savedFilters.howTitle")} className="mb-4"><p className="whitespace-pre-line">{t("savedFilters.how")}</p></Callout>
      <Card>
        {data && !data.length ? <EmptyState icon={<Filter />} title={t("savedFilters.empty")} description={t("savedFilters.emptyHint")} /> : null}
        <ul className="divide-y divide-border">
          {data?.map((f) => {
            const lines = describe(f.filters);
            return (
              <li key={f.id} className="flex flex-wrap items-start gap-3 px-4 py-3 text-[13px]">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <Link href={`/companies?saved=${f.id}`} className="hover:underline">{f.name}</Link>
                    {f.is_pinned ? <Badge>{t("savedFilters.pinned")}</Badge> : null}
                  </p>
                  {f.description ? <p className="text-[12px] text-muted">{f.description}</p> : null}
                  <ul className="mt-1 flex flex-wrap gap-1">
                    {lines.length ? lines.map((l) => <li key={l} className="rounded-sm bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">{l}</li>)
                      : <li className="text-[11px] text-muted">{t("savedFilters.noConditions")}</li>}
                  </ul>
                </div>
                <span className="pt-0.5 text-[12px] text-muted"><DateText value={f.updated_at} /></span>
                <span className="flex gap-1">
                  <Button size="sm" variant="primary" asChild><Link href={`/companies?saved=${f.id}`}><Play />{t("savedFilters.apply")}</Link></Button>
                  <Button size="icon-sm" variant="ghost" aria-label={f.is_pinned ? t("savedFilters.unpin") : t("savedFilters.pin")} title={f.is_pinned ? t("savedFilters.unpin") : t("savedFilters.pin")}
                    onClick={() => update(f, { is_pinned: !f.is_pinned })}>{f.is_pinned ? <PinOff /> : <Pin />}</Button>
                  <Button size="icon-sm" variant="ghost" aria-label={t("savedFilters.rename")} title={t("savedFilters.rename")}
                    onClick={() => setRename({ f, name: f.name, description: f.description ?? "" })}><Pencil /></Button>
                  <Button size="icon-sm" variant="ghost" aria-label={t("common.delete")} title={t("common.delete")} onClick={() => setRemove(f)}><Trash2 /></Button>
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
      <Dialog open={rename !== null} onOpenChange={(v) => !v && setRename(null)} title={t("savedFilters.rename")}
        footer={<><Button onClick={() => setRename(null)}>{t("common.cancel")}</Button>
          <Button variant="primary" disabled={!rename?.name.trim()} onClick={async () => {
            if (rename && await update(rename.f, { name: rename.name.trim(), description: rename.description.trim() || null })) setRename(null);
          }}>{t("common.save")}</Button></>}>
        {rename ? (
          <div className="grid gap-3">
            <Field label={t("savedFilters.name")}><Input autoFocus maxLength={120} value={rename.name} onChange={(e) => setRename({ ...rename, name: e.target.value })} /></Field>
            <Field label={t("savedFilters.description")}><Input maxLength={300} value={rename.description} onChange={(e) => setRename({ ...rename, description: e.target.value })} /></Field>
          </div>
        ) : null}
      </Dialog>
      <ConfirmDialog open={remove !== null} onOpenChange={(v) => !v && setRemove(null)} title={t("common.delete")} danger
        message={remove ? `${remove.name} — ${t("common.areYouSure")}` : null}
        confirmLabel={t("common.delete")} cancelLabel={t("common.cancel")} onConfirm={() => remove && doRemove(remove.id)} />
    </>
  );
}
