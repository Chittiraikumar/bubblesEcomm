const express = require("express");
const proxy = require("express-http-proxy");

const app = express();

app.use("/api/auth", proxy("http://localhost:5000"));
app.use("/api/stores", proxy("http://localhost:5001"));

const PORT = 4000;
app.listen(PORT, () => console.log(`API Gateway running on port ${PORT}`));
