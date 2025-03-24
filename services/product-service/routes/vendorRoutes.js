const express = require("express");
const router = express.Router();
const vendorController = require("../controllers/vendorController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");
const {
  createVendorValidation,
  updateVendorValidation,
  rejectVendorValidation
} = require("../../../shared/middlewares/Validators/vendorValidator");

// ✅ Public Vendor Registration
router.post("/", verifyToken, verifyPermission("vendors", "create"), createVendorValidation, vendorController.createVendor);

// ✅ Vendor Approval Workflow (Admin only)
router.post("/:id/approve", verifyToken, verifyPermission("vendors", "approve"), vendorController.approveVendor);
router.post("/:id/reject", verifyToken, verifyPermission("vendors", "reject"), rejectVendorValidation, vendorController.rejectVendor);

// ✅ Other CRUD (Protected)
router.get("/", verifyToken, verifyPermission("vendors", "view"), vendorController.getAllVendors);
router.get("/:id", verifyToken, verifyPermission("vendors", "view"), vendorController.getVendorById);
router.put("/:id", verifyToken, verifyPermission("vendors", "edit"), updateVendorValidation, vendorController.updateVendor);
router.delete("/:id", verifyToken, verifyPermission("vendors", "delete"), vendorController.deleteVendor);

router.get("/:id/history", verifyToken, verifyPermission("vendors", "view"), vendorController.getVendorApprovalHistory);

module.exports = router;
