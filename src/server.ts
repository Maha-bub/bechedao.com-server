import { app } from "./app.js";
import { closeDb } from "./config/db.js";
import { env } from "./config/env.js";

const server = app.listen(env.port, () => {
  console.log(`Bechedaw API listening on http://localhost:${env.port}`);
});

const shutdown = async () => {
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
