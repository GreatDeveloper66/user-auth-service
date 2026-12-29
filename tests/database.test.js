// The service must notice when MongoDB is down and recover by itself when it returns.
// Uses its own MongoDB, so it can be stopped without affecting other tests.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createServer } from "node:net";
import { once } from "node:events";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { api, newUser } from "./helpers.js";

let port;
let server;
const health = () => api().get("/api/health");
const register = (email) => api().post("/api/register").send({ ...newUser, email, phone: undefined });

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  port = probe.address().port;
  probe.close();
  await once(probe, "close");
  process.env.MONGO_URI = `mongodb://127.0.0.1:${port}/reconnect-test`;
});

afterAll(async () => {
  await mongoose.disconnect();
  await server?.stop();
});

it("reports the outage, then recovers without a restart, twice", async () => {
  // Down when the service starts, like a paused Atlas cluster.
  const refused = await register("first@example.com");
  expect(refused.status).toBe(503);
  expect(refused.body.message).toMatch(/temporarily unavailable/);
  const down = await health();
  expect(down.status).toBe(503);
  expect(down.body).toEqual({ status: "error", database: "unreachable" });
  expect((await api().get("/api/hello")).status).toBe(200);

  server = await MongoMemoryServer.create({ instance: { port } });
  expect((await register("first@example.com")).status).toBe(201);
  const up = await health();
  expect(up.status).toBe(200);
  expect(up.body).toEqual({ status: "ok", database: "connected" });

  // Lost while the service is running.
  await server.stop({ doCleanup: false });
  expect((await health()).status).toBe(503);
  await server.start(true); // true: on the same port
  expect((await register("second@example.com")).status).toBe(201);
}, 60_000);
