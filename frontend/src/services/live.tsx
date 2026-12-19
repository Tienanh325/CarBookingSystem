import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import type { AuthResult } from "../types";
import { API_URL, apiRequest, refreshSession, session } from "./api";
import { watchRentalRoom } from "./rentalRooms";

import {
  affectsResource,
  coalesceReload,
  patchRentalLocation,
  rentalRoom,
  type ResourceEvent
} from "./resourceEvents";

const LiveContext = createContext<{
  auth: AuthResult | null;
  socket: Socket | null;
  connected: boolean;
  subscribe: (listener: (event: ResourceEvent) => void) => () => void;
}>({ auth: null, socket: null, connected: false, subscribe: () => () => {} });

export const useLive = () => useContext(LiveContext);

export function LiveProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState(session);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const listeners = useRef(new Set<(event: ResourceEvent) => void>());
  const subscribe = useCallback((listener: (event: ResourceEvent) => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);
  const accessToken = auth?.tokens.accessToken;

  useEffect(() => {
    const update = () => setAuth(session());
    window.addEventListener("session.changed", update);
    return () => window.removeEventListener("session.changed", update);
  }, []);

  useEffect(() => {
    if (!accessToken) {
      setSocket(null);
      setConnected(false);
      return;
    }
    const origin = API_URL.startsWith("http") ? new URL(API_URL).origin : window.location.origin;
    // A local WebSocket can go straight to the API without an extra TCP connection
    // through Vite. Keep polling on the same origin, including when upgrade fails.
    const localPort =
      import.meta.env.DEV &&
      API_URL === "/api" &&
      window.location.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(window.location.hostname)
        ? import.meta.env.GORENT_LOCAL_WS_PORT
        : undefined;
    const client = io(origin, {
      autoConnect: false,
      forceNew: true,
      auth: { token: accessToken },
      transports: ["websocket", "polling"],
      transportOptions: localPort ? { websocket: { hostname: "127.0.0.1", port: localPort } } : {},
      tryAllTransports: true
    });
    let disposed = false;
    let suspended = false;
    const current = () => !disposed && !suspended && session()?.tokens.accessToken === accessToken;
    const connect = () => {
      if (current() && !client.active) client.connect();
    };
    const recoverSession = () => {
      if (current())
        void refreshSession()
          .then(connect)
          .catch(() => {
            // The API clears revoked sessions. Transient failures retry on the next reconciliation.
          });
    };
    const pause = () => {
      suspended = true;
      client.disconnect();
    };
    const resume = () => {
      suspended = false;
      connect();
    };
    setConnected(false);
    setSocket(client);
    const changed = () => listeners.current.forEach((listener) => listener({ name: "reconnect" }));
    client.on("connect", () => {
      setConnected(true);
      changed();
    });
    client.on("disconnect", (reason) => {
      setConnected(false);
      if (reason === "io server disconnect") recoverSession();
    });
    client.on("connect_error", (error) => {
      setConnected(false);
      if (error.message === "AUTH_INVALID_TOKEN") recoverSession();
    });
    [
      "data.changed",
      "schedule.updated",
      "rental.created",
      "rental.documents.updated",
      "rental.operations.updated",
      "rental.status.changed",
      "rental.fine.updated",
      "rental.dispute.opened",
      "rental.dispute.updated",
      "rental.rating.updated",
      "rental.inspection.submitted",
      "rental.settled",
      "driver.location.updated",
      "payment.updated",
      "wallet.updated",
      "notification.created",
      "rental.message.created",
      "support.ticket.updated",
      "safety.sos.created"
    ].forEach((name) =>
      client.on(name, (payload?: Omit<ResourceEvent, "name">) => {
        listeners.current.forEach((listener) => listener({ ...payload, name }));
      })
    );
    const retry = () => {
      if (!current() || client.connected) return;
      connect();
      changed();
    };
    // A StrictMode setup immediately followed by cleanup must not open a transport.
    queueMicrotask(connect);
    const timer = window.setInterval(retry, 60_000);
    // Low-frequency reconciliation also covers administrative changes without a domain event.
    const reconcile = window.setInterval(() => {
      if (client.connected) changed();
    }, 5 * 60_000);
    const renew = window.setInterval(recoverSession, 10 * 60_000);
    window.addEventListener("online", retry);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", resume);
    return () => {
      disposed = true;
      client.removeAllListeners();
      client.disconnect();
      clearInterval(timer);
      clearInterval(reconcile);
      clearInterval(renew);
      window.removeEventListener("online", retry);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", resume);
    };
  }, [accessToken]);

  return (
    <LiveContext.Provider value={{ auth, socket, connected, subscribe }}>{children}</LiveContext.Provider>
  );
}

export function useResource<T>(path: string | null) {
  const { subscribe, socket, auth } = useLive();
  const userId = auth?.user.id;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const sequence = useRef(0);
  type ResourceRequest = { controller: AbortController; refresh?: () => Promise<void> };
  const pending = useRef<ResourceRequest | null>(null);

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    pending.current?.controller.abort();
    pending.current = null;
    if (!path) {
      setData(null);
      setLoading(false);
      setError("");
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const active: ResourceRequest = { controller };
    pending.current = active;
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const value = await apiRequest<T>(path, { signal: controller.signal });
      if (request === sequence.current) {
        setData(value);
        setError("");
      }
    } catch (e) {
      if (request === sequence.current) setError((e as Error).message);
    } finally {
      window.clearTimeout(timeout);
      if (request === sequence.current) {
        pending.current = null;
        setLoading(false);
        void active.refresh?.();
      }
    }
  }, [path]);

  useEffect(() => {
    const requestSequence = sequence;
    const pendingRequest = pending;
    setData(null);
    void reload();
    return () => {
      requestSequence.current++;
      pendingRequest.current?.controller.abort();
    };
  }, [reload, userId]);

  useEffect(() => {
    if (!path) return;
    let atEvent = sequence.current;
    const batch = coalesceReload(() => {
      // A newer manual request already covers this event. An older request may
      // still have useful results, so let it finish and refresh once afterwards.
      if (atEvent !== sequence.current) return;
      if (pending.current) pending.current.refresh = reload;
      else void reload();
    });
    const unsubscribe = subscribe((event) => {
      if (affectsResource(path, event)) {
        if (event.name === "driver.location.updated") setData((value) => patchRentalLocation(value, event));
        else {
          atEvent = sequence.current;
          batch.schedule();
        }
      }
    });
    return () => {
      unsubscribe();
      batch.cancel();
    };
  }, [path, reload, subscribe, userId]);

  useEffect(() => {
    const id = path && rentalRoom(path);
    if (!id || !socket) return;
    return watchRentalRoom(socket, id);
  }, [path, socket]);

  return { data, error, loading, reload };
}

export function usePublicResource<T>(path: string | null) {
  return useResource<T>(path);
}
