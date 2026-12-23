import { MongoClient, type Db } from "mongodb";

import { env } from "./env.js";

// One connection for the whole app. getDb() is called on every request but
// only connects the first time.
let client: MongoClient | null = null;

export const getDb = async (): Promise<Db> => {
  if (!client) {
    client = new MongoClient(env.mongodbUri);
    await client.connect();
  }
  return client.db(env.dbName);
};

export const closeDb = async (): Promise<void> => {
  if (client) {
    await client.close();
    client = null;
  }
};
