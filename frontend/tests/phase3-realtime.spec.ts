import { test, expect } from "@playwright/test";
import {
  affectsResource,
  coalesceReload,
  patchRentalLocation,
  rentalRoom
} from "../src/services/resourceEvents";
test("phase4.3 operation events refresh affected rentals, dossiers and notifications", () => {
  const event = { name: "rental.operations.updated", rentalId: "one" };
  for (const path of ["/rentals/one", "/rentals/one/operations", "/rentals/one/documents", "/notifications"])
    expect(affectsResource(path, event)).toBe(true);
  for (const path of ["/rentals/two/operations", "/rentals/two/documents", "/customers/me/wallet"])
    expect(affectsResource(path, event)).toBe(false);
  expect(affectsResource("/admin/operations/queue", { name: "data.changed" })).toBe(true);
});
test("phase4 document events refresh only the matching dossier", () => {
  const event = { name: "rental.documents.updated", rentalId: "one" };
  expect(affectsResource("/rentals/one/documents", event)).toBe(true);
  for (const path of [
    "/rentals/two/documents",
    "/rentals/one",
    "/rentals/history",
    "/customers/me/wallet",
    "/notifications"
  ]) {
    expect(affectsResource(path, event)).toBe(false);
  }
  for (const name of [
    "rental.status.changed",
    "rental.inspection.submitted",
    "rental.settled",
    "payment.updated"
  ]) {
    expect(affectsResource("/rentals/one/documents", { name, rentalId: "one" })).toBe(true);
  }
});

test("phase3 GPS patches only location and ignores stale updates", () => {
  const rental = {
    id: "one",
    total: 100,
    driver: { name: "Driver", location: { lat: 10, lng: 106, updatedAt: "2026-12-15T00:00:00Z" } }
  };
  const event = {
    name: "driver.location.updated",
    rentalId: "one",
    lat: 11,
    lng: 107,
    updatedAt: "2026-12-15T00:01:00Z"
  };
  const updated = patchRentalLocation(rental, event);
  expect(updated?.driver.location.lat).toBe(11);
  expect(updated?.total).toBe(100);
  expect(rental.driver.location.lat).toBe(10);
  expect(patchRentalLocation(updated, { ...event, updatedAt: "2026-12-15T00:00:00Z" })).toBe(updated);
  expect(patchRentalLocation(rental, { ...event, rentalId: "another" })).toBe(rental);
});
test.describe("resource-specific realtime updates", () => {
  test("isolates GPS from wallets, lists and unrelated rentals", () => {
    const event = { name: "driver.location.updated", rentalId: "ride-1" };
    expect(affectsResource("/rentals/ride-1", event)).toBe(true);
    for (const path of [
      "/rentals/ride-2",
      "/rentals?as=customer",
      "/customers/me/wallet",
      "/rentals/history",
      "/notifications"
    ]) {
      expect(affectsResource(path, event)).toBe(false);
    }
  });
  test("isolates chat, notifications and wallet events", () => {
    expect(
      affectsResource("/safety/rentals/one/messages", { name: "rental.message.created", rentalId: "one" })
    ).toBe(true);
    expect(
      affectsResource("/safety/rentals/two/messages", { name: "rental.message.created", rentalId: "one" })
    ).toBe(false);
    expect(affectsResource("/rentals/history", { name: "notification.created" })).toBe(false);
    expect(affectsResource("/owners/me/wallet/transactions?page=2", { name: "wallet.updated" })).toBe(true);
    expect(affectsResource("/rentals/history", { name: "rental.status.changed" })).toBe(true);
    expect(affectsResource("/customers/me/wallet", { name: "reconnect" })).toBe(true);
    expect(affectsResource("/customers/me/wallet", { name: "data.changed" })).toBe(false);
  });
  test("joins only rental resources", () => {
    expect(rentalRoom("/admin/rentals/abc")).toBe("abc");
    expect(rentalRoom("/safety/rentals/abc/messages")).toBe("abc");
    expect(rentalRoom("/rentals/history?page=1")).toBeUndefined();
  });
  test("coalesces bursts without starvation and cancels work on cleanup", async () => {
    let calls = 0;
    const batch = coalesceReload(() => {
      calls++;
    }, 30);
    for (let i = 0; i < 20; i++) batch.schedule();
    await new Promise((resolve) => setTimeout(resolve, 20));
    batch.schedule();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(calls).toBe(1);
    batch.schedule();
    batch.cancel();
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(calls).toBe(1);
  });
});
test("phase53 rating events refresh customer history, targets and the correct rental", () => {
  const event = { name: "rental.rating.updated", rentalId: "one" };
  for (const path of [
    "/rentals/history?as=owner",
    "/rentals/one",
    "/owners/me",
    "/drivers/me",
    "/drivers/available",
    "/vehicles/one"
  ])
    expect(affectsResource(path, event)).toBe(true);
  for (const path of ["/rentals/two", "/customers/me/wallet"])
    expect(affectsResource(path, event)).toBe(false);
  const ticket = { name: "support.ticket.updated", rentalId: "one" };
  expect(affectsResource("/rentals/one", ticket)).toBe(true);
  expect(affectsResource("/rentals/two", ticket)).toBe(false);
  expect(affectsResource("/support/tickets", ticket)).toBe(true);
});
test("phase56 fine updates refresh only the matching file and queue", () => {
  expect(rentalRoom("/rentals/fines?page=1")).toBeUndefined();
  const event = { name: "rental.fine.updated", rentalId: "one" };
  for (const path of [
    "/rentals/one/fines",
    "/rentals/one/documents",
    "/rentals/fines?page=1",
    "/admin/fines?status=ACCEPTED"
  ])
    expect(affectsResource(path, event)).toBe(true);
  for (const path of ["/rentals/two/fines", "/vehicles", "/rentals/one/dispute", "/customers/me/wallet"])
    expect(affectsResource(path, event)).toBe(false);
});
