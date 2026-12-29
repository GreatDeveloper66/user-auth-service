import connectDB from "../config/db.js";

// Goes in front of every route that uses the database. Reconnects if needed, and answers 503
// when the database can't be reached instead of leaving the query to time out.
export const requireDatabase = async (req, res, next) => {
  if (await connectDB()) return next();
  res.status(503).json({ message: "The service is temporarily unavailable. Please try again in a minute." });
};

export default requireDatabase;
