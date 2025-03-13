const express = require("express");
const router = express.Router();

// ✅ Corrected imports
const { assignPermission, createPermission, getAllPermissions } = require("../controllers/permissionController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ Ensure createUser is actually required in this file
let createUser;
try {
    createUser = require("../controllers/userController").createUser;
} catch (error) {
    console.warn("⚠️ `createUser` not found in `userController.js`. Ignoring this route.");
}

// ✅ Route to assign permissions
router.post("/assign", verifyToken, assignPermission);

// ✅ Route to list all permissions
router.get("/list", verifyToken, getAllPermissions);

// ✅ Route to create a permission
router.post("/create", verifyToken, createPermission);

// ✅ Conditionally add `create-user` route only if `createUser` is found
if (createUser) {
    router.post(
        "/create-user",
        verifyToken,
        verifyPermission("users", "create"), // ✅ Ensure `verifyPermission` is correctly exported
        createUser
    );
}

module.exports = router;
