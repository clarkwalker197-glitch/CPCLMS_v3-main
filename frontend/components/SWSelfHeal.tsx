'use client';

import { useEffect } from 'react';

export function SWSelfHeal() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const heal = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        await navigator.serviceWorker.ready;
        if (registration.active && !navigator.serviceWorker.controller) {
          registration.active.postMessage({ type: 'CLAIM_CLIENTS' });
        }
        void registration.update().catch(() => undefined);
      } catch {
        // Push/PWA availability must never block app rendering or in-app notifications.
      }
    };
    void heal();
  }, []);

  return null;
}
