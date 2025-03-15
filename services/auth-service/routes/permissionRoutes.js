const express = require("express");
const router = express.Router();

// ✅ Corrected imports
const { assignPermission, createPermission, getAllPermissions } = require("../controllers/permissionController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");


// ✅ Route to assign permissions
router.post("/assign", verifyToken, assignPermission);

// ✅ Route to list all permissions
router.get("/list", verifyToken, getAllPermissions);

// ✅ Route to create a permission
router.post("/create", verifyToken, createPermission);


module.exports = router;
