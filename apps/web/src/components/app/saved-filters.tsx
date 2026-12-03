"use client";

import { Bookmark, Check, Pin, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/overlay";
import { useApi } from "@/hooks/use-api";
import { useCountries, useCrmStatuses, useIndustries, useLocalizedName, useRegions, useTags } from "@/hooks/use-catalog";
import type { CompanyFilter } from "@/lib/types";

export interface SavedFilter { id: string; name: string; description: string | null; filters: CompanyFilter; is_pinned: boolean; updated_at: string }

export function useSavedFilters() {
  return useApi<SavedFilter[]>(["saved-filters"], "/saved-filters");
}

/** Values that equal the defaults (no restriction) are dropped, so filters compare and display cleanly. */
const DEFAULTS: Partial<Record<keyof CompanyFilter, unknown>> = { dnc: "exclude", archived: "exclude", ad_mode: "any", service_min: 30 };

export function cleanFilter(f: CompanyFilter | null | undefined): CompanyFilter {
  return Object.fromEntries(Object.entries(f ?? {}).filter(([k, v]) =>
    v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length) && DEFAULTS[k as keyof CompanyFilter] !== v)) as CompanyFilter;
}

export function sameFilter(a: CompanyFilter, b: CompanyFilter): boolean {
  const norm = (f: CompanyFilter) => JSON.stringify(Object.entries(cleanFilter(f)).sort(([x], [y]) => x.localeCompare(y)));
  return norm(a) === norm(b);
}

const LABELS: Partial<Record<keyof CompanyFilter, string>> = {
  q: "common.search", countries: "companies.f.countries", regions: "companies.f.regions", cities: "companies.f.cities",
  industries: "companies.f.industries", classifications: "companies.f.classification", ad_platforms: "companies.f.adPlatforms",
  website_status: "companies.f.websiteStatus", tracking_detected: "companies.f.trackingDetected",
  tracking_not_detected: "companies.f.trackingNotDetected", services: "companies.f.services", crm_status: "companies.f.crmStatus",
  analysis_status: "companies.f.analysisStatus", tags_any: "companies.f.tagsAny", tags_all: "companies.f.tagsAll",
  tags_exclude: "companies.f.tagsExclude", dnc: "companies.f.dnc", archived: "companies.f.archived",
  watchlisted: "companies.f.watchlisted", industry_confidence: "companies.f.industryConfidence", has_website: "companies.f.hasWebsite",
  contact_has: "companies.f.contactHas", contact_missing: "companies.f.contactMissing", social_platforms: "companies.f.socialPlatforms",
};

/** Human-readable "label: values" lines for a filter, in the active language. */
export function useDescribeFilter() {
  const t = useTranslations();
  const name = useLocalizedName();
  const { data: countries } = useCountries();
  const { data: regions } = useRegions();
  const { data: industries } = useIndustries();
  const { data: tags } = useTags();
  const { data: statuses } = useCrmStatuses();
  const tr = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);
  const value = (k: string, v: string): string => {
    switch (k) {
      case "countries": { const c = countries?.find((x) => x.iso2 === v.toUpperCase()); return c ? name(c) : v; }
      case "regions": { const r = regions?.find((x) => x.code === v); return r ? name(r) : v; }
      case "industries": { const i = industries?.find((x) => x.key === v); return i ? name(i) : v; }
      case "tags_any": case "tags_all": case "tags_exclude": { const x = tags?.find((y) => y.id === v); return x ? name(x) : v; }
      case "crm_status": { const s = statuses?.find((x) => x.key === v); return s ? name(s) : v; }
      case "classifications": return tr(`score.classification.${v}`, v);
      case "website_status": return tr(`websiteStatus.${v}`, v);
      case "analysis_status": return tr(`analysisStatus.${v}`, v);
      case "ad_platforms": return tr(`ads.platforms.${v}`, v);
      case "services": return tr(`services.${v}`, v);
      case "tracking_detected": case "tracking_not_detected": return tr(`tracking.tech.${v}`, v);
      case "contact_has": case "contact_missing": return tr(`companies.f.channels.${v}`, v);
      case "social_platforms": return tr(`companies.f.socialPlatformNames.${v}`, v);
      case "dnc": case "archived": return tr(`companies.f.dnc${v[0].toUpperCase()}${v.slice(1)}`, v);
      case "ad_mode": return tr(v === "all" ? "companies.f.adModeAll" : "companies.f.adModeAny", v);
      case "industry_confidence": return v === "confident" ? t("dataSources.confident") : t("dataSources.reviewCandidate");
      case "audit_from": case "audit_to": return v.slice(0, 10);
      case "true": return t("common.yes");
      default: return v;
    }
  };
  return (f: CompanyFilter): string[] => {
    const c = cleanFilter(f);
    const out: string[] = [];
    const range = (label: string, min?: number | null, max?: number | null) => {
      if (min == null && max == null) return;
      out.push(`${label}: ${min ?? 0}–${max ?? 100}`);
    };
    range(t("companies.f.score"), c.score_min, c.score_max);
    range(t("companies.f.confidence"), c.confidence_min, c.confidence_max);
    if (c.audit_from || c.audit_to) out.push(`${t("companies.f.auditDate")}: ${c.audit_from?.slice(0, 10) ?? "…"} – ${c.audit_to?.slice(0, 10) ?? "…"}`);
    for (const [k, v] of Object.entries(c)) {
      if (["score_min", "score_max", "confidence_min", "confidence_max", "audit_from", "audit_to", "service_min", "ad_mode"].includes(k)) continue;
      const label = LABELS[k as keyof CompanyFilter] ? t(LABELS[k as keyof CompanyFilter]!) : k;
      const text = Array.isArray(v) ? v.map((x) => value(k, String(x))).join(", ")
        : typeof v === "boolean" ? t(v ? "common.yes" : "common.no") : value(k, String(v));
      out.push(`${label}: ${text}${k === "ad_platforms" && c.ad_mode === "all" ? ` (${t("companies.f.adModeAll")})` : ""}`);
    }
    return out;
  };
}

/** Toolbar menu on Companies: apply a saved filter in one click, or go to the management page. */
export function SavedFiltersMenu({ activeId, onApply }: { activeId: string | null; onApply: (f: SavedFilter) => void }) {
  const t = useTranslations();
  const router = useRouter();
  const { data } = useSavedFilters();
  const active = data?.find((f) => f.id === activeId);
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button size="sm" variant="ghost">
          <Bookmark />{active ? <span className="max-w-40 truncate">{active.name}</span> : t("savedFilters.title")}
          {data?.length && !active ? <span className="num text-muted">({data.length})</span> : null}
        </Button>
      </MenuTrigger>
      <MenuContent align="start">
        <MenuLabel>{t("savedFilters.title")}</MenuLabel>
        {data?.length ? data.map((f) => (
          <MenuItem key={f.id} onSelect={() => onApply(f)}>
            {f.id === activeId ? <Check /> : f.is_pinned ? <Pin /> : <span className="size-4" />}
            <span className="max-w-64 truncate">{f.name}</span>
          </MenuItem>
        )) : <p className="max-w-64 px-2 py-1.5 text-[12px] text-muted">{t("savedFilters.menuEmpty")}</p>}
        <MenuSeparator />
        <MenuItem onSelect={() => router.push("/saved-filters")}><Settings2 />{t("savedFilters.manage")}</MenuItem>
      </MenuContent>
    </Menu>
  );
}
