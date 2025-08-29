const { body, param, query, validationResult } = require("express-validator");

// ✅ Create the missing handleValidationErrors function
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

// ✅ Vendor ID validation for route parameters
const vendorIdValidation = [
  param("id")
    .isInt({ min: 1 })
    .withMessage("Vendor ID must be a positive integer"),
  handleValidationErrors,
];

// ✅ Query parameters validation for filtering and pagination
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
      "suspended",
      "active",
      "inactive",
    ])
    .withMessage("Invalid status value"),
  handleValidationErrors,
];

// ✅ Create vendor validation (matches your database schema)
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

  // ✅ Optional fields for enhanced validation
  body("email")
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage("Please provide a valid email address"),

  body("phone")
    .optional()
    .isMobilePhone()
    .withMessage("Please provide a valid phone number"),

  body("address")
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Address must not exceed 500 characters"),

  body("business_type")
    .optional()
    .isIn(["individual", "company", "partnership", "corporation"])
    .withMessage("Invalid business type"),

  // ✅ Custom validation to ensure either email or phone is provided in contact_info
  body("contact_info").custom((value, { req }) => {
    const emailPattern = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/;
    const phonePattern = /[\+]?[1-9][\d]{3,14}/;

    if (!emailPattern.test(value) && !phonePattern.test(value)) {
      throw new Error(
        "Contact info must contain at least an email or phone number"
      );
    }
    return true;
  }),

  handleValidationErrors,
];

// ✅ Update vendor validation (all fields optional)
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

  body("email")
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage("Please provide a valid email address"),

  body("phone")
    .optional()
    .isMobilePhone()
    .withMessage("Please provide a valid phone number"),

  body("address")
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Address must not exceed 500 characters"),

  body("business_type")
    .optional()
    .isIn(["individual", "company", "partnership", "corporation"])
    .withMessage("Invalid business type"),

  // ✅ Ensure at least one field is being updated
  body().custom((value, { req }) => {
    const allowedFields = [
      "name",
      "contact_info",
      "email",
      "phone",
      "address",
      "business_type",
    ];
    const providedFields = Object.keys(req.body);
    const validFields = providedFields.filter((field) =>
      allowedFields.includes(field)
    );

    if (validFields.length === 0) {
      throw new Error("At least one field must be provided for update");
    }
    return true;
  }),

  handleValidationErrors,
];

// ✅ Rejection validation with proper reason requirement
const rejectVendorValidation = [
  body("reason")
    .trim()
    .isLength({ min: 10, max: 500 })
    .withMessage("Rejection reason must be between 10 and 500 characters")
    .matches(/^[a-zA-Z0-9\s\-.,!?()]+$/)
    .withMessage("Rejection reason contains invalid characters"),

  // ✅ Optional category for rejection reason
  body("category")
    .optional()
    .isIn([
      "incomplete_documents",
      "invalid_business",
      "poor_reputation",
      "duplicate_application",
      "policy_violation",
      "other",
    ])
    .withMessage("Invalid rejection category"),

  handleValidationErrors,
];

// ✅ Bulk operations validation
const bulkVendorValidation = [
  body("vendor_ids")
    .isArray({ min: 1, max: 50 })
    .withMessage("Vendor IDs must be an array with 1-50 items"),

  body("vendor_ids.*")
    .isInt({ min: 1 })
    .withMessage("Each vendor ID must be a positive integer"),

  handleValidationErrors,
];

// ✅ Status change validation
const statusChangeValidation = [
  body("status")
    .isIn(["active", "inactive", "suspended", "pending"])
    .withMessage("Invalid status value"),

  body("reason")
    .optional()
    .trim()
    .isLength({ min: 5, max: 300 })
    .withMessage("Status change reason must be between 5 and 300 characters"),

  handleValidationErrors,
];

// ✅ Contact vendor validation
const contactVendorValidation = [
  body("subject")
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage("Subject must be between 5 and 200 characters"),

  body("message")
    .trim()
    .isLength({ min: 20, max: 2000 })
    .withMessage("Message must be between 20 and 2000 characters"),

  body("type")
    .optional()
    .isIn(["info", "warning", "promotion", "update", "reminder"])
    .withMessage("Invalid message type"),

  body("priority")
    .optional()
    .isIn(["low", "normal", "high", "urgent"])
    .withMessage("Invalid priority level"),

  handleValidationErrors,
];

module.exports = {
  // ✅ Basic validations
  handleValidationErrors,
  vendorIdValidation,
  queryValidation,

  // ✅ CRUD validations
  createVendorValidation,
  updateVendorValidation,
  rejectVendorValidation,

  // ✅ Additional validations for extended functionality
  bulkVendorValidation,
  statusChangeValidation,
  contactVendorValidation,
};
