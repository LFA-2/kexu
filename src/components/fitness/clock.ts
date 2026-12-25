"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toDateKey } from "@/lib/dates";
import { readDevicePrefs, subscribeDevicePrefs } from "@/lib/device";

/* One shared clock, so only the small pieces showing a time re-render, not the whole workout. */
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function tick() {
  now = Date.now();
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) {
    now = Date.now();
    timer = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
  }
  return () => {
    listeners.delete(fn);
    if (listeners.size > 0) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", tick);
  };
}

const idle = () => () => {};

function snapshot() {
  // Nobody is listening yet: catch up first, so a new timer never flashes an old time.
  if (listeners.size === 0 && Date.now() - now > 1000) now = Date.now();
  return now;
}

/** Current time in ms, refreshed four times a second while mounted. */
export function useNow(running = true) {
  return useSyncExternalStore(running ? subscribe : idle, snapshot, () => 0);
}

const dayKey = () => toDateKey(new Date());

function subscribeDay(fn: () => void) {
  const t = setInterval(fn, 30_000);
  document.addEventListener("visibilitychange", fn);
  return () => {
    clearInterval(t);
    document.removeEventListener("visibilitychange", fn);
  };
}

/** Today's date, also when the app is still open tomorrow. */
export function useToday() {
  return useSyncExternalStore(subscribeDay, dayKey, dayKey);
}

export function useDevicePrefs() {
  return useSyncExternalStore(subscribeDevicePrefs, readDevicePrefs, readDevicePrefs);
}

/** Keeps the screen on while a workout is showing (iPhone: iOS 18.4 or later from the Home Screen). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let ended = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (ended) void lock.release();
      } catch {
        // low battery or not allowed: the screen just dims as usual
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      ended = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
