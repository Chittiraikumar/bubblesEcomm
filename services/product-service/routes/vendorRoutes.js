const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");

const vendorController = require("../controllers/vendorController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ Fixed validators with proper error handling
const { body, param, query, validationResult } = require("express-validator");

// ✅ Validation error handler middleware
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      status: "error",
      message: "Validation failed",
      errors: errors.array(),
    });
  }
  next();
};

// ✅ Vendor ID validation
const vendorIdValidation = [
  param("id")
    .isInt({ min: 1 })
    .withMessage("Vendor ID must be a positive integer"),
  handleValidationErrors,
];

// ✅ Create vendor validation (matching your model)
const createVendorValidation = [
  body("name")
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage("Vendor name must be between 2 and 255 characters")
    .matches(/^[a-zA-Z0-9\s\-&.,()]+$/)
    .withMessage("Vendor name contains invalid characters"),

  body("contact_info")
    .trim()
    .isLength({ min: 10, max: 1000 })
    .withMessage("Contact info must be between 10 and 1000 characters"),

  handleValidationErrors,
];

// ✅ Update vendor validation
const updateVendorValidation = [
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage("Vendor name must be between 2 and 255 characters")
    .matches(/^[a-zA-Z0-9\s\-&.,()]+$/)
    .withMessage("Vendor name contains invalid characters"),

  body("contact_info")
    .optional()
    .trim()
    .isLength({ min: 10, max: 1000 })
    .withMessage("Contact info must be between 10 and 1000 characters"),

  // ✅ Ensure at least one field is provided
  body().custom((value, { req }) => {
    const allowedFields = ["name", "contact_info"];
    const providedFields = Object.keys(req.body);
    const validFields = providedFields.filter((field) =>
      allowedFields.includes(field)
    );

    if (validFields.length === 0) {
      throw new Error(
        "At least one field (name or contact_info) must be provided for update"
      );
    }
    return true;
  }),

  handleValidationErrors,
];

// ✅ Rejection validation
const rejectVendorValidation = [
  body("reason")
    .trim()
    .isLength({ min: 10, max: 500 })
    .withMessage("Rejection reason must be between 10 and 500 characters")
    .matches(/^[a-zA-Z0-9\s\-.,!?()]+$/)
    .withMessage("Rejection reason contains invalid characters"),

  handleValidationErrors,
];

// ✅ Query validation for filtering
const queryValidation = [
  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Page must be a positive integer"),

  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("Limit must be between 1 and 100"),

  query("search")
    .optional()
    .isLength({ min: 2, max: 255 })
    .withMessage("Search term must be between 2 and 255 characters"),

  query("status")
    .optional()
    .isIn([
      "pending",
      "approved",
      "rejected",
      "active",
      "inactive",
      "suspended",
    ])
    .withMessage("Invalid status value"),

  handleValidationErrors,
];

