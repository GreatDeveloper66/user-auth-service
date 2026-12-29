// Entry point for Vercel and for running locally. The routes are in src/app.js.
import dotenv from "dotenv";
import { pathToFileURL } from "node:url";
import app from "./app.js";
import connectDB from "../config/db.js";

dotenv.config();
connectDB(); // connect early; requireDatabase retries if this fails

// Vercel imports this file and serves the exported app. When run directly
// (npm run dev / npm start), listen on PORT so the service works locally.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Listening on http://localhost:${port}`));
}

export default app;
