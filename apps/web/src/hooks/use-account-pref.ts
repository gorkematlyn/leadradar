"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { type AuthState, useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";

/**
 * A choice remembered for the account (stored in the database), so it is the same on every
 * browser and device — e.g. the pipeline's Kanban/Table view.
 */
export function useAccountPref<T>(key: string, fallback: T): [T, (v: T) => void] {
  const qc = useQueryClient();
  const { data } = useSession();
  const stored = data?.user?.ui?.[key] as T | undefined;
  const [local, setLocal] = useState<{ value: T } | null>(null);
  const value = local ? local.value : stored ?? fallback;
  const set = (v: T) => {
    setLocal({ value: v });
    qc.setQueryData<AuthState>(["auth"], (old) => (old?.user ? { ...old, user: { ...old.user, ui: { ...(old.user.ui ?? {}), [key]: v } } } : old));
    api("/auth/preferences", { method: "PUT", body: { ui: { [key]: v } } }).catch(() => undefined);
  };
  return [value, set];
}
