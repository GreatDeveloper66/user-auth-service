import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import { advanceMinutes, api, lastEmailedCode, login, newUser, registerUser, useDatabase } from "./helpers.js";

useDatabase();

const wrongPassword = { password: "wrong-password" };
const failLogin = async (times) => {
  let res;
  for (let i = 0; i < times; i++) res = await login(wrongPassword);
  return res;
};

describe("POST /api/login with a password", () => {
  it("logs in by email", async () => {
    const { user } = await registerUser();
    const res = await login({ password: newUser.password });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Login successful", user, token: expect.any(String) });
    expect(jwt.verify(res.body.token, process.env.JWT_SECRET).id).toBe(user.id);
  });

  it("logs in by phone", async () => {
    await registerUser();
    const res = await login({ email: undefined, phone: newUser.phone, password: newUser.password });

    expect(res.status).toBe(200);
  });

  it("rejects a wrong password", async () => {
    await registerUser();
    const res = await login(wrongPassword);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "Invalid credentials" });
  });

  it("returns 404 for an unknown user", async () => {
    expect((await login({ password: "anything" })).status).toBe(404);
  });

  it.each([
    ["no email or phone", { email: undefined, password: newUser.password }],
    ["a query operator as the email", { email: { $ne: null }, password: newUser.password }],
    ["no password or code", {}],
    ["a query operator as the password", { password: { $ne: null } }],
  ])("rejects %s", async (_case, body) => {
    await registerUser();
    const res = await login(body);

    expect(res.status).toBe(400);
    expect(res.body.token).toBeUndefined();
  });
});

describe("password guessing limits", () => {
  it("locks the account on the 10th wrong password, even for the right one", async () => {
    await registerUser();

    expect((await failLogin(9)).status).toBe(400);
    const tenth = await failLogin(1);
    expect(tenth.status).toBe(429);
    expect(tenth.headers["retry-after"]).toBe("900");
    expect((await login({ password: newUser.password })).status).toBe(429);
  });

  it("unlocks after 15 minutes", async () => {
    await registerUser();
    await failLogin(10);
    advanceMinutes(16);

    expect((await login({ password: newUser.password })).status).toBe(200);
  });

  it("starts counting again after a successful login", async () => {
    await registerUser();
    await failLogin(9);
    await login({ password: newUser.password });

    expect((await failLogin(9)).status).toBe(400);
  });

  it("still allows login with an emailed code while locked", async () => {
    await registerUser();
    await failLogin(10);
    await api().post("/api/send-login-code").send({ email: newUser.email });

    expect((await login({ code: lastEmailedCode() })).status).toBe(200);
  });

  it("blocks an IP address after 30 failures across accounts, but not other addresses", async () => {
    await registerUser();
    const loginFrom = (ip, body) => login(body).set("x-forwarded-for", ip);
    for (let i = 0; i < 30; i++) {
      const res = await loginFrom("203.0.113.1", { email: `nobody${i}@example.com`, password: "x" });
      expect(res.status).toBe(404);
    }

    const blocked = await loginFrom("203.0.113.1", { password: newUser.password });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect((await loginFrom("203.0.113.2", { password: newUser.password })).status).toBe(200);
  });
});
