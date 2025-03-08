const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const authRoutes = require("./routes/authRoutes");
const permissionRoutes = require("./routes/permissionRoutes"); 
const pool = require("../../database/db-config");
const errorHandler = require("../../shared/middlewares/errorHandler");
const formatResponse = require("../../shared/middlewares/responseFormatter");

dotenv.config();

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true })); 
app.use(cors());

// ✅ Database Connection Check
pool.getConnection((err, connection) => {
    if (err) {
        console.error("❌ Database connection failed:", err);
        process.exit(1);
    } else {
        console.log("✅ Database connected successfully");
        connection.release();
    }
});

// ✅ Routes
app.use("/api/auth", authRoutes);
app.use("/api/permissions", permissionRoutes);

// ✅ Health Check
app.get("/api/health", (req, res) => {
    res.json({ status: "success", message: "Auth Service is running!" });
});

// ✅ Handle Unknown Routes
app.use((req, res, next) => {
    res.status(404).json(formatResponse("error", "Route not found"));
});

// ✅ Global Error Handler
app.use(errorHandler);

// ✅ Start Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Auth Service running on port ${PORT}`));
