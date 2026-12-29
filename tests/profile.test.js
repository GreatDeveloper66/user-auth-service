import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { api, bearer, lastEmailedCode, login, newUser, registerUser, useDatabase } from "./helpers.js";

useDatabase();

const getProfile = (token) => api().get("/api/profile").set(bearer(token));
const updateProfile = (token, body) => api().patch("/api/update-profile").set(bearer(token)).send(body);
const deleteUser = (token) => api().delete("/api/delete-user").set(bearer(token));

describe("protected routes", () => {
  const routes = [
    ["GET /api/profile", () => api().get("/api/profile")],
    ["PATCH /api/update-profile", () => api().patch("/api/update-profile").send({ firstName: "Mallory" })],
    ["DELETE /api/delete-user", () => api().delete("/api/delete-user")],
  ];

  it.each(routes)("%s returns 401 without a valid token, and changes nothing", async (_route, call) => {
    const { user } = await registerUser();
    const expired = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: "-1s" });
    const forged = jwt.sign({ id: user.id }, "another-secret");

    expect((await call()).status).toBe(401);
    for (const token of ["nonsense", expired, forged]) {
      expect((await call().set(bearer(token))).status).toBe(401);
    }
    expect((await User.findById(user.id)).firstName).toBe("Ada");
  });

  it.each(routes)("%s returns 404 when the token's user no longer exists", async (_route, call) => {
    const { token } = await registerUser();
    await User.deleteMany({});

    expect((await call().set(bearer(token))).status).toBe(404);
  });

  // The user document also holds the password hash, login code, and reset token.
  it("only ever return public fields", async () => {
    const { user, token } = await registerUser();
    await api().post("/api/send-login-code").send({ email: newUser.email });
    await api().post("/api/forgot-password").send({ email: newUser.email });
    const publicUser = {
      _id: user.id, email: newUser.email, firstName: "Ada", lastName: "Lovelace", phone: newUser.phone,
      createdAt: expect.any(String), updatedAt: expect.any(String),
    };

    expect((await getProfile(token)).body).toEqual({ user: publicUser });
    expect((await updateProfile(token, {})).body).toEqual({ message: "Profile updated", user: publicUser });
  });
});

describe("GET /api/profile", () => {
  it("returns the token's user", async () => {
    const { user, token } = await registerUser();
    const res = await getProfile(token);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      _id: user.id, email: newUser.email, firstName: "Ada", lastName: "Lovelace", phone: newUser.phone,
    });
  });
});

describe("PATCH /api/update-profile", () => {
  it("changes only the fields sent", async () => {
    const { token } = await registerUser();
    const res = await updateProfile(token, { firstName: "Augusta" });

    expect(res.status).toBe(200);
    expect((await getProfile(token)).body.user).toMatchObject({
      firstName: "Augusta", lastName: "Lovelace", phone: newUser.phone,
    });
  });

  it("ignores email and password", async () => {
    const { token } = await registerUser();
    await updateProfile(token, { email: "other@example.com", password: "changed" });

    expect((await login({ password: newUser.password })).status).toBe(200);
  });

  it("doesn't cancel a login code that was already sent", async () => {
    const { token } = await registerUser();
    await api().post("/api/send-login-code").send({ email: newUser.email });
    await updateProfile(token, { firstName: "Augusta" });

    expect((await login({ code: lastEmailedCode() })).status).toBe(200);
  });

  it("rejects a phone number that belongs to another user", async () => {
    await registerUser();
    const other = await registerUser({ email: "grace@example.com", phone: "555-0101" });
    const res = await updateProfile(other.token, { phone: newUser.phone });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "Phone number already in use" });
  });
});

describe("DELETE /api/delete-user", () => {
  it("deletes only the token's user, whose token then stops working", async () => {
    const { token } = await registerUser();
    const other = await registerUser({ email: "grace@example.com", phone: "555-0101" });

    expect((await deleteUser(token)).status).toBe(200);
    expect((await getProfile(token)).status).toBe(404);
    expect((await getProfile(other.token)).status).toBe(200);
  });
});

describe("POST /api/logout", () => {
  it("acknowledges a request that has a token, and rejects one that doesn't", async () => {
    expect((await api().post("/api/logout").set(bearer("any"))).status).toBe(200);
    expect((await api().post("/api/logout")).status).toBe(400);
  });
});
