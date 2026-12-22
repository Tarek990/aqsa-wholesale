"use client";

import { api } from "./api-client";

// Turns phone/browser notifications on and off for this device.
// "unsupported" also covers iPhone Safari before the site is added to the home screen ("ios").
export type PushState = "unsupported" | "ios" | "blocked" | "off" | "on";

// Remembered per app, because the three apps can be open in one browser with different accounts.
const flag = () => `aqsa_push_${window.location.pathname.split("/")[1]}`;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export function pushState(): PushState {
  if (!supported()) return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "ios" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && localStorage.getItem(flag()) ? "on" : "off";
}

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function subscribe(silent: boolean) {
  const { publicKey } = await api<{ publicKey: string }>("GET", "/api/push");
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const reg = await navigator.serviceWorker.ready;
  const key = bytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  // The server's key changed: the old subscription can't receive anything any more.
  const used = sub?.options.applicationServerKey;
  if (sub && used && String(new Uint8Array(used)) !== String(key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = sub.toJSON();
  await api("POST", "/api/push", { endpoint, keys }, { silent });
}

export async function turnOnPush(): Promise<PushState> {
  // Must be the first thing after the click, or some browsers refuse to ask.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return pushState();
  await subscribe(false);
  localStorage.setItem(flag(), "1");
  return "on";
}

export async function turnOffPush(silent = false) {
  if (!supported() || !localStorage.getItem(flag())) return;
  localStorage.removeItem(flag());
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  // Only this account stops. The browser's subscription stays for the other apps.
  if (sub) await api("DELETE", "/api/push", { endpoint: sub.endpoint }, { silent });
}

// Once per visit: keeps the server's copy right after the browser renewed it or the password changed.
export async function syncPush() {
  if (pushState() === "on") await subscribe(true);
}
