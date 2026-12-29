// Starts one throwaway MongoDB for the whole test run. The first run downloads the MongoDB
// binary, which can take a few minutes; later runs use the cached copy.
import { MongoMemoryServer } from "mongodb-memory-server";

export default async function setup(project) {
  const server = await MongoMemoryServer.create();
  project.provide("mongoUri", server.getUri());
  return () => server.stop();
}
