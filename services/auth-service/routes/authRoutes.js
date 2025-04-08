const express = require("express");
const rateLimit = require("express-rate-limit");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const pool = require("../database/db-config");
const {
  register,
  login,
  getUser,
  registerCustomerByDomain,
  loginCustomerByDomain,
  getUsersByStore,
} = require("../controllers/authController");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");
const userModel = require("../models/userModel");

const router = express.Router();

/**
 * ✅ Rate Limiters for Sensitive Routes
 */

// General purpose limiter
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per window
  message: {
    status: "error",
    message: "Too many requests from this IP. Please try again later.",
  },
});

// Customer Registration Limiter
const registerCustomerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5, // 5 registration attempts per 15 minutes
  message: {
    status: "error",
    message: "Too many customer registration attempts. Please try again later.",
  },
});

// Customer Login Limiter
const loginCustomerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10, // 10 login attempts per 15 minutes
  message: {
    status: "error",
    message: "Too many login attempts. Please try again later.",
  },
});

// Admin / Manager / Owner Login Limiter
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10, // 10 login attempts per 15 minutes
  message: {
    status: "error",
    message: "Too many login attempts. Please try again later.",
  },
});

// Register route: Only owners can use the register route
router.post(
  "/register",
  generalLimiter, // Optional limiter to prevent mass registrations
  (req, res, next) => {
    if (req.body.role === "owner") {
      return register(req, res, next); // ✅ Skip extractDomain & verifyToken for Owner
    }
    next();
  },

  verifyToken,
  register
);

// Customer Registration with Limiter
router.post(
  "/register-customer",
  registerCustomerLimiter,
  registerCustomerByDomain
);

// Customer Login with Limiter
router.post("/login-customer", loginCustomerLimiter, loginCustomerByDomain);

// Create route: For regular user creation (admin, manager, etc.)
router.post(
  "/create",
  generalLimiter, // Optional: limit employee/admin creation
  verifyToken,
  register
);

// Login route: Dynamic store handling with limiter
router.post(
  "/login",
  loginLimiter,
  async (req, res, next) => {
    const { email } = req.body;

    // ✅ Check if the user is an Owner
    if (await userModel.iscust(email)) {
      return res
        .status(401)
        .json(formatResponse("error", "Unauthorized access"));
    }

    // ✅ Check if the user is an Owner
    if (await userModel.isOwner(email)) {
      return login(req, res, next); // ✅ Skip extractDomain for Owners
    }

    next(); // Continue for Non-Owners
  },

  login
);

// Get user route: Optionally rate limited for excessive calls
router.get("/user", generalLimiter, verifyToken, getUser);
router.get("/users/employee", verifyToken, getUsersByStore);

module.exports = router;
