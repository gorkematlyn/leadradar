"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef, RowSelectionState } from "@tanstack/react-table";
import { ChevronDown, Copy, Download, FileUp, Filter as FilterIcon, ListChecks, Plus, Save, Search, ShieldAlert, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AnalysisBadge, CountryLabel, CrmBadge, DateText, IndustryLabel, PageHeader, PlatformChips, ScoreValue, TagChip, WebsiteStatusBadge,
} from "@/components/app/bits";
import { activeFilterCount, CompanyFilters } from "@/components/app/company-filters";
import { CsvImportDialog, NewCompanyDialog, TrashDialog } from "@/components/app/company-dialogs";
import { DataTable } from "@/components/app/data-table";
import { cleanFilter, sameFilter, type SavedFilter, SavedFiltersMenu, useDescribeFilter, useSavedFilters } from "@/components/app/saved-filters";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { Dialog, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/overlay";
import { useAccountPref } from "@/hooks/use-account-pref";
import { useApi, useErrorMessage } from "@/hooks/use-api";
import { useCrmStatusOptions, useLocalizedName, useSortByName, useTags } from "@/hooks/use-catalog";
import { api, download } from "@/lib/api";
import { lastCompaniesSearch, rememberCompaniesSearch } from "@/lib/list-state";
import type { CompanyFilter, CompanyRow } from "@/lib/types";

const PAGE_SIZE = 50;

/** CRM status, changeable straight from the list. */
function StatusCell({ row }: { row: CompanyRow }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const err = useErrorMessage();
  const options = useCrmStatusOptions();
  if (row.do_not_contact) return <CrmBadge status={row.crm_status} />;
  const set = async (status: string) => {
    if (status === row.crm_status) return;
    try {
      await api(`/companies/${row.id}`, { method: "PATCH", body: { crm_status: status } });
      ["companies", "company", "company-facets", "crm", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    } catch (e) {
      toast.error(err(e));
    }
  };
  return (
    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Menu>
        <MenuTrigger asChild>
          <button type="button" title={t("company.editCrmStatus")} className="inline-flex items-center gap-0.5 rounded-sm hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring">
            <CrmBadge status={row.crm_status} /><ChevronDown className="size-3 text-muted" />
          </button>
        </MenuTrigger>
        <MenuContent align="start">
          <MenuLabel>{t("company.editCrmStatus")}</MenuLabel>
          {options.map((s) => <MenuItem key={s.value} onSelect={() => set(s.value)}>{row.crm_status === s.value ? "• " : ""}{s.label}</MenuItem>)}
        </MenuContent>
      </Menu>
    </span>
  );
}

function CompaniesView() {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const errorMessage = useErrorMessage();
  const { data: tags } = useTags();
  const sortTags = useSortByName();
  const tagName = useLocalizedName();
  const statusOptions = useCrmStatusOptions();
  const { data: quality } = useApi<{ counts: Record<string, number> }>(["quality", "count"], "/companies/quality/items?page_size=1");
  const held = quality?.counts.all ?? 0;
  // The list state lives in the URL, so returning from a company page (Back) restores it.
  // Opened without any list parameters (breadcrumb, sidebar): the last list of this browser tab is restored.
  const initial = useMemo(() => {
    const own = ["filter", "page", "sort", "saved"].some((k) => params.has(k));
    const p = own || typeof window === "undefined" ? params : new URLSearchParams(lastCompaniesSearch());
    let f: CompanyFilter = {};
    try { f = JSON.parse(p.get("filter") ?? "{}"); } catch { /* ignore malformed */ }
    return { filter: f, page: Math.max(1, Number(p.get("page")) || 1),
      sort: { id: p.get("sort") || "score", desc: p.get("dir") !== "asc" } };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [filter, setFilter] = useState<CompanyFilter>(initial.filter);
  const filterRef = useRef(filter);
  useEffect(() => { filterRef.current = filter; }, [filter]);
  const [q, setQ] = useState(initial.filter.q ?? "");
  const [showFilters, setShowFilters] = useAccountPref("companies.showFilters", false);
  const [page, setPage] = useState(initial.page);
  const [sort, setSort] = useState(initial.sort);
  const [trashOpen, setTrashOpen] = useState(false);
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [newOpen, setNewOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [bulk, setBulk] = useState<{ action: string; scope: "selection" | "filter"; tag?: string; status?: string } | null>(null);

  // Saved filters: ?saved=<id> (from the Saved filters page) applies one once the list has loaded.
  const { data: saved } = useSavedFilters();
  const [pendingSaved, setPendingSaved] = useState<string | null>(() => params.get("saved"));
  const [activeSaved, setActiveSaved] = useState<string | null>(null);
  const activeFilter = saved?.find((x) => x.id === activeSaved) ?? null;
  const applySaved = (s: SavedFilter) => {
    const f = cleanFilter(s.filters);
    setFilter(f);
    setQ(f.q ?? "");
    setPage(1);
    setActiveSaved(s.id);
  };
  // A link with ?filter=… (e.g. from the Tags page) replaces the current filter.
  const urlFilter = params.get("filter");
  useEffect(() => {
    if (!urlFilter) return;
    try {
      const f = JSON.parse(urlFilter) as CompanyFilter;
      setFilter((cur) => (JSON.stringify(cur) === urlFilter ? cur : f));
    } catch { /* ignore malformed */ }
  }, [urlFilter]);
  useEffect(() => {
    const sp = new URLSearchParams();
    const clean = Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)));
    if (Object.keys(clean).length) sp.set("filter", JSON.stringify(clean));
    if (page > 1) sp.set("page", String(page));
    if (sort.id !== "score" || !sort.desc) { sp.set("sort", sort.id); sp.set("dir", sort.desc ? "desc" : "asc"); }
    const next = sp.toString();
    rememberCompaniesSearch(next);
    if (next !== window.location.search.replace(/^\?/, "")) router.replace(`/companies${next ? `?${next}` : ""}`, { scroll: false });
  }, [filter, page, sort, router]);
  useEffect(() => {
    if (!pendingSaved || !saved) return;
    const s = saved.find((x) => x.id === pendingSaved);
    if (s) applySaved(s); else toast.error(t("savedFilters.notFound"));
    setPendingSaved(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, pendingSaved]);
  useEffect(() => {
    const h = setTimeout(() => {
      if ((filterRef.current.q ?? "") === q) return; // unchanged (e.g. on load): keep the page
      setFilter((f) => ({ ...f, q: q || undefined }));
      setPage(1);
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  const body = useMemo(() => ({ filter, sort: sort.id, direction: sort.desc ? "desc" : "asc", page, page_size: PAGE_SIZE }), [filter, sort, page]);
  const { data, isLoading, isFetching } = useApi<{ total: number; items: CompanyRow[] }>(["companies", body], "/companies/query", { body, method: "POST" });
  const selectedIds = Object.keys(selection).filter((k) => selection[k]);

  const columns = useMemo<ColumnDef<CompanyRow, unknown>[]>(() => [
    {
      id: "name", header: t("companies.col.company"), size: 240,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-2">
          <Link href={`/companies/${row.original.id}`} className="truncate font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{row.original.name}</Link>
          {row.original.do_not_contact ? <Badge tone="danger">DNC</Badge> : null}
          {row.original.industry_confidence === "review" ? <Badge>?</Badge> : null}
        </div>
      ),
    },
    { id: "website", header: t("companies.col.website"), size: 180, cell: ({ row }) => {
      const r = row.original;
      // Shared platforms (Facebook page, Linktree …) have no own domain: show the host instead.
      const shown = r.domain ?? (r.website ? r.website.replace(/^https?:\/\/(www\.)?/, "").split(/[/?#]/)[0] : null);
      return shown ? <span className="num text-[12px] text-muted" title={r.website ?? undefined}>{shown}</span> : <span className="text-muted">—</span>;
    } },
    { id: "country", header: t("companies.col.country"), size: 140, cell: ({ row }) => <CountryLabel code={row.original.country} /> },
    { id: "city", header: t("companies.col.city"), size: 120, cell: ({ row }) => row.original.city ?? <span className="text-muted">—</span> },
    { id: "industry", header: t("companies.col.industry"), size: 150, cell: ({ row }) => <IndustryLabel industryKey={row.original.industry} /> },
    { id: "score", header: t("companies.col.leadScore"), size: 90, cell: ({ row }) => <ScoreValue score={row.original.lead_score} provisional={row.original.final_score === null && row.original.lead_score !== null} /> },
    { id: "confidence", header: t("companies.col.confidence"), size: 90, cell: ({ row }) => <span className="num text-muted">{row.original.confidence ?? "—"}</span> },
    { id: "website_status", header: t("companies.col.websiteStatus"), size: 150, cell: ({ row }) => <WebsiteStatusBadge status={row.original.website_status} /> },
    { id: "advertising", header: t("companies.col.advertising"), size: 140, cell: ({ row }) => <PlatformChips platforms={row.original.advertising_platforms} /> },
    {
      id: "services", header: t("companies.col.services"), size: 200,
      cell: ({ row }) => row.original.services.length ? (
        <span className="flex flex-wrap gap-1">{row.original.services.map((s) => <Badge key={s.key}>{t(`services.${s.key}`)}{s.provisional ? "*" : ""}</Badge>)}</span>
      ) : <span className="text-muted">—</span>,
    },
    { id: "tags", header: t("companies.col.tags"), size: 160, cell: ({ row }) => <span className="flex flex-wrap gap-1">{row.original.tags.map((x) => <TagChip key={x.id} tag={x} />)}</span> },
    { id: "crm_status", header: t("companies.col.crmStatus"), size: 150, cell: ({ row }) => <StatusCell row={row.original} /> },
    { id: "analysis_status", header: t("companies.col.analysisStatus"), size: 130, cell: ({ row }) => <AnalysisBadge status={row.original.analysis_status} /> },
    { id: "last_audit", header: t("companies.col.lastAudit"), size: 120, cell: ({ row }) => <DateText value={row.original.last_audit_at} /> },
  ], [t]);

  const runBulk = async () => {
    if (!bulk) return;
    const payload: Record<string, unknown> = bulk.scope === "filter" ? { filter: { ...filter, q: q || undefined }, action: bulk.action } : { ids: selectedIds, action: bulk.action };
    if (bulk.action === "add_tags" || bulk.action === "remove_tags") payload.tag_ids = bulk.tag ? [bulk.tag] : [];
    if (bulk.action === "set_status") payload.status = bulk.status;
    try {
      const res = await api<{ affected: number; jobs: number; skipped: number }>("/companies/bulk", { body: payload });
      if (bulk.action === "audit_quick" || bulk.action === "audit_full") {
        toast.success(t("companies.bulk.auditsQueued", { count: res.jobs }), {
          description: res.skipped ? t("companies.bulk.auditsSkipped", { count: res.skipped }) : undefined,
          action: { label: t("nav.jobs"), onClick: () => router.push("/jobs") } });
      } else toast.success(bulk.action === "delete" ? t("companies.trash.moved", { count: res.affected }) : t("companies.bulk.done", { count: res.affected }));
      qc.invalidateQueries({ queryKey: ["company-facets"] });
      qc.invalidateQueries({ queryKey: ["companies-trash"] });
      setBulk(null);
      setSelection({});
      qc.invalidateQueries({ queryKey: ["companies"] });
      qc.invalidateQueries({ queryKey: ["tags"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  // Saving under an existing name overwrites that filter (the dialog says so).
  const describe = useDescribeFilter();
  const sameName = saved?.find((x) => x.name.trim().toLocaleLowerCase() === saveName.trim().toLocaleLowerCase()) ?? null;
  const openSave = () => { setSaveName(activeFilter?.name ?? ""); setSaveOpen(true); };
  const saveFilter = async (target: SavedFilter | null = sameName) => {
    const filters = cleanFilter({ ...filter, q: q || undefined });
    try {
      let id = target?.id;
      if (target) await api(`/saved-filters/${target.id}`, { method: "PUT", body: { name: saveName.trim() || target.name, description: target.description, is_pinned: target.is_pinned, filters } });
      else id = (await api<{ id: string }>("/saved-filters", { body: { name: saveName.trim(), filters } })).id;
      toast.success(t(target ? "savedFilters.updated" : "savedFilters.created", { name: saveName.trim() || target?.name || "" }), {
        action: { label: t("savedFilters.manage"), onClick: () => router.push("/saved-filters") } });
      setActiveSaved(id ?? null);
      setSaveOpen(false);
      setSaveName("");
      qc.invalidateQueries({ queryKey: ["saved-filters"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const count = activeFilterCount(filter);
  const targetCount = bulk?.scope === "filter" ? Math.min(data?.total ?? 0, 5000) : selectedIds.length;
  const BulkItems = ({ scope }: { scope: "selection" | "filter" }) => {
    const pick = (action: string, extra: Partial<NonNullable<typeof bulk>> = {}) => () => setBulk({ action, scope, ...extra });
    return (
      <MenuContent align="start">
        <MenuLabel>{scope === "filter" ? t("companies.applyToAll", { count: data?.total ?? 0 }) : t("companies.applyToSelection", { count: selectedIds.length })}</MenuLabel>
        <MenuItem onSelect={pick("audit_quick")}>{t("companies.bulk.auditQuick")}</MenuItem>
        <MenuItem onSelect={pick("audit_full")}>{t("companies.bulk.auditFull")}</MenuItem>
        <MenuItem onSelect={pick("research_ads")}>{t("companies.bulk.researchAds")}</MenuItem>
        <MenuItem onSelect={pick("recalculate")}>{t("companies.bulk.recalculate")}</MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={pick("add_tags")}>{t("companies.bulk.addTags")}</MenuItem>
        <MenuItem onSelect={pick("remove_tags")}>{t("companies.bulk.removeTags")}</MenuItem>
        <MenuItem onSelect={pick("set_status", { status: statusOptions.find((s) => s.value !== "new")?.value ?? statusOptions[0]?.value })}>{t("companies.bulk.setStatus")}</MenuItem>
        <MenuItem onSelect={pick("confirm_industry")}>{t("companies.bulk.confirmIndustry")}</MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={pick("watch")}>{t("companies.bulk.watch")}</MenuItem>
        <MenuItem onSelect={pick("unwatch")}>{t("companies.bulk.unwatch")}</MenuItem>
        <MenuItem onSelect={pick("archive")}>{t("companies.bulk.archive")}</MenuItem>
        <MenuItem onSelect={pick("unarchive")}>{t("companies.bulk.unarchive")}</MenuItem>
        <MenuItem danger onSelect={pick("do_not_contact")}>{t("companies.bulk.dnc")}</MenuItem>
        <MenuSeparator />
        <MenuItem danger onSelect={pick("delete")}><Trash2 />{t("companies.bulk.delete")}</MenuItem>
      </MenuContent>
    );
  };
  return (
    <>
      <PageHeader
        title={t("companies.title")}
        description={t("companies.subtitle")}
        actions={
          <>
            <Button size="sm" asChild>
              <Link href="/companies/review"><ShieldAlert />{t("quality.title")}{held ? <span className="num rounded-sm bg-warning/15 px-1 text-[11px] text-warning">{held}</span> : null}</Link>
            </Button>
            <Button size="sm" asChild><Link href="/companies/duplicates"><Copy />{t("companies.duplicates")}</Link></Button>
            <Button size="sm" onClick={() => setTrashOpen(true)}><Trash2 />{t("companies.trash.title")}</Button>
            <Button size="sm" onClick={() => setCsvOpen(true)}><FileUp />{t("companies.importCsv")}</Button>
            <Menu>
              <MenuTrigger asChild><Button size="sm"><Download />{t("companies.export")}</Button></MenuTrigger>
              <MenuContent>
                <MenuItem onSelect={() => download("/companies/export", body, "leadradar-contacts.csv", { purpose: "contact" }).catch((e) => toast.error(errorMessage(e)))}>{t("companies.exportContacts")}</MenuItem>
                <MenuItem onSelect={() => download("/companies/export", body, "leadradar-analysis.csv", { purpose: "analysis" }).catch((e) => toast.error(errorMessage(e)))}>{t("companies.exportAnalysis")}</MenuItem>
              </MenuContent>
            </Menu>
            <Button size="sm" variant="primary" onClick={() => setNewOpen(true)}><Plus />{t("companies.addCompany")}</Button>
          </>
        }
      />
      {showFilters ? (
        <Card className="mb-3 p-3">
          <CompanyFilters value={filter} onChange={(f) => { setFilter(f); setPage(1); }} />
        </Card>
      ) : null}
      <DataTable<CompanyRow>
        id="companies"
        columns={columns}
        data={data?.items ?? []}
        total={data?.total ?? 0}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        sort={sort}
        onSortChange={(s) => { setSort(s); setPage(1); }}
        sortable={["name", "score", "confidence", "last_audit", "country", "city", "crm_status", "analysis_status"]}
        loading={isLoading || isFetching}
        selectable
        selection={selection}
        onSelectionChange={setSelection}
        getRowId={(r) => r.id}
        onRowClick={(r) => router.push(`/companies/${r.id}`)}
        empty={<EmptyState title={t("companies.empty")} description={t("companies.emptyHint")} />}
        toolbar={
          <>
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-2 top-2 size-4 text-muted" />
              <Input className="pl-8" placeholder={t("companies.searchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("common.search")} />
            </div>
            <Button size="sm" variant={showFilters ? "primary" : "secondary"} onClick={() => setShowFilters(!showFilters)}>
              <FilterIcon />{t("common.filters")}{count ? <span className="num">({count})</span> : null}
            </Button>
            {count ? <Button size="sm" variant="ghost" onClick={() => { setFilter({}); setQ(""); setActiveSaved(null); }}>{t("common.clear")}</Button> : null}
            <SavedFiltersMenu activeId={activeSaved} onApply={applySaved} />
            {activeFilter && !sameFilter(activeFilter.filters, { ...filter, q: q || undefined }) ? (
              <Button size="sm" variant="ghost" onClick={() => { setSaveName(activeFilter.name); void saveFilter(activeFilter); }}
                title={t("savedFilters.updateHint", { name: activeFilter.name })}><Save />{t("savedFilters.update")}</Button>
            ) : null}
            <Button size="sm" variant="ghost" disabled={!count} title={count ? undefined : t("savedFilters.nothingToSave")} onClick={openSave}><Save />{t("companies.saveFilter")}</Button>
            {selectedIds.length ? (
              <Menu>
                <MenuTrigger asChild><Button size="sm">{t("companies.applyToSelection", { count: selectedIds.length })}<ChevronDown /></Button></MenuTrigger>
                <BulkItems scope="selection" />
              </Menu>
            ) : null}
            {data?.total ? (
              <Menu>
                <MenuTrigger asChild><Button size="sm" variant="ghost" title={t("companies.applyToAllHint")}><ListChecks />{t("companies.applyToAll", { count: data.total })}<ChevronDown /></Button></MenuTrigger>
                <BulkItems scope="filter" />
              </Menu>
            ) : null}
          </>
        }
      />
      <Dialog
        open={bulk !== null}
        onOpenChange={(v) => !v && setBulk(null)}
        title={bulk ? t(`companies.bulk.${{ add_tags: "addTags", remove_tags: "removeTags", set_status: "setStatus", audit_quick: "auditQuick", audit_full: "auditFull", research_ads: "researchAds", recalculate: "recalculate", watch: "watch", unwatch: "unwatch", archive: "archive", unarchive: "unarchive", do_not_contact: "dnc", delete: "delete", confirm_industry: "confirmIndustry" }[bulk.action] ?? "addTags"}`) : ""}
        description={bulk?.scope === "filter" ? t("companies.bulk.filterScope", { count: targetCount }) : t("common.selected", { count: selectedIds.length })}
        footer={<><Button onClick={() => setBulk(null)}>{t("common.cancel")}</Button><Button variant={bulk?.action === "delete" ? "danger" : "primary"} onClick={runBulk}>{bulk?.action === "delete" ? t("companies.bulk.delete") : t("common.apply")}</Button></>}
      >
        {bulk?.action === "add_tags" || bulk?.action === "remove_tags" ? (
          <Field label={t("nav.tags")}>
            <NativeSelect value={bulk.tag ?? ""} onChange={(e) => setBulk({ ...bulk, tag: e.target.value })}>
              <option value="">—</option>
              {sortTags(tags).map((x) => <option key={x.id} value={x.id}>{tagName(x)}</option>)}
            </NativeSelect>
          </Field>
        ) : bulk?.action === "set_status" ? (
          <Field label={t("companies.col.crmStatus")}>
            <NativeSelect value={bulk.status} onChange={(e) => setBulk({ ...bulk, status: e.target.value })}>
              {statusOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </NativeSelect>
          </Field>
        ) : bulk?.action === "delete" ? (
          <p className="text-[13px] text-muted">{t("companies.trash.deleteHint", { count: targetCount })}</p>
        ) : bulk?.action === "audit_quick" || bulk?.action === "audit_full" ? (
          <p className="text-[13px] text-muted">{t("companies.bulk.auditHint", { count: targetCount })}</p>
        ) : bulk?.action === "confirm_industry" ? (
          <p className="text-[13px] text-muted">{t("companies.bulk.confirmIndustryHint")}</p>
        ) : bulk?.action === "do_not_contact" ? (
          <p className="text-[13px] text-muted">{t("company.dncHint")}</p>
        ) : (
          <p className="text-[13px] text-muted">{t("common.areYouSure")}</p>
        )}
      </Dialog>
      <Dialog open={saveOpen} onOpenChange={setSaveOpen} title={t("companies.saveFilter")} description={t("savedFilters.saveHint")}
        footer={<><Button onClick={() => setSaveOpen(false)}>{t("common.cancel")}</Button>
          <Button variant="primary" disabled={!saveName.trim()} onClick={() => saveFilter()}>{sameName ? t("savedFilters.overwrite") : t("common.save")}</Button></>}>
        <div className="grid gap-3">
          <Field label={t("savedFilters.name")} hint={sameName ? t("savedFilters.nameExists") : undefined}>
            <Input autoFocus maxLength={120} value={saveName} onChange={(e) => setSaveName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && saveName.trim()) void saveFilter(); }} />
          </Field>
          <div>
            <p className="mb-1 text-[12px] font-medium text-muted">{t("savedFilters.contents")}</p>
            <ul className="grid gap-0.5 text-[12px]">
              {describe({ ...filter, q: q || undefined }).map((line) => <li key={line}>• {line}</li>)}
            </ul>
          </div>
        </div>
      </Dialog>
      <NewCompanyDialog open={newOpen} onOpenChange={setNewOpen} />
      <CsvImportDialog open={csvOpen} onOpenChange={setCsvOpen} />
      <TrashDialog open={trashOpen} onOpenChange={setTrashOpen} />
    </>
  );
}

export default function CompaniesPage() {
  return (
    <Suspense>
      <CompaniesView />
    </Suspense>
  );
}
