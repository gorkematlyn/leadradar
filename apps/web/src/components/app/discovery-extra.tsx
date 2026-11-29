"use client";

import { useQueryClient } from "@tanstack/react-query";
import { HardDrive, Play, Settings } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { DateText, Flag } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Badge, Callout, Card, CardHeader, InfoTip } from "@/components/ui/misc";
import { useApi, useErrorMessage } from "@/hooks/use-api";
import { useDraft } from "@/hooks/use-draft";
import { useCountries, useIndustries, useLocalizedName, useSortByName } from "@/hooks/use-catalog";
import { api } from "@/lib/api";
import { fmtBytes } from "@/lib/utils";

/** Downloaded OpenStreetMap files that are still on the discovery worker's disk. */
export function StorageNote() {
  const t = useTranslations("discovery");
  const locale = useLocale();
  const { data } = useApi<{ workers: number; files: number; bytes: number; partial_files: number; updated_at: string | null }>(
    ["discovery-storage"], "/discovery/storage", { refetchInterval: 30_000 });
  if (!data) return null;
  return (
    <p className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2 text-[12px] text-muted">
      <HardDrive className="size-3.5" />
      {data.workers
        ? t("storage", { files: data.files, size: fmtBytes(data.bytes, locale) })
        : t("storageUnknown")}
      {data.partial_files ? <span>· {t("storagePartial", { count: data.partial_files })}</span> : null}
      <InfoTip>{t("storageInfo")}</InfoTip>
    </p>
  );
}

interface ApifyActor { id: string; name: string; actor_id: string; input_template: Record<string, unknown>; allowed_input_keys: string[]; max_items: number; max_cost_usd: number }
interface ApifyStatus { enabled: boolean; token_set: boolean; budgets_set: boolean; actors: ApifyActor[] }
interface ImportRun { id: string; source: string; country: string | null; status: string; stats: Record<string, number | string>; error: string | null; created_at: string; finished_at: string | null; job_id: string | null }

/** Converts the text typed for an input key to the type used in the Actor's template. */
function coerce(template: unknown, text: string): unknown {
  if (Array.isArray(template)) return text.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
  if (typeof template === "number") return text === "" ? template : Number(text);
  if (typeof template === "boolean") return ["1", "true", "yes", "evet", "on"].includes(text.trim().toLowerCase());
  return text;
}

function display(template: unknown): string {
  if (Array.isArray(template)) return template.join(", ");
  if (template === undefined || template === null) return "";
  return String(template);
}

