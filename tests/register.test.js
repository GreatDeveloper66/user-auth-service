import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { api, newUser, registerUser, useDatabase } from "./helpers.js";

useDatabase();

describe("POST /api/register", () => {
  it("creates the user and returns a token, without the password", async () => {
    const res = await api().post("/api/register").send(newUser);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      message: "User registered successfully",
      user: { id: expect.any(String), email: newUser.email, firstName: "Ada", lastName: "Lovelace" },
      token: expect.any(String),
    });
  });

  // diet-profile and plan-storage read the user ID from `id`.
  it("issues a token holding the user's id that lasts one day", async () => {
    const { user, token } = await registerUser();
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    expect(payload).toEqual({ id: user.id, iat: expect.any(Number), exp: expect.any(Number) });
    expect(payload.exp - payload.iat).toBe(24 * 60 * 60);
  });

  it("stores a hash, not the password", async () => {
    await registerUser();
    const saved = await User.findOne({ email: newUser.email });

    expect(saved.password).toMatch(/^\$2[aby]\$/);
  });

  it("lets several users register without a phone number", async () => {
    await registerUser({ phone: undefined });
    await registerUser({ phone: undefined, email: "grace@example.com" });

    expect(await User.countDocuments()).toBe(2);
  });

  it("rejects an email that is already registered", async () => {
    await registerUser();
    const res = await api().post("/api/register").send({ ...newUser, phone: "555-0199" });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("User already exists");
    expect(await User.countDocuments()).toBe(1);
  });

  it("rejects a phone number that is already in use", async () => {
    await registerUser();
    const res = await api().post("/api/register").send({ ...newUser, email: "grace@example.com" });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "Phone number already in use" });
  });

  it("creates one user when the same registration arrives twice at once", async () => {
    const send = () => api().post("/api/register").send({ ...newUser, phone: undefined });
    const statuses = (await Promise.all([send(), send()])).map((res) => res.status);

    expect(statuses.sort()).toEqual([201, 400]);
    expect(await User.countDocuments()).toBe(1);
  });

  it.each([
    ["no email", { email: undefined }],
    ["an empty email", { email: "" }],
    ["a query operator as the email", { email: { $ne: null } }],
    ["no password", { password: undefined }],
    ["a password that isn't a string", { password: 12345678 }],
    ["a phone that isn't a string", { phone: 5550100 }],
  ])("rejects %s", async (_case, overrides) => {
    const res = await api().post("/api/register").send({ ...newUser, ...overrides });

    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });
});
