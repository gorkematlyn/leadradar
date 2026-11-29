"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ClipboardCheck, ListChecks, Radar, Trophy, X } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ClassificationBadge, CountryLabel, PageHeader, ScoreValue } from "@/components/app/bits";
import { ImportProgressPanel } from "@/components/app/import-progress";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, InfoTip, Progress, Skeleton, Stat } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/overlay";
import { useAccountPref } from "@/hooks/use-account-pref";
import { useApi, useErrorMessage } from "@/hooks/use-api";
import { useNotificationText } from "@/hooks/use-notification-text";
import { api } from "@/lib/api";
import { cn, fmtNumber, relativeTime } from "@/lib/utils";

interface Dashboard {
  metrics: Record<string, number>;
  top_opportunities: { id: string; name: string; score: number; confidence: number | null; country: string | null; classification: string | null }[];
  recent_activity: { company: string; company_id: string; kind: string; title: string | null; occurred_at: string }[];
  by_country?: Record<string, { country: string | null; count: number }[]>;
  warnings: { id: string; kind: string; message_key: string; params: Record<string, string | number>; severity: string; link: string | null }[];
}

const COUNTRY_METRICS: [string, string][] = [
  ["total_companies", "overview.totalCompanies"], ["qualified_leads", "overview.qualifiedLeads"], ["high_priority", "overview.highPriority"],
  ["requires_review", "overview.requiresReview"], ["completed_audits", "overview.completedAudits"],
];

/** How the selected metric is distributed over countries. */
function CountryBreakdown({ title, rows }: { title: string; rows: { country: string | null; count: number }[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const [all, setAll] = useState(false);
  const total = rows.reduce((a, r) => a + r.count, 0);
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <Card className="mb-4">
      <CardHeader title={<span className="flex items-center gap-1">{t("overview.byCountry", { metric: title })}<InfoTip>{t("overview.byCountryInfo")}</InfoTip></span>} />
      {!rows.length ? <p className="px-4 py-3 text-[12px] text-muted">{t("overview.noData")}</p> : (
        <div className="grid gap-x-6 gap-y-2 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {shown.map((r) => (
            <div key={r.country ?? "none"} className="grid gap-1">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                {r.country ? <CountryLabel code={r.country} /> : <span className="text-muted">{t("overview.noCountry")}</span>}
                <span className="num shrink-0">{fmtNumber(r.count, locale)} <span className="text-muted">· {total ? Math.round((r.count / total) * 100) : 0}%</span></span>
              </div>
              <Progress className="w-full" value={r.count} total={total} />
            </div>
          ))}
        </div>
      )}
      {rows.length > 10 ? (
        <div className="border-t border-border px-4 py-2">
          <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? t("overview.showLess") : t("overview.showAllCountries", { count: rows.length })}</Button>
        </div>
      ) : null}
    </Card>
  );
}

