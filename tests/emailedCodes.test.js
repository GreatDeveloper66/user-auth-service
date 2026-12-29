// Login codes and password reset tokens share the same rules: 6 digits, 15 minutes, single use,
// 5 wrong attempts, one per minute.
import { beforeEach, describe, expect, it, vi } from "vitest";
import User from "../models/User.js";
import {
  advanceMinutes, api, lastEmailedCode, login, newUser, registerUser, sendMail, useDatabase, wrongCode,
} from "./helpers.js";

useDatabase();

const email = newUser.email;
const flows = [
  {
    name: "login code",
    send: (body = { email }) => api().post("/api/send-login-code").send(body),
    use: (code) => api().post("/api/login-with-code").send({ email, code }),
  },
  {
    name: "login code through /api/login",
    send: (body = { email }) => api().post("/api/send-login-code").send(body),
    use: (code) => login({ code }),
  },
  {
    name: "password reset token",
    send: (body = { email }) => api().post("/api/forgot-password").send(body),
    use: (token) => api().post("/api/reset-password").send({ email, token, newPassword: "new-password" }),
  },
];

describe.each(flows)("$name", ({ send, use }) => {
  beforeEach(() => registerUser());

  it("is emailed to the user, not returned, and works once", async () => {
    const sent = await send();
    const code = lastEmailedCode();

    expect(sent.status).toBe(200);
    expect(JSON.stringify(sent.body)).not.toContain(code);
    expect(sendMail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: email }));
    expect((await use(code)).status).toBe(200);
    expect((await use(code)).status).toBe(400);
  });

  it("is rejected when wrong, and when none was requested", async () => {
    expect((await use("123456")).status).toBe(400);
    await send();
    expect((await use(wrongCode(lastEmailedCode()))).status).toBe(400);
  });

  it("expires after 15 minutes", async () => {
    await send();
    const code = lastEmailedCode();
    advanceMinutes(16);

    expect((await use(code)).status).toBe(400);
  });

  it("is cancelled after 5 wrong attempts, even for the right code", async () => {
    await send();
    const code = lastEmailedCode();
    for (let i = 0; i < 5; i++) expect((await use(wrongCode(code))).status).toBe(400);

    expect((await use(code)).status).toBe(429);
    expect((await use(code)).status).toBe(400);
  });

  it("can be requested again only after a minute, and the new one replaces the old", async () => {
    await send();
    const first = lastEmailedCode();
    const tooSoon = await send();

    expect(tooSoon.status).toBe(429);
    expect(Number(tooSoon.headers["retry-after"])).toBeGreaterThan(0);
    expect(sendMail).toHaveBeenCalledTimes(1);

    advanceMinutes(2);
    expect((await send()).status).toBe(200);
    const second = lastEmailedCode();
    if (first !== second) expect((await use(first)).status).toBe(400);
    expect((await use(second)).status).toBe(200);
  });

  it("is withdrawn when the email can't be sent, so the user can retry at once", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    sendMail.mockRejectedValueOnce(new Error("SMTP down"));

    expect((await send()).status).toBe(502);
    const unsent = lastEmailedCode();
    expect(JSON.stringify(log.mock.calls)).not.toContain(unsent);
    log.mockRestore();
    expect((await use(unsent)).status).toBe(400);
    expect((await send()).status).toBe(200);
  });

  it("rejects a bad email, and returns 404 for an unknown one", async () => {
    expect((await send({})).status).toBe(400);
    expect((await send({ email: { $ne: null } })).status).toBe(400);
    expect((await send({ email: "nobody@example.com" })).status).toBe(404);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("rejects a code that isn't a string", async () => {
    await send();

    expect((await use({ $ne: null })).status).toBe(400);
    expect((await use(null)).status).toBe(400);
  });
});

describe("POST /api/login-with-code", () => {
  it("returns the same shape as a password login", async () => {
    const { user } = await registerUser();
    await api().post("/api/send-login-code").send({ email });
    const res = await api().post("/api/login-with-code").send({ email, code: lastEmailedCode() });

    expect(res.body).toEqual({ message: "Login successful", user, token: expect.any(String) });
  });
});

describe("POST /api/reset-password", () => {
  const reset = async (newPassword) => {
    await api().post("/api/forgot-password").send({ email });
    return api().post("/api/reset-password").send({ email, token: lastEmailedCode(), newPassword });
  };

  it("replaces the password", async () => {
    await registerUser();
    expect((await reset("new-password")).status).toBe(200);

    expect((await login({ password: "new-password" })).status).toBe(200);
    expect((await login({ password: newUser.password })).status).toBe(400);
  });

  it("unlocks a locked account", async () => {
    await registerUser();
    for (let i = 0; i < 10; i++) await login({ password: "wrong-password" });
    await reset("new-password");

    expect((await login({ password: "new-password" })).status).toBe(200);
  });

  it("requires a new password, and doesn't use up the token without one", async () => {
    await registerUser();
    expect((await reset("")).status).toBe(400);

    const retry = await api().post("/api/reset-password")
      .send({ email, token: lastEmailedCode(), newPassword: "new-password" });
    expect(retry.status).toBe(200);
  });
});

// A TTL index on a User field once deleted whole users 15 minutes after an unused login code.
it("has no TTL index on users", () => {
  const ttlIndexes = User.schema.indexes().filter(([, options]) => "expireAfterSeconds" in options);
  expect(ttlIndexes).toEqual([]);
});
