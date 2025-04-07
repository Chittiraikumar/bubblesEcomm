const express = require("express");
const router = express.Router();
const {
  assignPermission,
  createPermission,
  getAllPermissions,
} = require("../controllers/permissionController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");

router.post("/assign", verifyToken, assignPermission);
router.get("/list", verifyToken, getAllPermissions);
router.post("/create", verifyToken, createPermission);

module.exports = router;
