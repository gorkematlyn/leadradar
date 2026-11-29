"use client";

import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Select as RS } from "radix-ui";
import * as React from "react";
import { InfoTip } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export const inputClass =
  "h-8 w-full rounded-md border border-border bg-surface px-2.5 text-[13px] text-foreground placeholder:text-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn(inputClass, className)} {...props} />,
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn(inputClass, "h-auto min-h-20 py-2 leading-relaxed", className)} {...props} />
  ),
);
Textarea.displayName = "Textarea";

interface OptionItem { value: string; label: React.ReactNode; disabled?: boolean }

function collectOptions(children: React.ReactNode, out: OptionItem[] = []): OptionItem[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const el = child as React.ReactElement<{ value?: string | number; children?: React.ReactNode; disabled?: boolean }>;
    if (el.type === React.Fragment) {
      collectOptions(el.props.children, out);
    } else if (el.type === "option") {
      out.push({ value: String(el.props.value ?? ""), label: el.props.children, disabled: el.props.disabled });
    }
  });
  return out;
}

const EMPTY = "__empty__"; // Radix Select does not accept "" as an item value

type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "value"> & {
  value?: string | number | null;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
};

/**
 * Drop-down in the application's own style (the browser's native list is not themed).
 * Same API as a <select>: pass <option> children, read ``e.target.value`` in onChange.
 */
export function NativeSelect({ value, onChange, children, className, disabled, ...rest }: SelectProps) {
  const options = collectOptions(children);
  const current = value === undefined || value === null ? "" : String(value);
  const selected = options.find((o) => o.value === current);
  return (
    <RS.Root
      value={current === "" ? EMPTY : current}
      disabled={disabled}
      onValueChange={(v) => {
        const next = v === EMPTY ? "" : v;
        onChange?.({ target: { value: next }, currentTarget: { value: next } } as unknown as React.ChangeEvent<HTMLSelectElement>);
      }}
    >
      <RS.Trigger
        aria-label={rest["aria-label"]}
        title={rest.title}
        className={cn(inputClass, "inline-flex items-center justify-between gap-2 text-left data-[placeholder]:text-muted", className)}
      >
        <span className="min-w-0 truncate"><RS.Value>{selected?.label ?? ""}</RS.Value></span>
        <RS.Icon><ChevronDown className="size-3.5 shrink-0 text-muted" /></RS.Icon>
      </RS.Trigger>
      <RS.Portal>
        <RS.Content position="popper" sideOffset={4} collisionPadding={12}
          className="z-50 max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border border-border bg-surface text-[13px] text-foreground shadow-md">
          <RS.ScrollUpButton className="flex h-5 items-center justify-center text-muted"><ChevronUp className="size-3.5" /></RS.ScrollUpButton>
          <RS.Viewport className="p-1">
            {options.map((o) => (
              <RS.Item key={o.value || EMPTY} value={o.value === "" ? EMPTY : o.value} disabled={o.disabled}
                className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-7 pr-2 outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2">
                <RS.ItemIndicator className="absolute left-2 inline-flex"><Check className="size-3.5" /></RS.ItemIndicator>
                <RS.ItemText>{o.label}</RS.ItemText>
              </RS.Item>
            ))}
          </RS.Viewport>
          <RS.ScrollDownButton className="flex h-5 items-center justify-center text-muted"><ChevronDown className="size-3.5" /></RS.ScrollDownButton>
        </RS.Content>
      </RS.Portal>
    </RS.Root>
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-[12px] font-medium text-muted", className)} {...props} />;
}

export function Field({ label, hint, info, error, children, className }: { label: React.ReactNode; hint?: React.ReactNode; info?: React.ReactNode; error?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", error && "[&_input]:border-danger [&_textarea]:border-danger", className)} data-invalid={error ? "" : undefined}>
      <span className="flex items-center gap-1"><Label className={error ? "text-danger" : undefined}>{label}</Label>{info ? <InfoTip>{info}</InfoTip> : null}</span>
      {children}
      {error ? <p role="alert" className="text-[12px] text-danger">{error}</p> : null}
      {hint ? <p className="text-[12px] text-muted">{hint}</p> : null}
    </div>
  );
}
