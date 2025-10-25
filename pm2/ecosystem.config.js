module.exports = {
  apps: [
    {
      name: "auth-service",
      script: "./services/auth-service/server.js",
      instances: "1",
      exec_mode: "cluster",
      watch: true,
      env: {
        NODE_ENV: "development",
        PORT: 5000,
      },
    },
    {
      name: "store-service",
      script: "./services/store-service/server.js",
      instances: "1",
      exec_mode: "cluster",
      watch: true,
      env: {
        NODE_ENV: "development",
        PORT: 5002,
      },
    },
    {
      name: "gateway-service",
      script: "./services/gateway-service/server.js",  // CORRECT - from root
      instances: "1",
      exec_mode: "fork",
      watch: false,
      ignore_watch: ["node_modules", "logs", "*.log"],  // Added ignore
      env: {
        NODE_ENV: "development",
        PORT: 4000,
      },
    },
    {
      name: "product-service",
      script: "./services/product-service/server.js",
      instances: "1",
      exec_mode: "cluster",
      watch: true,
      env: {
        NODE_ENV: "development",
        PORT: 5003,
      },
    },
    {
      name: "cart-service",
      script: "./services/cart-service/server.js",
      instances: "1",
      exec_mode: "cluster",
      watch: true,
      env: {
        NODE_ENV: "development",
        PORT: 5004,
      },
    },
    {
      name: "checkout-service",
      script: "./services/checkout-service/server.js",
      instances: "1",
      exec_mode: "cluster",
      watch: true,
      env: {
        NODE_ENV: "development",
        PORT: 5005,
      },
    },
  ],
};
