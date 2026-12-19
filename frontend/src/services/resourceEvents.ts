export type ResourceEvent = {
  name: string;
  rentalId?: string;
  lat?: number;
  lng?: number;
  updatedAt?: string;
};

export function patchRentalLocation<T>(value: T | null, event: ResourceEvent): T | null {
  if (
    !value ||
    typeof value !== "object" ||
    !Number.isFinite(event.lat) ||
    !Number.isFinite(event.lng) ||
    !event.updatedAt
  )
    return value;
  const rental = value as { id?: string; driver?: { location?: { updatedAt?: string } | null } | null };
  if (rental.id !== event.rentalId || !rental.driver) return value;
  const timestamp = Date.parse(event.updatedAt);
  if (!Number.isFinite(timestamp) || timestamp <= Date.parse(rental.driver.location?.updatedAt ?? ""))
    return value;
  return {
    ...value,
    driver: {
      ...rental.driver,
      location: { ...rental.driver.location, lat: event.lat, lng: event.lng, updatedAt: event.updatedAt }
    }
  };
}

export function rentalRoom(path: string): string | undefined {
  const id = path.split("?")[0].match(/^\/(?:admin\/|safety\/)?rentals\/([^/]+)/)?.[1];
  return id && !["history", "estimate", "fines"].includes(id) ? id : undefined;
}

export function affectsResource(path: string, event: ResourceEvent): boolean {
  const route = path.split("?")[0];
  const { name, rentalId } = event;
  if (name === "reconnect") return true;
  if (name === "schedule.updated")
    return route.startsWith("/admin/operations/") || route.includes("/vehicles");
  if (name === "data.changed")
    return route.startsWith("/admin/") || (route.endsWith("/fines") && !!rentalRoom(path));
  if (name === "notification.created") return route.startsWith("/notifications");
  if (name === "rental.fine.updated")
    return (
      route === "/rentals/fines" ||
      route === "/admin/fines" ||
      (!!rentalId &&
        rentalRoom(path) === rentalId &&
        (route.endsWith("/fines") || route.endsWith("/documents")))
    );
  if (name === "rental.operations.updated" && route.startsWith("/notifications")) return true;
  if (name === "support.ticket.updated")
    return route.includes("/support/") || Boolean(rentalId && rentalRoom(path) === rentalId);
  if (name === "safety.sos.created") return route.includes("/sos");
  if (name === "rental.message.created") return route.endsWith("/messages") && rentalRoom(path) === rentalId;
  if (name === "driver.location.updated")
    return !!rentalId && rentalRoom(path) === rentalId && !route.startsWith("/safety/");
  if (name === "rental.documents.updated")
    return route.endsWith("/documents") && rentalRoom(path) === rentalId;
  if (name === "wallet.updated") return route.includes("/wallet") || route.includes("/withdrawals");
  if (name === "payment.updated")
    return route.includes("/wallet") || route.includes("/payments") || route.includes("/rentals");
  if (
    name === "rental.rating.updated" &&
    ["/owners/me", "/drivers/me", "/drivers/available", "/auth/me"].includes(route)
  )
    return true;
  if (name.startsWith("rental.")) {
    const id = rentalRoom(path);
    if (id && rentalId && id !== rentalId) return false;
    return (
      route.includes("/rentals") ||
      route.includes("/assignments") ||
      route.includes("/vehicles") ||
      (name === "rental.settled" && route.includes("/wallet"))
    );
  }
  return false;
}

// A fixed window prevents both request storms and starvation during a continuous event stream.
export function coalesceReload(reload: () => void, delay = 250) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    schedule() {
      timer ??= setTimeout(() => {
        timer = undefined;
        reload();
      }, delay);
    },
    cancel() {
      clearTimeout(timer);
      timer = undefined;
    }
  };
}
