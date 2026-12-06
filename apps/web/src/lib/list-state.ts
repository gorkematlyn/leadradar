"use client";

import { useEffect, useState } from "react";

/** The Companies list keeps its filter, page and sort in the URL. The last one is also kept for this browser tab,
 * so that the breadcrumb, the sidebar link and Back all return to the same list. */
const KEY = "leadradar.companies.search";

export function rememberCompaniesSearch(search: string) {
  try { window.sessionStorage.setItem(KEY, search); } catch { /* storage unavailable */ }
}

export function lastCompaniesSearch(): string {
  try { return window.sessionStorage.getItem(KEY) ?? ""; } catch { return ""; }
}

/** `/companies` with the last filter applied; plain `/companies` on the server render. */
export function useCompaniesHref(): string {
  const [href, setHref] = useState("/companies");
  useEffect(() => {
    const s = lastCompaniesSearch();
    // Read after mount so the server and client render the same link.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (s) setHref(`/companies?${s}`);
  }, []);
  return href;
}
