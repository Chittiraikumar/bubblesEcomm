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
        AUTH_DB_NAME: "pm2_bubbles_ecomm_auth_db",
        STORE_DB_NAME: "pm2_bubbles_ecomm_store_db",
      },
    },
    {
      name: "gateway-service",
      script: "./services/gateway-service/server.js",
      instances: "1",
      exec_mode: "cluster",
      watch: true,
      env: {
        NODE_ENV: "development",
        PORT: 5001,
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