/** Discovery through a configured Apify Actor (e.g. a Google Maps scraper), independent of OSM. */
export function ApifySearch() {
  const t = useTranslations();
  const qc = useQueryClient();
  const err = useErrorMessage();
  const name = useLocalizedName();
  const sortByName = useSortByName();
  const { data: status } = useApi<ApifyStatus>(["apify-status"], "/apify/status");
  const { data: countries } = useCountries();
  const { data: industries } = useIndustries();
  const { data: runs } = useApi<ImportRun[]>(["imports"], "/discovery/imports", { refetchInterval: 10_000 });
  // Kept in this browser until the search is started.
  const [draft, setDraft, forgetDraft] = useDraft<{ actorId: string; values: Record<string, string>; country: string; industry: string }>(
    "discovery.apify", { actorId: "", values: {}, country: "", industry: "" });
  const { actorId, values, country, industry } = draft;
  const setActorId = (v: string) => setDraft((d) => ({ ...d, actorId: v, values: {} }));
  const setValues = (v: Record<string, string>) => setDraft((d) => ({ ...d, values: v }));
  const setCountry = (v: string) => setDraft((d) => ({ ...d, country: v }));
  const setIndustry = (v: string) => setDraft((d) => ({ ...d, industry: v }));
  const [busy, setBusy] = useState(false);
  if (!status) return null;
  const ready = status.enabled && status.token_set && status.budgets_set && status.actors.length > 0;
  const actor = status.actors.find((a) => a.id === actorId) ?? status.actors[0];
  const apifyRuns = (runs ?? []).filter((r) => r.source === "apify").slice(0, 10);
  const run = async () => {
    if (!actor) return;
    const input = Object.fromEntries(actor.allowed_input_keys
      .filter((k) => (values[k] ?? "").trim() !== "")
      .map((k) => [k, coerce(actor.input_template[k], values[k])]));
    setBusy(true);
    try {
      await api(`/apify/actors/${actor.id}/run`, { body: { input, country: country || null, industry: industry || null } });
      toast.success(t("discovery.apifyQueued"));
      forgetDraft();
      ["imports", "jobs"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    } catch (e) {
      toast.error(err(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-4">
      <Callout title={t("discovery.apifyTitle")}>
        <p>{t("discovery.apifyHelp")}</p>
        <p className="mt-1">{t("discovery.apifyDedup")}</p>
      </Callout>
      {!ready ? (
        <Card className="p-4">
          <p className="mb-2 text-[13px] font-medium">{t("discovery.apifySetupTitle")}</p>
          <ul className="mb-3 grid gap-1 text-[12px] text-muted">
            <li>{status.enabled ? "✓" : "•"} {t("discovery.apifyStepEnable")}</li>
            <li>{status.token_set ? "✓" : "•"} {t("discovery.apifyStepToken")}</li>
            <li>{status.budgets_set ? "✓" : "•"} {t("discovery.apifyStepBudget")}</li>
            <li>{status.actors.length ? "✓" : "•"} {t("discovery.apifyStepActor")}</li>
          </ul>
          <Button size="sm" variant="primary" asChild><Link href="/data-sources?tab=apify"><Settings />{t("discovery.apifyOpenSettings")}</Link></Button>
        </Card>
      ) : actor ? (
        <Card>
          <CardHeader title={t("discovery.apifySearch")} actions={<Button size="sm" variant="ghost" asChild><Link href="/data-sources?tab=apify"><Settings />{t("discovery.apifyOpenSettings")}</Link></Button>} />
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t("dataSources.actors")}>
              <NativeSelect value={actor.id} onChange={(e) => setActorId(e.target.value)}>
                {status.actors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label={t("discovery.apifyCountry")} info={t("discovery.apifyCountryInfo")}>
              <NativeSelect value={country} onChange={(e) => setCountry(e.target.value)}>
                <option value="">—</option>
                {sortByName(countries).map((c) => <option key={c.iso2} value={c.iso2}>{name(c)}</option>)}
              </NativeSelect>
            </Field>
            <Field label={t("discovery.apifyIndustry")} info={t("discovery.apifyIndustryInfo")}>
              <NativeSelect value={industry} onChange={(e) => setIndustry(e.target.value)}>
                <option value="">—</option>
                {sortByName(industries).map((i) => <option key={i.key} value={i.key}>{name(i)}</option>)}
              </NativeSelect>
            </Field>
            {actor.allowed_input_keys.map((k) => (
              <Field key={k} label={k} info={t("discovery.apifyKeyInfo", { value: display(actor.input_template[k]) || "—" })}>
                <Input value={values[k] ?? ""} placeholder={display(actor.input_template[k])} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
              </Field>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3">
            <Button variant="primary" disabled={busy} onClick={run}><Play />{t("discovery.apifyRun")}</Button>
            <span className="text-[12px] text-muted">{t("discovery.apifyLimits", { items: actor.max_items, cost: actor.max_cost_usd })}</span>
          </div>
        </Card>
      ) : null}
      {apifyRuns.length ? (
        <Card>
          <CardHeader title={t("discovery.apifyRuns")} />
          <ul className="divide-y divide-border">
            {apifyRuns.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-[13px]">
                <Flag code={r.country} />
                <Badge tone={r.status === "completed" ? "success" : r.status === "failed" ? "danger" : "info"}>
                  {t.has(`discovery.runStatuses.${r.status}`) ? t(`discovery.runStatuses.${r.status}`) : r.status}
                </Badge>
                <span className="num text-[12px] text-muted">{r.stats?.imported !== undefined ? t("discovery.apifyImported", { count: Number(r.stats.imported) }) : r.error ?? ""}</span>
                <span className="ml-auto"><DateText value={r.finished_at ?? r.created_at} withTime /></span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
