const redis = require("redis");

const client = redis.createClient({
  socket: {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: process.env.REDIS_PORT || 6379
  }
});

client.on("error", (err) => console.error("❌ Redis Client Error", err));

(async () => {
  await client.connect();
  console.log("🚀 Redis client connected");
})();

module.exports = client;