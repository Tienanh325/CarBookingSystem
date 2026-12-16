import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import type { AuthResult } from "../types";
import { API_URL, apiRequest, refreshSession, saveSession, session } from "./api";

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
    const client = io(origin, {
      auth: { token: accessToken },
      transports: ["websocket", "polling"]
    });
    setSocket(client);
    const changed = () => listeners.current.forEach((listener) => listener({ name: "reconnect" }));
    client.on("connect", () => {
      setConnected(true);
      changed();
    });
    client.on("disconnect", (reason) => {
      setConnected(false);
      if (reason === "io server disconnect") void refreshSession().catch(() => saveSession(null));
    });
    client.on("connect_error", (error) => {
      setConnected(false);
      if (error.message === "AUTH_INVALID_TOKEN") void refreshSession().catch(() => saveSession(null));
    });
    [
      "data.changed",
      "schedule.updated",
      "rental.created",
      "rental.documents.updated",
      "rental.operations.updated",
      "rental.status.changed",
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
    const timer = window.setInterval(() => {
      if (!client.connected) changed();
    }, 60_000);
    // Low-frequency reconciliation also covers administrative changes without a domain event.
    const reconcile = window.setInterval(() => {
      if (client.connected) changed();
    }, 5 * 60_000);
    const renew = window.setInterval(() => void refreshSession().catch(() => {}), 10 * 60_000);
    window.addEventListener("online", changed);
    return () => {
      client.disconnect();
      clearInterval(timer);
      clearInterval(reconcile);
      clearInterval(renew);
      window.removeEventListener("online", changed);
    };
  }, [accessToken]);

  return (
    <LiveContext.Provider value={{ auth, socket, connected, subscribe }}>{children}</LiveContext.Provider>
  );
}

const roomReferences = new WeakMap<Socket, Map<string, number>>();

export function useResource<T>(path: string | null) {
  const { subscribe, socket, auth } = useLive();
  const userId = auth?.user.id;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const sequence = useRef(0);
  const pending = useRef<AbortController | null>(null);

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    pending.current?.abort();
    if (!path) {
      setData(null);
      setLoading(false);
      setError("");
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    pending.current = controller;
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
      if (request === sequence.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    const requestSequence = sequence;
    const pendingRequest = pending;
    setData(null);
    void reload();
    return () => {
      requestSequence.current++;
      pendingRequest.current?.abort();
    };
  }, [reload, userId]);

  useEffect(() => {
    if (!path) return;
    const batch = coalesceReload(() => void reload());
    const unsubscribe = subscribe((event) => {
      if (affectsResource(path, event)) {
        if (event.name === "driver.location.updated") setData((value) => patchRentalLocation(value, event));
        else batch.schedule();
      }
    });
    return () => {
      unsubscribe();
      batch.cancel();
    };
  }, [path, reload, subscribe]);

  useEffect(() => {
    const id = path && rentalRoom(path);
    if (!id || !socket) return;
    // Room subscriptions are shared by detail and chat consumers.
    const refs = roomReferences.get(socket) ?? new Map<string, number>();
    roomReferences.set(socket, refs);
    refs.set(id, (refs.get(id) ?? 0) + 1);
    const join = () => socket.emit("join:rental", id);
    if (refs.get(id) === 1) join();
    socket.on("connect", join);
    return () => {
      socket.off("connect", join);
      const count = (refs.get(id) ?? 1) - 1;
      if (count === 0) {
        refs.delete(id);
        socket.emit("leave:rental", id);
      } else refs.set(id, count);
    };
  }, [path, socket]);

  return { data, error, loading, reload };
}

export function usePublicResource<T>(path: string | null) {
  return useResource<T>(path);
}
