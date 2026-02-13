import { createServer } from "http";
import app from "./app";
import { initializeWebSocketServer } from "./modules/collaboration/socketServer";
import { DocumentStateManager } from "./modules/collaboration/documentStateManager";
import { pool } from "./infra/db/client";
import { connectRedis, redisPublisher, redisSubscriber } from "./lib/redis";

const server = createServer(app);

// ✅ Single shared instance
const documentStateManager = new DocumentStateManager(pool);

// ✅ Inject into WebSocket layer
initializeWebSocketServer(server, documentStateManager);

async function startServer() {
  try {
    // 🔴 Connect Redis first
    await connectRedis();

    server.listen(4000, "0.0.0.0", () => {
      console.log("Server running on port 4000");
    });

  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

startServer();

async function gracefulShutdown() {
  console.log("Graceful shutdown initiated...");

  try {
    // Flush in-memory documents
    await documentStateManager.flushAll();
    console.log("All documents flushed to database.");

    // Close HTTP server
    server.close(() => {
      console.log("HTTP server closed.");
    });

    // Close Redis
    await redisPublisher.quit();
    await redisSubscriber.quit();
    console.log("Redis connections closed.");

    // Close DB pool
    await pool.end();
    console.log("Database connection closed.");

    process.exit(0);

  } catch (err) {
    console.error("Error during shutdown:", err);
    process.exit(1);
  }
}

// Docker sends SIGTERM
process.on("SIGTERM", gracefulShutdown);

// Ctrl+C sends SIGINT
process.on("SIGINT", gracefulShutdown);
