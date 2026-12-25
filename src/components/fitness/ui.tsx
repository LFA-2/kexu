"use client";

import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog } from "@base-ui/react/dialog";
import { Drawer } from "@base-ui/react/drawer";
import type { PadKey } from "@/lib/keypad";
import { cn } from "@/lib/utils";
import { ChevronDown, Delete, Minus, Plus, Search, X } from "lucide-react";

/** Fast repeated taps must not zoom the page or select text on iOS. */
export const TAP = "touch-manipulation select-none [-webkit-touch-callout:none]";

const EASE = "ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none";

/* ---------- Surfaces ---------- */

/** Keeps the last shown value so a sheet can slide away with its content still in place. */
export function useSheet<T>() {
  const [state, setState] = useState<{ open: boolean; data: T | null }>({ open: false, data: null });
  const show = useCallback((data: T) => setState({ open: true, data }), []);
  const hide = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  return { ...state, show, hide };
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  action,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Top right corner */
  action?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Drawer.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Drawer.Portal>
        <Drawer.Backdrop
          className={`fixed inset-0 z-50 bg-black opacity-[calc(0.4*(1-var(--drawer-swipe-progress)))] transition-opacity duration-300 data-starting-style:opacity-0 data-ending-style:opacity-0 data-swiping:duration-0 ${EASE}`}
        />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
          <Drawer.Popup
            className={`-mb-12 flex max-h-[calc(88dvh+3rem)] w-full max-w-lg flex-col rounded-t-3xl bg-popover pb-12 text-popover-foreground shadow-2xl outline-none [transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-300 data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)] data-swiping:select-none data-swiping:duration-0 ${EASE}`}
          >
            <div className="shrink-0 px-5 pt-2.5">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" />
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <Drawer.Title className="font-display text-xl leading-tight text-ink">{title}</Drawer.Title>
                  {description && (
                    <Drawer.Description className="mt-1 text-sm text-muted-foreground">{description}</Drawer.Description>
                  )}
                </div>
                {action}
              </div>
            </div>
            <Drawer.Content className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 pt-4">
              {children}
            </Drawer.Content>
            {footer && <div className="shrink-0 border-t border-border/60 px-5 pt-3">{footer}</div>}
            <div className="h-[max(1rem,env(safe-area-inset-bottom))] shrink-0" />
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** A page on top of everything: full screen on a phone, a tall panel on a computer. */
export function FullScreen({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  /** Escape, or a click outside on a computer */
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop
          className={`fixed inset-0 z-50 bg-black/40 transition-opacity duration-300 data-starting-style:opacity-0 data-ending-style:opacity-0 ${EASE}`}
        />
        <Dialog.Popup
          aria-label={label}
          className={`fixed inset-0 z-50 flex flex-col overflow-hidden bg-background text-ink outline-none transition-[translate] duration-300 data-starting-style:translate-y-full data-ending-style:translate-y-full sm:inset-y-5 sm:mx-auto sm:max-w-xl sm:rounded-3xl sm:shadow-2xl ${EASE}`}
        >
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Title bar for FullScreen pages. */
export function ScreenBar({
  title,
  subtitle,
  onClose,
  action,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  action?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-border/60 bg-card px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <IconButton label="關閉" onClick={onClose}>
        <X />
      </IconButton>
      <div className="min-w-0 flex-1 text-center">
        <p className="truncate font-medium text-ink">{title}</p>
        {subtitle && <p className="truncate text-xs tabular-nums text-muted-foreground">{subtitle}</p>}
      </div>
      {action ?? <span className="size-11" />}
    </div>
  );
}

export function Confirm({
  open,
  onClose,
  title,
  body,
  actions,
  cancel = "取消",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body?: ReactNode;
  actions: { label: string; danger?: boolean; onClick: () => void }[];
  cancel?: string;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0" />
        <AlertDialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-3rem)] max-w-xs -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-popover p-5 text-center text-popover-foreground shadow-2xl outline-none transition-[opacity,scale] duration-150 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0">
          <AlertDialog.Title className="font-display text-lg text-ink">{title}</AlertDialog.Title>
          {body && (
            <AlertDialog.Description className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {body}
            </AlertDialog.Description>
          )}
          <div className="mt-5 grid gap-2">
            {actions.map((a) => (
              <BigButton
                key={a.label}
                tone={a.danger ? "danger" : "primary"}
                onClick={() => {
                  onClose();
                  a.onClick();
                }}
              >
                {a.label}
              </BigButton>
            ))}
            <BigButton tone="plain" onClick={onClose}>
              {cancel}
            </BigButton>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/* ---------- Buttons ---------- */

const BIG = {
  primary: "bg-primary text-primary-foreground",
  plain: "bg-wash text-ink",
  outline: "border border-border bg-card text-ink",
  danger: "bg-destructive/12 text-destructive",
};

export function BigButton({
  tone = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { tone?: keyof typeof BIG }) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-medium outline-none transition-[opacity,scale] focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98] active:opacity-85 disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-5 [&_svg]:shrink-0",
        TAP,
        BIG[tone],
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({ label, className, ...props }: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full text-ink outline-none transition-colors hover:bg-wash focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-wash disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-5",
        TAP,
        className,
      )}
      {...props}
    />
  );
}

