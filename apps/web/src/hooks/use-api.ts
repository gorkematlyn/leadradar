"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { api, ApiError, type ApiOptions } from "@/lib/api";

export function useApi<T>(key: QueryKey, path: string | null, opts?: ApiOptions & { refetchInterval?: number | false | ((data: T | undefined) => number | false) }) {
  const { refetchInterval, ...rest } = opts ?? {};
  return useQuery<T>({
    queryKey: key,
    queryFn: ({ signal }) => api<T>(path as string, { ...rest, signal }),
    enabled: path !== null,
    refetchInterval: typeof refetchInterval === "function" ? (q) => refetchInterval(q.state.data as T | undefined) : refetchInterval,
  });
}

export function useErrorMessage() {
  const t = useTranslations();
  return (err: unknown) => {
    if (err instanceof ApiError) {
      const key = `errors.${err.detail}`;
      if (t.has(key)) return t(key);
      if (err.status === 429) return t("auth.tooMany");
      // Structured details: "code:argument", e.g. "allowed_hosts_missing_current:app.example.com"
      // or "invalid_value:<setting>:invalid_host:<value>".
      const parts = String(err.detail ?? "").split(":");
      if (parts[0] === "invalid_value" && parts.length > 2) {
        const [code, ...rest] = parts.slice(2);
        const value = rest.join(":");
        if (t.has(`errors.${code}_value`)) return t(`errors.${code}_value`, { value });
        return t("errors.invalid_setting", { detail: parts.slice(2).join(":") });
      }
      if (parts.length > 1 && t.has(`errors.${parts[0]}`)) return t(`errors.${parts[0]}`, { value: parts.slice(1).join(":") });
    }
    return t("common.errorGeneric");
  };
}

export function useAction<TBody = unknown, TResult = unknown>(
  fn: (body: TBody) => Promise<TResult>,
  { invalidate = [], success }: { invalidate?: QueryKey[]; success?: string | ((r: TResult) => string | undefined) } = {},
) {
  const qc = useQueryClient();
  const message = useErrorMessage();
  return useMutation<TResult, unknown, TBody>({
    mutationFn: fn,
    onSuccess: (r) => {
      invalidate.forEach((k) => qc.invalidateQueries({ queryKey: k }));
      const msg = typeof success === "function" ? success(r) : success;
      if (msg) toast.success(msg);
    },
    onError: (e) => toast.error(message(e)),
  });
}