export default function OverviewPage() {
  const t = useTranslations();
  const locale = useLocale();
  const qc = useQueryClient();
  const [metric, setMetric] = useAccountPref<string>("overview.metric", "total_companies");
  const err = useErrorMessage();
  const [clearOpen, setClearOpen] = useState(false);
  const { data, isLoading } = useApi<Dashboard>(["dashboard"], "/dashboard", { refetchInterval: 30_000 });
  const clearWarnings = async () => {
    try {
      await api("/dashboard/warnings/clear", { body: {} });
      toast.success(t("overview.warningsCleared"));
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      toast.error(err(e));
    }
  };
  const msg = useNotificationText();
  const m = data?.metrics ?? {};
  const n = (k: string) => (isLoading ? <Skeleton className="h-6 w-12" /> : fmtNumber(m[k] ?? 0, locale));
  return (
    <>
      <PageHeader
        title={t("overview.title")}
        description={t("overview.subtitle")}
        actions={
          <>
            <Button asChild size="sm"><Link href="/discovery"><Radar />{t("overview.newDiscovery")}</Link></Button>
            <Button asChild size="sm"><Link href="/review"><ClipboardCheck />{t("nav.review")}</Link></Button>
            <Button asChild size="sm"><Link href="/jobs"><ListChecks />{t("nav.jobs")}</Link></Button>
          </>
        }
      />
      <Card className="mb-4 grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
        {COUNTRY_METRICS.map(([key, label]) => (
          <button key={key} type="button" onClick={() => setMetric(key)} aria-pressed={metric === key}
            className={cn("text-left transition-colors hover:bg-surface-2", metric === key && "bg-surface-2 shadow-[inset_0_-2px_0_var(--foreground)]")}>
            <Stat label={t(label)} value={n(key)} />
          </button>
        ))}
        <Stat label={t("overview.runningJobs")} value={n("running_jobs")} hint={t("overview.queuedJobs", { count: m.queued_jobs ?? 0 })} />
      </Card>
      <CountryBreakdown title={t(COUNTRY_METRICS.find(([k]) => k === metric)?.[1] ?? "overview.totalCompanies")} rows={data?.by_country?.[metric] ?? []} />
      {data?.warnings.length || m.failed_jobs_24h || m.quality_hold ? (
        <Card className="mb-4">
          <CardHeader title={<span className="flex items-center gap-1">{t("overview.warnings")}<InfoTip>{t("overview.warningsInfo")}</InfoTip></span>}
            actions={<Button size="sm" variant="ghost" onClick={() => setClearOpen(true)}><X />{t("overview.clearWarnings")}</Button>} />
          <ul className="divide-y divide-border">
            {m.quality_hold ? (
              <li className="flex items-center gap-2 px-4 py-2 text-[13px]">
                <AlertTriangle className="size-4 text-warning" />
                <Link href="/companies/review" className="hover:underline">{t("quality.waiting", { count: m.quality_hold })}</Link>
              </li>
            ) : null}
            {m.failed_jobs_24h ? (
              <li className="flex items-center gap-2 px-4 py-2 text-[13px]">
                <AlertTriangle className="size-4 text-danger" />
                <Link href="/jobs?status=failed&status=dead" className="hover:underline">{t("overview.failedJobs")}: <span className="num">{m.failed_jobs_24h}</span></Link>
              </li>
            ) : null}
            {data?.warnings.map((w) => (
              <li key={w.id} className="flex items-center gap-2 px-4 py-2 text-[13px]">
                <AlertTriangle className={w.severity === "error" ? "size-4 shrink-0 text-danger" : "size-4 shrink-0 text-warning"} />
                {w.link ? <Link href={w.link} className="min-w-0 hover:underline">{msg(w.message_key, w.params)}</Link> : msg(w.message_key, w.params)}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <ConfirmDialog open={clearOpen} onOpenChange={setClearOpen} title={t("overview.clearWarnings")} message={t("overview.clearWarningsConfirm")}
        confirmLabel={t("overview.clearWarnings")} cancelLabel={t("common.cancel")} onConfirm={clearWarnings} />
      <ImportProgressPanel className="mb-4" />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title={t("overview.topOpportunities")} actions={<Button asChild size="sm" variant="ghost"><Link href="/companies">{t("nav.companies")}</Link></Button>} />
          {data && !data.top_opportunities.length ? (
            <EmptyState icon={<Trophy />} title={t("overview.noOpportunities")} description={t("overview.noOpportunitiesHint")} />
          ) : (
            <table className="w-full text-[13px]">
              <tbody>
                {data?.top_opportunities.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2"><Link href={`/companies/${c.id}`} className="font-medium hover:underline">{c.name}</Link></td>
                    <td className="px-2 py-2"><CountryLabel code={c.country} short /></td>
                    <td className="px-2 py-2"><ClassificationBadge value={c.classification} /></td>
                    <td className="px-4 py-2 text-right"><ScoreValue score={c.score} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card>
          <CardHeader title={t("overview.recentActivity")} />
          {data && !data.recent_activity.length ? <EmptyState title={t("overview.noActivity")} /> : null}
          <ul className="divide-y divide-border">
            {data?.recent_activity.map((a, i) => (
              <li key={i} className="flex items-start justify-between gap-3 px-4 py-2 text-[13px]">
                <div className="min-w-0">
                  <Link href={`/companies/${a.company_id}?tab=activity`} className="font-medium hover:underline">{a.company}</Link>
                  <p className="truncate text-[12px] text-muted">{t.has(`crm.activity.${a.kind}`) ? t(`crm.activity.${a.kind}`) : a.kind}{a.title ? ` · ${a.title}` : ""}</p>
                </div>
                <span className="shrink-0 text-[11px] text-muted">{relativeTime(a.occurred_at, locale)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
