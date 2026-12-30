import Redis from "ioredis";
import { ENV } from "../config/env";

const redis = new Redis({
  host: ENV.REDIS_HOST,
  port: parseInt(ENV.REDIS_PORT),
  password: ENV.REDIS_PASSWORD,
  lazyConnect: true,
});

redis.on("error", (err) => {
  console.error("[Redis] Connection error:", err.message);
});

export default redis;
