const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const storeRoutes = require("./routes/storeRoutes");

dotenv.config();

const app = express();
app.use(express.json());
app.use(cors());

app.use("/api/store", storeRoutes);

const PORT = process.env.PORT || 5002;
app.listen(PORT, () => console.log(`Store Service running on port ${PORT}`));