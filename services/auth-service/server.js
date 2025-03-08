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
app.use(cors());

app.use("/api/auth", authRoutes);
app.use("/api/permissions", permissionRoutes);

app.use(errorHandler);



const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Auth Service running on port ${PORT}`));
