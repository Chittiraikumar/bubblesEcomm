const express = require("express");
const router = express.Router();
const vendorController = require("../controllers/vendorController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware"); // Assume you have it
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ Public Vendor Registration
router.post("/", verifyToken, verifyPermission("vendors", "create"), vendorController.createVendor);

// ✅ Vendor Approval Workflow (Admin only)
router.post("/:id/approve", verifyToken, verifyPermission("vendors", "approve"), vendorController.approveVendor);
router.post("/:id/reject", verifyToken, verifyPermission("vendors", "reject"), vendorController.rejectVendor);

// ✅ Other CRUD (Protected)
router.get("/", verifyToken, verifyPermission("vendors", "view"), vendorController.getAllVendors);
router.get("/:id", verifyToken, verifyPermission("vendors", "view"), vendorController.getVendorById);
router.put("/:id", verifyToken, verifyPermission("vendors", "edit"), vendorController.updateVendor);
router.delete("/:id", verifyToken, verifyPermission("vendors", "delete"), vendorController.deleteVendor);

module.exports = router;
