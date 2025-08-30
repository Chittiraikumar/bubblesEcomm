const attributeModel = require("../models/attributeModel");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

// ✅ Async handler wrapper for consistent error handling
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const attributeController = {
  /**
   * ✅ Create Attribute with Validation
   */
  createAttribute: asyncHandler(async (req, res) => {
    const { variant_id, attribute_name, attribute_value, unit } = req.body;

    // ✅ Input validation
    if (!variant_id || !attribute_name || !attribute_value) {
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            "variant_id, attribute_name, and attribute_value are required"
          )
        );
    }

    const attribute = await attributeModel.createAttribute({
      variant_id,
      attribute_name,
      attribute_value,
      unit,
    });

    res
      .status(201)
      .json(
        formatResponse("success", "Attribute created successfully", attribute)
      );
  }),

  /**
   * ✅ Get Attributes by Variant ID
   */
  getAttributesByVariantId: asyncHandler(async (req, res) => {
    const { variantId } = req.params;

    // ✅ Validate variant ID
    if (!variantId || isNaN(variantId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid variant ID is required"));
    }

    const attributes = await attributeModel.getAttributesByVariantId(variantId);

    res.status(200).json(
      formatResponse("success", "Attributes fetched successfully", {
        count: attributes.length,
        attributes,
      })
    );
  }),

  /**
   * ✅ Update Attribute with Validation
   */
  updateAttribute: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updateData = req.body;

    // ✅ Validate attribute ID
    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid attribute ID is required"));
    }

    // ✅ Check if attribute exists
    const existingAttribute = await attributeModel.getAttributeById(id);
    if (!existingAttribute) {
      return res
        .status(404)
        .json(formatResponse("error", "Attribute not found"));
    }

    const result = await attributeModel.updateAttribute(id, updateData);

    if (!result.success) {
      return res
        .status(400)
        .json(formatResponse("error", result.message || "Update failed"));
    }

    res.status(200).json(
      formatResponse("success", "Attribute updated successfully", {
        attributeId: id,
        affectedRows: result.affectedRows,
      })
    );
  }),

  /**
   * ✅ Delete Attribute (Soft Delete)
   */
  deleteAttribute: asyncHandler(async (req, res) => {
    const { id } = req.params;

    // ✅ Validate attribute ID
    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid attribute ID is required"));
    }

    // ✅ Check if attribute exists
    const existingAttribute = await attributeModel.getAttributeById(id);
    if (!existingAttribute) {
      return res
        .status(404)
        .json(formatResponse("error", "Attribute not found"));
    }

    // ✅ FIXED: Use correct method for soft delete
    const deleted = await attributeModel.softDeleteAttribute(id);

    if (!deleted) {
      return res
        .status(500)
        .json(formatResponse("error", "Failed to delete attribute"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Attribute deleted successfully"));
  }),

  /**
   * ✅ Get Attribute by ID
   */
  getAttributeById: asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid attribute ID is required"));
    }

    const attribute = await attributeModel.getAttributeById(id);

    if (!attribute) {
      return res
        .status(404)
        .json(formatResponse("error", "Attribute not found"));
    }

    res
      .status(200)
      .json(
        formatResponse("success", "Attribute fetched successfully", attribute)
      );
  }),
};

module.exports = attributeController;
