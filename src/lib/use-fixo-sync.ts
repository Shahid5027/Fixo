"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useFixoSync(onSyncSignal: () => void | Promise<void>) {
  const [syncMode, setSyncMode] = useState<"SUPABASE" | "SHARED_SERVER">("SHARED_SERVER");
  const [supabaseStatus, setSupabaseStatus] = useState<string>("NOT_CONFIGURED");
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [connected, setConnected] = useState(false);
  const callbackRef = useRef(onSyncSignal);

  useEffect(() => {
    callbackRef.current = onSyncSignal;
  }, [onSyncSignal]);

  const triggerSync = useCallback(() => {
    void callbackRef.current();
  }, []);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => {
        if (data?.syncMode) setSyncMode(data.syncMode);
        if (data?.supabaseStatus) setSupabaseStatus(data.supabaseStatus);
        if (typeof data?.geminiConfigured === "boolean") {
          setGeminiConfigured(data.geminiConfigured);
        }
      })
      .catch(() => {});

    const source = new EventSource("/api/events");
    source.onopen = () => setConnected(true);
    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed?.type && parsed.type !== "CONNECTED") {
          triggerSync();
        }
      } catch {
        // Ignore keepalive or malformed frame
      }
    };
    source.onerror = () => {
      setConnected(false);
    };

    // Lightweight fallback poll every 4 seconds for mobile/Wi-Fi resilience
    const interval = setInterval(() => {
      triggerSync();
    }, 4000);

    return () => {
      source.close();
      clearInterval(interval);
    };
  }, [triggerSync]);

  return { syncMode, supabaseStatus, geminiConfigured, connected };
}
