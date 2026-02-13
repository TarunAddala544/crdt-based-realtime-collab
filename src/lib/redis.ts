import { createClient } from "redis";
import crypto from "crypto";

export const INSTANCE_ID = crypto.randomUUID();

const redisUrl = process.env.REDIS_URL || "redis://redis:6379";

// Publisher client
export const redisPublisher = createClient({
  url: redisUrl,
});

// Subscriber client
export const redisSubscriber = createClient({
  url: redisUrl,
});

export async function connectRedis(): Promise<void> {
  redisPublisher.on("error", (err) => {
    console.error("[Redis Publisher Error]", err);
  });

  redisSubscriber.on("error", (err) => {
    console.error("[Redis Subscriber Error]", err);
  });

  await redisPublisher.connect();
  await redisSubscriber.connect();

  console.log("[Redis] Connected");
  console.log("[Instance ID]", INSTANCE_ID);
}

export interface RedisDocumentMessage {
  type: "DOCUMENT_EDIT";
  documentId: string;
  instanceId: string;
  version: number;
  content: string;
  timestamp: number;
}