// ✅ Rate Limiters
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: {
    status: "error",
    message: "Too many requests. Please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const createLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: {
    status: "error",
    message: "Too many vendor creation attempts. Please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const approvalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  message: {
    status: "error",
    message: "Too many approval/rejection attempts. Please slow down.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ✅ Apply general rate limiting to all vendor routes
router.use(generalLimiter);

// =========================================
// 📊 STATISTICS ROUTES
// =========================================

/**
 * @route   GET /api/vendors/stats
 * @desc    Get vendor statistics
 * @access  Admin only
 */
router.get(
  "/stats",
  verifyToken,
  verifyPermission("vendors", "view"),
  async (req, res) => {
    try {
      const vendors =
        (await vendorController.vendorModel?.getAllVendors()) || [];
      const stats = {
        total: vendors.length,
        pending: vendors.filter((v) => v.status === "pending").length,
        approved: vendors.filter((v) => v.status === "approved").length,
        rejected: vendors.filter((v) => v.status === "rejected").length,
        active: vendors.filter((v) => v.status === "active").length,
      };

      res.status(200).json({
        status: "success",
        message: "Vendor statistics fetched successfully",
        data: stats,
      });
    } catch (error) {
      console.error("❌ Get Vendor Stats Error:", error);
      res.status(500).json({
        status: "error",
        message: "Failed to fetch vendor statistics",
      });
    }
  }
);

// =========================================
// 📋 STATUS-SPECIFIC ROUTES
// =========================================

/**
 * @route   GET /api/vendors/pending
 * @desc    Get all pending vendor applications
 * @access  Admin only
 */
router.get(
  "/pending",
  verifyToken,
  verifyPermission("vendors", "view"),
  async (req, res) => {
    try {
      const vendors =
        (await vendorController.vendorModel?.getAllVendors()) || [];
      const pendingVendors = vendors.filter((v) => v.status === "pending");

      res.status(200).json({
        status: "success",
        message: "Pending vendors fetched successfully",
        data: pendingVendors,
      });
    } catch (error) {
      console.error("❌ Get Pending Vendors Error:", error);
      res.status(500).json({
        status: "error",
        message: "Failed to fetch pending vendors",
      });
    }
  }
);

/**
 * @route   GET /api/vendors/approved
 * @desc    Get all approved vendors
 * @access  Users with view permission
 */
router.get(
  "/approved",
  verifyToken,
  verifyPermission("vendors", "view"),
  async (req, res) => {
    try {
      const vendors =
        (await vendorController.vendorModel?.getAllVendors()) || [];
      const approvedVendors = vendors.filter((v) => v.status === "approved");

      res.status(200).json({
        status: "success",
        message: "Approved vendors fetched successfully",
        data: approvedVendors,
      });
    } catch (error) {
      console.error("❌ Get Approved Vendors Error:", error);
      res.status(500).json({
        status: "error",
        message: "Failed to fetch approved vendors",
      });
    }
  }
);

// =========================================
// 📝 MAIN CRUD ROUTES
// =========================================

/**
 * @route   POST /api/vendors
 * @desc    Create new vendor application
 * @access  Authenticated users with create permission
 */
router.post(
  "/",
  createLimiter,
  verifyToken,
  verifyPermission("vendors", "create"),
  createVendorValidation,
  vendorController.createVendor
);

/**
 * @route   GET /api/vendors
 * @desc    Get all vendors with optional filtering
 * @access  Authenticated users with view permission
 */
router.get(
  "/",
  verifyToken,
  verifyPermission("vendors", "view"),
  queryValidation,
  vendorController.getAllVendors
);

// =========================================
// 🎯 SINGLE VENDOR ROUTES (with ID parameter)
// =========================================

/**
 * @route   GET /api/vendors/:id
 * @desc    Get single vendor by ID
 * @access  Authenticated users with view permission
 */
router.get(
  "/:id",
  verifyToken,
  verifyPermission("vendors", "view"),
  vendorIdValidation,
  vendorController.getVendorById
);

/**
 * @route   PUT /api/vendors/:id
 * @desc    Update vendor information
 * @access  Authenticated users with edit permission
 */
router.put(
  "/:id",
  verifyToken,
  verifyPermission("vendors", "edit"),
  vendorIdValidation,
  updateVendorValidation,
  vendorController.updateVendor
);

/**
 * @route   DELETE /api/vendors/:id
 * @desc    Delete (soft delete) vendor
 * @access  Admin only
 */
router.delete(
  "/:id",
  verifyToken,
  verifyPermission("vendors", "delete"),
  vendorIdValidation,
  vendorController.deleteVendor
);

// =========================================
// ⚖️ APPROVAL WORKFLOW ROUTES
// =========================================

/**
 * @route   POST /api/vendors/:id/approve
 * @desc    Approve vendor application
 * @access  Admin only
 */
router.post(
  "/:id/approve",
  verifyToken,
  verifyPermission("vendors", "approve"),
  vendorIdValidation,
  approvalLimiter,
  vendorController.approveVendor
);

/**
 * @route   POST /api/vendors/:id/reject
 * @desc    Reject vendor application with reason
 * @access  Admin only
 */
router.post(
  "/:id/reject",
  verifyToken,
  verifyPermission("vendors", "reject"),
  vendorIdValidation,
  approvalLimiter,
  rejectVendorValidation,
  vendorController.rejectVendor
);

// =========================================
// 📜 HISTORY & AUDIT ROUTES
// =========================================

/**
 * @route   GET /api/vendors/:id/history
 * @desc    Get vendor approval/rejection history
 * @access  Authenticated users with view permission
 */
router.get(
  "/:id/history",
  verifyToken,
  verifyPermission("vendors", "view"),
  vendorIdValidation,
  vendorController.getVendorApprovalHistory
);

// =========================================
// 🔄 UTILITY ROUTES
// =========================================

/**
 * @route   GET /api/vendors/search
 * @desc    Search vendors by name or contact info
 * @access  Authenticated users with view permission
 */
router.get(
  "/search",
  verifyToken,
  verifyPermission("vendors", "view"),
  [
    query("q")
      .isLength({ min: 2, max: 255 })
      .withMessage("Search query must be between 2 and 255 characters"),
    handleValidationErrors,
  ],
  async (req, res) => {
    try {
      const { q } = req.query;
      const vendors =
        (await vendorController.vendorModel?.getAllVendors()) || [];

      const filteredVendors = vendors.filter(
        (vendor) =>
          vendor.name.toLowerCase().includes(q.toLowerCase()) ||
          vendor.contact_info.toLowerCase().includes(q.toLowerCase())
      );

      res.status(200).json({
        status: "success",
        message: "Vendor search completed successfully",
        data: filteredVendors,
        total: filteredVendors.length,
      });
    } catch (error) {
      console.error("❌ Search Vendors Error:", error);
      res.status(500).json({
        status: "error",
        message: "Failed to search vendors",
      });
    }
  }
);

// =========================================
// 📊 HEALTH CHECK ROUTE
// =========================================

/**
 * @route   GET /api/vendors/health
 * @desc    Check vendor service health
 * @access  Public
 */
router.get("/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "Vendor service is healthy",
    timestamp: new Date().toISOString(),
    service: "Vendor Management",
  });
});

// =========================================
// 🚫 ERROR HANDLING FOR UNKNOWN ROUTES
// =========================================

/**
 * Handle unknown vendor routes
 */
router.use("*", (req, res) => {
  res.status(404).json({
    status: "error",
    message: "Vendor route not found",
    path: req.originalUrl,
  });
});

module.exports = router;
