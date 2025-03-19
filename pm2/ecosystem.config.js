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
      },
    },
  ],
};
