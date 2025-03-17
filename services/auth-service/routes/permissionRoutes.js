const express = require("express");
const router = express.Router();

// ✅ Permission controllers
const {
  assignPermission,
  createPermission,
  getAllPermissions
} = require("../controllers/permissionController");

// ✅ Middleware for token verification and optional permission checks
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
// You can use `verifyPermission` if you want to restrict specific routes further.

// ===============================================
// ✅ Routes for Permission Management (Admin Only?)
// ===============================================

/**
 * ✅ Assign a permission to a role
 * Requires: verifyToken (auth)
 * Optionally: Add verifyPermission if you want to restrict to certain roles (ex: admin only)
 */
router.post("/assign", verifyToken, assignPermission);

/**
 * ✅ Get a list of all available permissions
 */
router.get("/list", verifyToken, getAllPermissions);

/**
 * ✅ Create a new permission (feature + action)
 */
router.post("/create", verifyToken, createPermission);

module.exports = router;
