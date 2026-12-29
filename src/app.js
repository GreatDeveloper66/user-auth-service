// The Express app, without starting a server or connecting to anything, so tests can import it.
// src/server.js starts it.
import express from "express";
import cors from "cors";
import { isDatabaseReachable } from "../config/db.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { protect } from "../middleware/authMiddleware.js";
import {
  registerUser,
  loginUser,
  getUserProfile,
  updateUserProfile,
  logoutUser,
  deleteUser,
  forgotPassword,
  resetPassword,
  sendLoginCode,
  loginWithCode
} from "../controllers/authController.js";

const app = express();

app.use(cors());
app.use(express.json());

// 503 when the database is unreachable, so monitoring notices.
app.get("/api/health", async (req, res) => {
  if (await isDatabaseReachable()) return res.json({ status: "ok", database: "connected" });
  res.status(503).json({ status: "error", database: "unreachable" });
});

app.get("/api/hello", (req, res) => {
  res.json({ message: "Hello, World!" });
});

app.post("/api/register", requireDatabase, registerUser);
app.post("/api/login", requireDatabase, loginUser);
app.get("/api/profile", requireDatabase, protect, getUserProfile);
app.patch("/api/update-profile", requireDatabase, protect, updateUserProfile);
app.post("/api/logout", logoutUser);
app.delete("/api/delete-user", requireDatabase, protect, deleteUser);
app.post("/api/forgot-password", requireDatabase, forgotPassword);
app.post("/api/reset-password", requireDatabase, resetPassword);
app.post("/api/send-login-code", requireDatabase, sendLoginCode);
app.post("/api/login-with-code", requireDatabase, loginWithCode);

export default app;
