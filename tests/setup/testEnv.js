// Runs before every test file, before any service code is loaded.
import { inject, vi } from "vitest";

// Every variable in .env is set here. dotenv never overrides a variable that is already set, so
// the real database, JWT secret, and email account in .env can't be used by a test.
Object.assign(process.env, {
  MONGO_URI: `${inject("mongoUri")}user-auth-test-${process.env.VITEST_POOL_ID}`,
  JWT_SECRET: "test-only-secret",
  SMTP_HOST: "smtp.invalid",
  SMTP_PORT: "587",
  SMTP_USER: "test-user",
  SMTP_PASS: "test-pass",
  EMAIL_FROM: "KitchenWise <test@example.com>",
});

// No test sends real email: every message goes to this fake, which tests/helpers.js exports.
vi.mock("nodemailer", () => {
  const sendMail = vi.fn();
  return { default: { createTransport: () => ({ sendMail }) } };
});
