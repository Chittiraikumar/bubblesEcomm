const express = require("express");
const {
  createStore,
  getStoreById,
  getStoreByDomain,
  deleteStore,
} = require("../controllers/storeController");

const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");
const rateLimit = require("express-rate-limit");

const router = express.Router();

/**
 * ✅ Rate Limiters for Sensitive Routes
 */
const createStoreLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: {
    status: "error",
    message:
      "Too many store creation attempts from this IP. Please try again later.",
  },
});

const getStoreByIdLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    status: "error",
    message: "Too many requests to fetch store data. Please slow down.",
  },
});

const deleteStoreLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: {
    status: "error",
    message: "Too many delete requests from this IP. Please try again later.",
  },
});

/**
 * ✅ Public Route (no token needed)
 */
router.get("/get-by-domain", getStoreByDomain);

/**
 * ✅ Protected Routes with Token & Permission Validation + Rate Limiters
 */
router.get(
  "/getbydomain",
  verifyToken,
  verifyPermission("stores", "view"),
  getStoreByDomain
);

router.get(
  "/:id",
  getStoreByIdLimiter,
  verifyToken,
  verifyPermission("stores", "view"),
  getStoreById
);

router.post(
  "/create",
  createStoreLimiter,
  //verifyToken,
  //verifyPermission("stores", "create"),
  createStore
);

router.delete(
  "/:id",
  deleteStoreLimiter,
  verifyToken,
  verifyPermission("stores", "delete"),
  deleteStore
);

module.exports = router;
