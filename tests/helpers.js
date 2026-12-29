import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import request from "supertest";
import app from "../src/app.js";
import connectDB from "../config/db.js";
import User from "../models/User.js";

export const api = () => request(app);
export const { sendMail } = nodemailer.createTransport();

export const newUser = {
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  password: "correct-password",
  phone: "555-0100",
};

/** Connects to the test database and empties it before each test. */
export const useDatabase = () => {
  beforeAll(async () => {
    const { hostname } = new URL(process.env.MONGO_URI);
    if (hostname !== "127.0.0.1") throw new Error(`Refusing to run tests against ${hostname}`);
    if (!(await connectDB())) throw new Error("Could not connect to the test database");
    await User.init(); // wait for the unique indexes
  });
  beforeEach(async () => {
    await mongoose.connection.db.dropCollection("loginthrottles").catch(() => {});
    await User.deleteMany({});
    sendMail.mockReset().mockResolvedValue({});
  });
  afterEach(() => vi.useRealTimers());
  afterAll(() => mongoose.disconnect());
};

/** Registers a user through the API and returns the response body: { user, token }. */
export const registerUser = async (overrides = {}) => {
  const res = await api().post("/api/register").send({ ...newUser, ...overrides });
  if (res.status !== 201) throw new Error(`Register failed: ${res.status} ${res.body.message}`);
  return res.body;
};

export const login = (body) => api().post("/api/login").send({ email: newUser.email, ...body });

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

/** The 6-digit code in the last email sent. */
export const lastEmailedCode = () => sendMail.mock.lastCall[0].html.match(/<strong>(\d{6})<\/strong>/)[1];

/** A 6-digit code that is not the given one. */
export const wrongCode = (code) => (code === "111111" ? "222222" : "111111");

/** Moves the clock the service sees forward. Restored after each test. */
export const advanceMinutes = (minutes) => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + minutes * 60_000 });
};
