const express = require("express");
const router = express.Router();
const { assignPermission } = require("../controllers/permissionController");
const { verifyToken } = require("../middlewares/authMiddleware");


// Route to assign permissions
router.post("/assign", verifyToken, assignPermission);

module.exports = router;
