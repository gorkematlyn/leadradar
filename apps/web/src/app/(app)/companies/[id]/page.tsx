"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { CompanyView } from "@/components/company/company-view";

export default function CompanyPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Suspense>
      <CompanyView id={id} />
    </Suspense>
  );
}
