const { body, validationResult } = require("express-validator");
const { formatResponse } = require("../responseFormatter");

const createVendorValidation = [
  body("name").trim().notEmpty().withMessage("Vendor name is required."),
  body("contact_info").trim().notEmpty().withMessage("Contact info is required."),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json(formatResponse("error", "Validation failed", null, errors.array()));
    }
    next();
  }
];

const updateVendorValidation = [
  body("name").optional().trim().notEmpty().withMessage("Vendor name cannot be empty."),
  body("contact_info").optional().trim().notEmpty().withMessage("Contact info cannot be empty."),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json(formatResponse("error", "Validation failed", null, errors.array()));
    }
    next();
  }
];

const rejectVendorValidation = [
  body("reason").trim().notEmpty().withMessage("Rejection reason is required."),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json(formatResponse("error", "Validation failed", null, errors.array()));
    }
    next();
  }
];

module.exports = {
  createVendorValidation,
  updateVendorValidation,
  rejectVendorValidation
};
