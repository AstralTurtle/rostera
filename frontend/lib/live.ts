// Live updates over a WebSocket (backend/src/backend/routers/live.py).
//
// The socket only says "refetch": the page keeps loading its data from the
// REST routes. Client components only.

import { useEffect, useRef } from "react";
import { API_URL, getToken } from "@/lib/api";

// Close codes the server uses to refuse a socket. Retrying won't help.
const REFUSED = [4401, 4403, 4404];

const MIN_RETRY_MS = 1000;
const MAX_RETRY_MS = 15000;

/**
 * Call `onChange` whenever the server says the data behind `path` changed:
 * once the socket is ready (and again after every reconnect, in case a change
 * was missed meanwhile), then on each change. Pass `null` to stay disconnected.
 *
 * Reconnects with backoff when the connection drops. While the tab is hidden
 * the refetch is held back until it is visible again.
 */
export function useLiveUpdates(path: string | null, onChange: () => void): void {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (path === null) return;
    let closed = false;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = MIN_RETRY_MS;
    let pending = false; // a change arrived while the tab was hidden

    const notify = () => {
      if (document.hidden) pending = true;
      else onChangeRef.current();
    };
    const onVisible = () => {
      if (document.hidden || !pending) return;
      pending = false;
      onChangeRef.current();
    };

    const connect = () => {
      const token = getToken();
      if (!token) return; // signed out; the page shows its own sign-in state
      socket = new WebSocket(`${API_URL.replace(/^http/, "ws")}${path}`);
      const ws = socket;
      // The token goes in the first message, not the URL, which gets logged.
      ws.onopen = () => ws.send(JSON.stringify({ token }));
      ws.onmessage = () => {
        delay = MIN_RETRY_MS;
        notify();
      };
      ws.onclose = (e) => {
        if (closed || REFUSED.includes(e.code)) return;
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, MAX_RETRY_MS);
      };
    };

    document.addEventListener("visibilitychange", onVisible);
    connect();

    return () => {
      closed = true;
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.close();
    };
  }, [path]);
}
