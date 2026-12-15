import api from "@/lib/api";

function decodeVapidPublicKey(value: string): ArrayBuffer {
  const normalized = value.trim();
  if (!/^[A-Za-z0-9_-]+$/.test(normalized)) {
    throw new Error("The server returned a malformed browser push key.");
  }
  const padding = "=".repeat((4 - normalized.length % 4) % 4);
  const base64 = (normalized + padding).replace(/-/g, "+").replace(/_/g, "/");
  let raw: string;
  try {
    raw = window.atob(base64);
  } catch {
    throw new Error("The server returned an invalid browser push key.");
  }
  const bytes = Uint8Array.from(raw, (character) => character.charCodeAt(0));
  if (bytes.length !== 65 || bytes[0] !== 0x04) {
    throw new Error("The server returned an invalid VAPID public key.");
  }
  const key = new ArrayBuffer(bytes.length);
  new Uint8Array(key).set(bytes);
  return key;
}

function browserPushUnavailableMessage(): string {
  if (!window.isSecureContext) {
    return "Browser push requires a secure HTTPS connection; your in-app notification preference is saved.";
  }
  const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isAppleMobile) {
    return "On iPhone or iPad, install this site to your Home Screen and use iOS/iPadOS 16.4 or later for browser push; your in-app preference is saved.";
  }
  return "Browser push is not supported by this browser or device; your in-app notification preference is saved.";
}

function supportsBrowserPush(): boolean {
  return window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
}

async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
  const readyRegistration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => window.setTimeout(
      () => reject(new Error("The browser notification service worker did not become ready.")),
      10_000,
    )),
  ]);
  const activeRegistration = readyRegistration.active ? readyRegistration : registration;
  if (!activeRegistration.active) {
    throw new Error("The browser notification service worker could not be activated. Reload the page and try again.");
  }
  return activeRegistration;
}

function pushRegistrationFailureMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "AbortError") {
      return "Browser push could not be started by this device's push service. Your in-app notifications remain available.";
    }
    if (error.name === "NotAllowedError") {
      return "Browser notifications are not allowed. Enable notifications in browser settings, then try again.";
    }
    if (error.name === "InvalidStateError") {
      return "Push registration is unavailable in the current browser state. Reload and try again.";
    }
  }
  return error instanceof Error
    ? error.message
    : "Browser push could not be enabled. Your in-app notifications remain available.";
}

export async function subscribeCurrentBrowserToPush(): Promise<string | null> {
  if (typeof window === "undefined" || !supportsBrowserPush()) {
    return typeof window === "undefined"
      ? "Browser push is only available in a browser; your in-app notification preference is saved."
      : browserPushUnavailableMessage();
  }

  let permission = Notification.permission;
  if (permission === "default") permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return permission === "denied"
      ? "Browser notifications are blocked. Your in-app preference is saved; allow notifications in browser settings for push alerts."
      : "Notification permission was not granted. Your in-app preference is saved.";
  }

  const keyResponse = await api.getPushPublicKey();
  if (!keyResponse.success || !keyResponse.data?.enabled || !keyResponse.data.publicKey) {
    throw new Error(keyResponse.error || "Could not load browser push settings from the server.");
  }

  const registration = await registerPushServiceWorker();
  let subscription = await registration.pushManager.getSubscription();
  let createdSubscription = false;
  const key = keyResponse.data.publicKey;
  const storedKey = window.localStorage.getItem("cpclms-vapid-public-key");
  if (subscription && storedKey && storedKey !== key) {
    await subscription.unsubscribe().catch(() => false);
    subscription = null;
  }
  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidPublicKey(keyResponse.data.publicKey),
      });
      createdSubscription = true;
    } catch (error) {
      return pushRegistrationFailureMessage(error);
    }
  }

  try {
    const subscriptionJson = subscription.toJSON();
    const p256dh = subscriptionJson.keys?.p256dh;
    const auth = subscriptionJson.keys?.auth;
    if (!subscriptionJson.endpoint || !p256dh || !auth) {
      throw new Error("The browser returned an invalid push subscription.");
    }

    const response = await api.subscribeToPush({
      endpoint: subscriptionJson.endpoint,
      keys: { p256dh, auth },
    });
    if (!response.success) {
      throw new Error(response.error || "Could not save this browser's push subscription.");
    }
    window.localStorage.setItem("cpclms-vapid-public-key", key);
  } catch (error) {
    if (createdSubscription) await subscription.unsubscribe();
    throw error;
  }

  return null;
}

export async function unsubscribeCurrentBrowserFromPush(): Promise<void> {
  if (typeof window === "undefined" || !supportsBrowserPush()) return;
  const registration = await registerPushServiceWorker();
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;

  const response = await api.unsubscribeFromPush(subscription.endpoint);
  if (!response.success) {
    throw new Error(response.error || "Could not remove this browser's push subscription.");
  }
  await subscription.unsubscribe();
}
