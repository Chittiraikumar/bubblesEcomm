const express = require("express");
const { register, login, getUser } = require("../controllers/authController");
const { verifyToken } = require("../middlewares/authMiddleware");
const extractDomain = require("../middlewares/extractDomain");
const pool = require("../../../database/db-config");
const { refreshToken } = require("../controllers/authController");


const router = express.Router();


router.post("/register", extractDomain, (req, res, next) => {
    if (req.body.role === "owner") {
        return register(req, res, next);
    }
    next();
}, verifyToken, register);



router.post("/login", extractDomain, login);
router.get("/user", verifyToken, getUser);
router.post("/refresh-token", refreshToken);

module.exports = router;
