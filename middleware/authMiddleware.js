import jwt from "jsonwebtoken";
import User from "../models/User.js";

// The only user fields a client may see. This is a list of what to include, not what to leave
// out, so a new field on User (which also holds login codes, reset tokens, and the password
// hash) stays private until it is added here.
const PUBLIC_FIELDS = "firstName lastName email phone createdAt updatedAt";

const userIdFromToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET).id;
  } catch {
    return null;
  }
};

// Requires a valid Bearer token and puts its user, with only the public fields, on req.user.
export const protect = async (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "No token provided" });

  const userId = userIdFromToken(token);
  if (!userId) return res.status(401).json({ message: "Invalid or expired token" });

  try {
    req.user = await User.findById(userId).select(PUBLIC_FIELDS);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
  if (!req.user) return res.status(404).json({ message: "User not found" });
  next();
};

export default protect;
