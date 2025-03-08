module.exports = {
  apps: [
    {
      name: "auth-service",
      script: "./services/auth-service/server.js",
      instances: "1", // max
      exec_mode: "cluster",
      watch: true,
      env: {
        NODE_ENV: "development",
        PORT: 5000,
        DB_HOST: "localhost",
        DB_USER: "root",
        DB_PASSWORD: "",
        DB_NAME: "pm2_bubbles_ecomm_auth_db",
        JWT_SECRET: "881548af1a58445e20670e7e3dcf6382cfc0fb638cc66e6564934dd5784410f0",
        JWT_REFRESH_SECRET: "dd9f4443e62e2f366fe64b5a54e0e53f2899a7ad3895531e3375cccfc93b51e8",
        STORE_SERVICE_URL: "http://localhost:5002",
        ALLOW_OWNER_CREATION: true,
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
        DB_HOST: "localhost",
        DB_USER: "root",
        DB_PASSWORD: "",
        DB_NAME: "pm2_bubbles_ecomm_store_db",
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
        PORT: 4000,
      },
    },
  ],
};