export function Chip({
  active,
  className,
  ...props
}: ComponentProps<"button"> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
        TAP,
        active ? "border-chip bg-chip font-medium text-chip-foreground" : "border-border bg-card text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-xl bg-wash p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-8 flex-1 whitespace-nowrap rounded-[10px] px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP} ${
            value === o.value ? "bg-card font-medium text-ink shadow-sm" : "text-muted-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Reacts on touch-down and keeps going while held, like the keys of a real counter. */
export function HoldButton({
  onStep,
  ...props
}: Omit<ComponentProps<"button">, "onClick"> & { onStep: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  const stop = () => clearTimeout(timer.current);
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        stop();
        step.current();
        const again = (wait: number) => {
          timer.current = setTimeout(() => {
            step.current();
            again(Math.max(55, wait * 0.85));
          }, wait);
        };
        timer.current = setTimeout(() => again(140), 380);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      // Keyboard and assistive tech fire a click without a pointer.
      onClick={(e) => e.detail === 0 && step.current()}
      {...props}
    />
  );
}

/** − value ＋. With `onOpen` the value itself is a button too, for typing the number. */
export function Stepper({
  label,
  value,
  unit,
  onMinus,
  onPlus,
  onOpen,
}: {
  label: string;
  value: string;
  unit: string;
  onMinus: () => void;
  onPlus: () => void;
  onOpen?: () => void;
}) {
  const side = `flex w-12 shrink-0 items-center justify-center text-ink outline-none active:bg-border/60 focus-visible:bg-border/60 [&_svg]:size-5 ${TAP}`;
  return (
    <div className="flex h-14 min-w-0 flex-1 overflow-hidden rounded-2xl bg-wash">
      <HoldButton className={side} aria-label={`${label}減少`} onStep={onMinus}>
        <Minus />
      </HoldButton>
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        aria-label={`${label} ${value} ${unit}${onOpen ? "，點一下輸入" : ""}`}
        className={`flex min-w-0 flex-1 items-center justify-center text-ink outline-none focus-visible:bg-border/40 ${TAP}`}
      >
        <span className="flex items-baseline gap-0.5">
          <span className="text-2xl font-medium leading-none tabular-nums">{value}</span>
          <span className="text-xs text-muted-foreground">{unit}</span>
        </span>
      </button>
      <HoldButton className={side} aria-label={`${label}增加`} onStep={onPlus}>
        <Plus />
      </HoldButton>
    </div>
  );
}

/* ---------- Number pad ---------- */

export type PadTab = { key: string; label: string; text: string; unit: string };

/** Our own keys: bigger than the system keyboard, always in the same place, and they never cover the set. */
export function NumberPad({
  tabs,
  active,
  onTab,
  onKey,
  decimals = false,
  step,
  onStep,
  last,
  onLast,
  hint,
  next,
  onClose,
}: {
  tabs: PadTab[];
  active: string;
  onTab: (key: string) => void;
  onKey: (key: PadKey) => void;
  decimals?: boolean;
  step: number;
  onStep: (dir: 1 | -1) => void;
  /** Shortcut that fills in last time's number */
  last?: string;
  onLast?: () => void;
  hint?: ReactNode;
  next: { label: ReactNode; done?: boolean; disabled?: boolean; onPress: () => void };
  /** Leave out when the pad is the whole sheet, which closes by itself */
  onClose?: () => void;
}) {
  const live = useRef({ tabs, active, onTab, onKey, onStep, next, onClose });
  useEffect(() => {
    live.current = { tabs, active, onTab, onKey, onStep, next, onClose };
  });
  // Real keyboards work too.
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || target?.matches?.("input, textarea, select")) return;
      const p = live.current;
      if (/^[0-9.]$/.test(e.key)) p.onKey(e.key as PadKey);
      else if (e.key === "Backspace") p.onKey("back");
      else if (e.key === "ArrowUp") p.onStep(1);
      else if (e.key === "ArrowDown") p.onStep(-1);
      else if (e.key === "Enter" && !p.next.disabled) p.next.onPress();
      else if (e.key === "Tab") {
        const i = p.tabs.findIndex((t) => t.key === p.active);
        p.onTab(p.tabs[(i + (e.shiftKey ? p.tabs.length - 1 : 1)) % p.tabs.length].key);
      } else if (e.key === "Escape" && p.onClose) p.onClose();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onDown, true);
    return () => window.removeEventListener("keydown", onDown, true);
  }, []);

  const key = `flex h-12 items-center justify-center rounded-xl outline-none transition-colors duration-75 disabled:opacity-30 ${TAP}`;
  const digit = `${key} bg-card text-2xl text-ink shadow-[0_1px_0_var(--border)] active:bg-border`;
  const side = `${key} bg-wash text-sm font-medium text-ink active:bg-border`;
  const digits = (keys: PadKey[]) =>
    keys.map((k) => (
      <button
        key={k}
        type="button"
        className={digit}
        onPointerDown={(e) => e.button === 0 && onKey(k)}
        onClick={(e) => e.detail === 0 && onKey(k)}
      >
        {k}
      </button>
    ));

  return (
    <div data-numpad>
      <div className="mb-2 flex items-stretch gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={t.key === active}
            onClick={() => onTab(t.key)}
            className={`flex h-13 min-w-0 flex-1 flex-col items-center justify-center rounded-xl px-1 outline-none ${TAP} ${
              t.key === active ? "bg-card ring-2 ring-primary ring-inset" : "bg-wash"
            }`}
          >
            <span className="text-[11px] leading-tight text-muted-foreground">{t.label}</span>
            <span className="flex min-w-0 items-baseline gap-0.5 leading-none">
              <span className="text-xl font-medium leading-none tabular-nums text-ink">{t.text || "–"}</span>
              <span className="text-[11px] text-muted-foreground">{t.unit}</span>
            </span>
          </button>
        ))}
        {onClose && (
          <IconButton label="收起鍵盤" onClick={onClose} className="h-13 rounded-xl bg-wash">
            <ChevronDown />
          </IconButton>
        )}
      </div>
      {hint && <p className="mb-2 truncate text-center text-xs text-muted-foreground">{hint}</p>}
      <div className="grid grid-cols-[1fr_1fr_1fr_1.25fr] gap-1.5">
        {digits(["1", "2", "3"])}
        <HoldButton className={side} onStep={() => onStep(1)}>
          ＋{step}
        </HoldButton>
        {digits(["4", "5", "6"])}
        <HoldButton className={side} onStep={() => onStep(-1)}>
          −{step}
        </HoldButton>
        {digits(["7", "8", "9"])}
        <button type="button" className={side} disabled={!onLast} onClick={onLast}>
          <span className="truncate px-1">{last ? `上次 ${last}` : "上次 —"}</span>
        </button>
        <button
          type="button"
          className={digit}
          disabled={!decimals}
          onPointerDown={(e) => e.button === 0 && onKey(".")}
          onClick={(e) => e.detail === 0 && onKey(".")}
        >
          .
        </button>
        {digits(["0"])}
        <HoldButton className={`${side} text-lg`} aria-label="刪除" onStep={() => onKey("back")}>
          <Delete className="size-5" />
        </HoldButton>
        <button
          type="button"
          disabled={next.disabled}
          onClick={next.onPress}
          className={`${key} text-base font-medium active:opacity-80 ${
            next.done ? "bg-primary text-primary-foreground" : "bg-chip text-chip-foreground"
          }`}
        >
          {next.label}
        </button>
      </div>
    </div>
  );
}

