const express = require("express");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const extractDomain = require("../middlewares/extractDomain");
const pool = require("../../../database/db-config");
const { refreshToken } = require("../controllers/authController");
const { register, login, getUser } = require("../controllers/authController");
const userModel = require("../models/userModel");

const router = express.Router();

// Register route: Only owners can use the register route
router.post(
  "/register",
  (req, res, next) => {
    if (req.body.role === "owner") {
      return register(req, res, next); // ✅ Skip extractDomain & verifyToken for Owner
    }
    next();
  },
  extractDomain, // ✅ Required only for non-owner roles
  verifyToken, 
  register
);


// Create route: For regular user creation (admin, manager, etc.)
router.post("/create", verifyToken, register);

// Login route: Dynamic store handling
router.post(
  "/login",
  async (req, res, next) => {
    const { email } = req.body;

    // ✅ Check if the user is an Owner
    if (await userModel.isOwner(email)) {
      return login(req, res, next); // ✅ Skip `extractDomain` for Owners
    }

    next(); // Continue for Non-Owners
  },
  extractDomain, // ✅ Only for non-owner roles
  login
);


// Get user route: Fetch logged-in user details
router.get("/user", verifyToken, getUser);

// Refresh token route: To refresh the access token using the refresh token
router.post("/refresh-token", refreshToken);

module.exports = router;
