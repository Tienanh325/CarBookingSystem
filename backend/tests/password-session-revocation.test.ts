import { beforeEach, describe, expect, it, vi } from "vitest";
const { change, revoke } = vi.hoisted(() => ({ change: vi.fn(), revoke: vi.fn() }));
vi.mock("../src/modules/auth/auth.service", () => ({ changePassword: change }));
vi.mock("../src/realtime/socket", () => ({ revokeSockets: revoke }));
import { changePassword } from "../src/modules/auth/auth.controller";

describe("password change socket revocation", () => {
  beforeEach(() => vi.clearAllMocks());
  it("disconnects all revoked session rooms and does not expose session IDs", async () => {
    change.mockResolvedValue({ changed: true, sessionIds: ["first", "second"] });
    const response = await new Promise((resolve, reject) => {
      changePassword({ auth: { userId: "u" }, body: {} } as never, { json: resolve } as never, reject);
    });
    expect(revoke.mock.calls.map(([sessionId]) => sessionId)).toEqual(["first", "second"]);
    expect(response).toMatchObject({ data: { changed: true } });
    expect(JSON.stringify(response)).not.toContain("sessionIds");
  });
  it("leaves sockets connected when the password update fails", async () => {
    change.mockRejectedValue(new Error("wrong password"));
    await expect(
      new Promise((resolve, reject) => {
        changePassword({ auth: { userId: "u" }, body: {} } as never, { json: resolve } as never, reject);
      })
    ).rejects.toThrow("wrong password");
    expect(revoke).not.toHaveBeenCalled();
  });
});