/* ---------- Small pieces ---------- */

/** Reports finished words only, so a list does not jump around while 注音 is being composed. */
export function SearchBox({
  placeholder,
  onQuery,
  className = "",
}: {
  placeholder: string;
  onQuery: (query: string) => void;
  className?: string;
}) {
  const [text, setText] = useState("");
  const composing = useRef(false);
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        placeholder={placeholder}
        aria-label={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (!composing.current) onQuery(e.target.value.trim());
        }}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(e) => {
          composing.current = false;
          onQuery(e.currentTarget.value.trim());
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
        }}
        className="h-11 w-full rounded-xl bg-wash pl-10 pr-10 text-base text-ink outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      />
      {text && (
        <button
          type="button"
          aria-label="清除搜尋"
          onClick={() => {
            setText("");
            onQuery("");
          }}
          className={`absolute right-0 top-0 flex size-11 items-center justify-center text-muted-foreground ${TAP}`}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/** Routine or muscle color; lifted on the black theme (see .tone in globals.css). */
export function Tone({ color, className = "size-2.5 rounded-full" }: { color: string; className?: string }) {
  return <span className={`tone shrink-0 ${className}`} style={{ "--tone": color } as React.CSSProperties} />;
}

/** One action in a sheet. */
export function SheetRow({
  icon,
  label,
  hint,
  danger = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-13 w-full items-center gap-3.5 rounded-xl px-2 py-2 text-left outline-none active:bg-wash focus-visible:bg-wash [&_svg]:size-5 [&_svg]:shrink-0 ${TAP} ${
        danger ? "text-destructive" : "text-ink"
      }`}
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm leading-relaxed text-muted-foreground">
      {children}
    </p>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex min-h-12 w-full items-center gap-3 text-left outline-none ${TAP}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-ink">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors ${checked ? "bg-primary" : "bg-border"}`}>
        <span
          className={`block size-6 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`}
        />
      </span>
    </button>
  );
}
