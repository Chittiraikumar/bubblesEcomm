const express = require("express");
const { register, login, getUser } = require("../controllers/authController");
const { verifyToken } = require("../middlewares/authMiddleware");
const extractDomain = require("../middlewares/extractDomain");
const pool = require("../../../database/db-config");


const router = express.Router();


router.post("/register", verifyToken, extractDomain, register);
router.post("/login", extractDomain, login);
router.get("/user", verifyToken, getUser);

module.exports = router;
