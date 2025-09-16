const variantModel = require("../models/variantModel");
const mediaModel = require("../models/mediaModel");
const { processMediaUpload } = require("./mediaController");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

// ✅ Async handler wrapper for consistent error handling
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const variantController = {
  /**
   * ✅ Create Variant with Enhanced Validation
   */
  createVariant: asyncHandler(async (req, res) => {
    const { product_id, sku, price, weight, status } = req.body;

    // ✅ Input validation
    if (!product_id || !sku) {
      return res
        .status(400)
        .json(formatResponse("error", "product_id and sku are required"));
    }

    if (price !== undefined && (isNaN(price) || price < 0)) {
      return res
        .status(400)
        .json(formatResponse("error", "Price must be a valid positive number"));
    }

    // ✅ Check for duplicate SKU
    const duplicateExists = await variantModel.checkDuplicateSKU(
      sku,
      product_id
    );
    if (duplicateExists) {
      return res
        .status(409)
        .json(
          formatResponse(
            "error",
            `SKU '${sku}' already exists for this product`
          )
        );
    }

    const variant = await variantModel.createVariant({
      product_id,
      sku,
      price,
      weight,
      status,
    });

    res
      .status(201)
      .json(formatResponse("success", "Variant created successfully", variant));
  }),

  /**
   * ✅ Get Variants by Product ID with Pagination
   */
  getVariantsByProductId: asyncHandler(async (req, res) => {
    const { productId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 100); // Max 100
    const offset = (page - 1) * limit;

    // ✅ Validate product ID
    if (!productId || isNaN(productId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid product ID is required"));
    }

    const [variants, totalCount] = await Promise.all([
      variantModel.getVariantsByProductId(productId, limit, offset),
      variantModel.getVariantCountByProductId(productId),
    ]);

    res.status(200).json(
      formatResponse("success", "Variants fetched successfully", {
        variants,
        pagination: {
          totalItems: totalCount,
          totalPages: Math.ceil(totalCount / limit),
          currentPage: page,
          pageSize: limit,
        },
      })
    );
  }),

  /**
   * ✅ Get Variant by ID with Validation
   */
  getVariantById: asyncHandler(async (req, res) => {
    const { id } = req.params;

    // ✅ Validate variant ID
    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid variant ID is required"));
    }

    const variant = await variantModel.getVariantById(id);

    if (!variant) {
      return res.status(404).json(formatResponse("error", "Variant not found"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Variant fetched successfully", variant));
  }),

  /**
   * ✅ Update Variant with Enhanced Validation
   */
  updateVariant: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updateData = req.body;

    // ✅ Validate variant ID
    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid variant ID is required"));
    }

    // ✅ Validate price if provided
    if (
      updateData.price !== undefined &&
      (isNaN(updateData.price) || updateData.price < 0)
    ) {
      return res
        .status(400)
        .json(formatResponse("error", "Price must be a valid positive number"));
    }

    // ✅ Check if variant exists
    const existingVariant = await variantModel.getVariantById(id);
    if (!existingVariant) {
      return res.status(404).json(formatResponse("error", "Variant not found"));
    }

    // ✅ Check for duplicate SKU if SKU is being updated
    if (updateData.sku && updateData.sku !== existingVariant.sku) {
      const duplicateExists = await variantModel.checkDuplicateSKU(
        updateData.sku,
        existingVariant.product_id,
        id
      );
      if (duplicateExists) {
        return res
          .status(409)
          .json(
            formatResponse(
              "error",
              `SKU '${updateData.sku}' already exists for this product`
            )
          );
      }
    }

    const result = await variantModel.updateVariant(id, updateData);

    if (!result.success) {
      return res
        .status(400)
        .json(formatResponse("error", result.message || "Update failed"));
    }

    res.status(200).json(
      formatResponse("success", "Variant updated successfully", {
        variantId: id,
        affectedRows: result.affectedRows,
      })
    );
  }),

  /**
   * ✅ Delete Variant with Enhanced Validation
   */
  deleteVariant: asyncHandler(async (req, res) => {
    const { id } = req.params;

    // ✅ Validate variant ID
    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid variant ID is required"));
    }

    // ✅ Check if variant exists
    const existingVariant = await variantModel.getVariantById(id);
    if (!existingVariant) {
      return res.status(404).json(formatResponse("error", "Variant not found"));
    }

    const deleted = await variantModel.deleteVariant(id);

    if (!deleted) {
      return res
        .status(500)
        .json(formatResponse("error", "Failed to delete variant"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Variant deleted successfully"));
  }),

  /**
   * ✅ Get Variant by SKU
   */
  getVariantBySKU: asyncHandler(async (req, res) => {
    const { productId, sku } = req.params;

    if (!productId || !sku) {
      return res
        .status(400)
        .json(formatResponse("error", "Product ID and SKU are required"));
    }

    const variant = await variantModel.getVariantBySKU(productId, sku);

    if (!variant) {
      return res.status(404).json(formatResponse("error", "Variant not found"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Variant fetched successfully", variant));
  }),
  /**
   * ✅ Upload Variant Media
   */
  uploadVariantMedia: asyncHandler(async (req, res) => {
    const { variantId, is_primary = false, type = "image" } = req.body;
    const { id: userId } = req.user;

    // ✅ Process file upload with verification
    const fileData = await processMediaUpload(req);
    const fileUrl = fileData.url;

    // ✅ Validate variant
    const variant = await variantModel.getVariantById(variantId);
    if (!variant) {
      return res.status(404).json(formatResponse("error", "Variant not found"));
    }

    // ✅ Create media record (use variant_id; assume mediaModel supports it)
    const mediaData = {
      variant_id: variantId,
      url: fileUrl,
      type,
      is_primary: is_primary === "true",
    };

    const media = await mediaModel.createMedia(mediaData);

    res.status(200).json(
      formatResponse("success", "Media uploaded and saved for variant", {
        ...fileData,
        type,
        is_primary: mediaData.is_primary,
        mediaId: media.id,
      })
    );
  }),
};

module.exports = variantController;
