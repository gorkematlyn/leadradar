"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { CompanyView } from "@/components/company/company-view";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";

/** The complete company page (all tabs) in a large dialog, so the current page is not left. */
export function CompanyDialog({ id, onOpenChange }: { id: string | null; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations();
  return (
    <Dialog open={id !== null} onOpenChange={onOpenChange} size="xl" title={t("crm.companyCard")}
      footer={<>
        <Button onClick={() => onOpenChange(false)}>{t("common.close")}</Button>
        {id ? <Button variant="primary" asChild><Link href={`/companies/${id}`}>{t("crm.openCompany")}</Link></Button> : null}
      </>}>
      {id ? <Suspense><CompanyView key={id} id={id} embedded onClosed={() => onOpenChange(false)} /></Suspense> : null}
    </Dialog>
  );
}
