const express = require("express");
const proxy = require("express-http-proxy");
const swaggerUi = require("swagger-ui-express");
const path = require("path");

// Load swagger.json from root directory (go up two levels: services -> root)
const swaggerDocument = require(path.join(__dirname, "../../swagger.json"));

require("dotenv").config({ path: path.join(__dirname, ".env") });

const app = express();

// Middleware
app.use(express.json());

// Swagger Documentation Route
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Health check endpoint
app.get("/health", (req, res) => {
    res.status(200).json({ status: "OK", service: "API Gateway" });
});

// API Gateway Proxy Routes
app.use("/api/auth", proxy(process.env.AUTH_SERVICE_URL || "http://localhost:5000"));
app.use("/api/stores", proxy(process.env.STORE_SERVICE_URL || "http://localhost:5002"));
app.use("/api/products", proxy(process.env.PRODUCT_SERVICE_URL || "http://localhost:5003"));
app.use("/api/cart", proxy(process.env.CART_SERVICE_URL || "http://localhost:5004"));

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
    console.log(`API Gateway running on port ${PORT}`);
    console.log(`Swagger documentation available at http://localhost:${PORT}/api-docs`);
});
