const express = require("express");
const {
    createStore,
    getStoreById,
    getStoreByDomain,
    deleteStore
} = require("../controllers/storeController");

const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");
const rateLimit = require("express-rate-limit");

const router = express.Router();

/**
 * ✅ Rate Limiter for Sensitive Routes
 * Limits create store attempts per IP
 */
const createStoreLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes window
    max: 10, // limit each IP to 10 requests per windowMs
    message: {
        status: "error",
        message: "Too many store creation attempts from this IP. Please try again later."
    }
});

/**
 * ✅ Public Route (no token needed)
 * Example: store service called by other services/middleware
 */
router.get("/get-by-domain", getStoreByDomain);

/**
 * ✅ Protected Routes with Token & Permission Validation
 */
router.get(
    "/:id",
    verifyToken,
    verifyPermission("stores", "view"),
    getStoreById
);

router.post(
    "/create",
    createStoreLimiter,                           // ✅ Rate limiter added here
    verifyToken,
    verifyPermission("stores", "create"),
    createStore
);

router.delete(
    "/:id",
    verifyToken,
    verifyPermission("stores", "delete"),
    deleteStore
);

module.exports = router;
