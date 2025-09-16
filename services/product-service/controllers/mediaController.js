const mediaModel = require("../models/mediaModel");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");
const path = require("path");
const fs = require("fs");

// ✅ Async handler wrapper for consistent error handling
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const mediaController = {
  /**
   * ✅ Upload Media File with Enhanced Validation
   */
  uploadMediaFile: asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json(formatResponse("error", "No file uploaded"));
    }

    // ✅ Validate file type
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "video/mp4",
      "video/webm",
    ];

    if (!allowedTypes.includes(req.file.mimetype)) {
      // ✅ Clean up uploaded file if invalid
      fs.unlinkSync(req.file.path);
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            "Invalid file type. Only images and videos are allowed."
          )
        );
    }

    // ✅ Validate file size (10MB limit)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (req.file.size > maxSize) {
      fs.unlinkSync(req.file.path);
      return res
        .status(400)
        .json(
          formatResponse("error", "File size too large. Maximum 10MB allowed.")
        );
    }

    const folder = req.headers["x-upload-folder"] || "general";
    const fileUrl = `${req.protocol}://${req.get("host")}/uploads/${folder}/${
      req.file.filename
    }`;

    res.status(200).json(
      formatResponse("success", "File uploaded successfully", {
        url: fileUrl,
        filename: req.file.filename,
        folder: folder,
        size: req.file.size,
        mimetype: req.file.mimetype,
      })
    );
  }),

  /**
   * ✅ Process Media Upload (Reusable Function)
   */
  processMediaUpload: async (req) => {
    if (!req.file) {
      throw new Error("No file uploaded");
    }

    const folder =
      req.headers["x-upload-folder"] || req.uploadFolder || "general";
    const filename = req.file.filename;
    const fullFilePath = path.join(process.cwd(), "uploads", folder, filename);

    // ✅ Verify file was actually saved to disk
    if (!fs.existsSync(fullFilePath)) {
      console.error(
        `❌ File verification failed: Expected file at ${fullFilePath} does not exist`
      );
      // Clean up if req.file.path exists but is invalid
      if (req.file.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      throw new Error(`File save verification failed for: ${filename}`);
    }

    console.log(
      `✅ File verified successfully: ${filename} at ${fullFilePath} (size: ${req.file.size} bytes)`
    );

    const fileUrl = `${req.protocol}://${req.get(
      "host"
    )}/uploads/${folder}/${filename}`;

    return {
      url: fileUrl,
      filename,
      folder,
      path: fullFilePath,
      size: req.file.size,
      mimetype: req.file.mimetype,
    };
  },

  /**
   * ✅ Create Media - URL Validation REMOVED
   */
  createMedia: asyncHandler(async (req, res) => {
    const { product_id, url, type, is_primary } = req.body;

    // ✅ Basic input validation - only check required fields
    if (!product_id || !url) {
      return res
        .status(400)
        .json(formatResponse("error", "product_id and url are required"));
    }

    // ✅ URL VALIDATION REMOVED - Accept any URL format

    // ✅ Check for duplicate URL
    const duplicateMedia = await mediaModel.getMediaByURL(product_id, url);
    if (duplicateMedia) {
      return res
        .status(409)
        .json(
          formatResponse(
            "error",
            "Media with this URL already exists for this product"
          )
        );
    }

    const media = await mediaModel.createMedia({
      product_id,
      url: url.trim(), // Just trim whitespace
      type: type || "image",
      is_primary: is_primary || false,
    });

    res
      .status(201)
      .json(formatResponse("success", "Media created successfully", media));
  }),

  /**
   * ✅ Get Media by Product ID with Enhanced Response
   */
  getMediaByProductId: asyncHandler(async (req, res) => {
    const { productId } = req.params;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);

    // ✅ Validate product ID
    if (!productId || isNaN(productId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid product ID is required"));
    }

    const [media, totalCount] = await Promise.all([
      mediaModel.getMediaByProductId(productId, limit),
      mediaModel.getMediaCountByProductId(productId),
    ]);

    res.status(200).json(
      formatResponse("success", "Media fetched successfully", {
        media,
        totalCount,
        productId: parseInt(productId),
      })
    );
  }),

  /**
   * ✅ Get Media by ID with Validation
   */
  getMediaById: asyncHandler(async (req, res) => {
    const { id } = req.params;

    // ✅ Validate media ID
    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid media ID is required"));
    }

    const media = await mediaModel.getMediaById(id);

    if (!media || media.status === "deleted") {
      return res.status(404).json(formatResponse("error", "Media not found"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Media fetched successfully", media));
  }),

  /**
   * ✅ Update Media - URL Validation REMOVED
   */
  updateMedia: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updateData = req.body;

    // ✅ Validate media ID
    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid media ID is required"));
    }

    // ✅ URL VALIDATION REMOVED - Accept any URL format
    // No URL validation here - just trim if provided
    if (updateData.url && updateData.url.trim) {
      updateData.url = updateData.url.trim();
    }

    // ✅ Check if media exists
    const existingMedia = await mediaModel.getMediaById(id);
    if (!existingMedia) {
      return res.status(404).json(formatResponse("error", "Media not found"));
    }

    const result = await mediaModel.updateMedia(id, updateData);

    if (!result.success) {
      return res
        .status(400)
        .json(formatResponse("error", result.message || "Update failed"));
    }

    res.status(200).json(
      formatResponse("success", "Media updated successfully", {
        mediaId: id,
        affectedRows: result.affectedRows,
      })
    );
  }),

  /**
   * ✅ Delete Media (Soft Delete) with Validation
   */
  deleteMedia: asyncHandler(async (req, res) => {
    const { id } = req.params;

    // ✅ Validate media ID
    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid media ID is required"));
    }

    // ✅ Check if media exists
    const existingMedia = await mediaModel.getMediaById(id);
    if (!existingMedia) {
      return res.status(404).json(formatResponse("error", "Media not found"));
    }

    const deleted = await mediaModel.softDeleteMediaById(id);

    if (!deleted) {
      return res
        .status(500)
        .json(formatResponse("error", "Failed to delete media"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Media deleted successfully"));
  }),

  /**
   * ✅ Set Primary Media
   */
  setPrimaryMedia: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { product_id } = req.body;

    if (!id || isNaN(id) || !product_id || isNaN(product_id)) {
      return res
        .status(400)
        .json(
          formatResponse("error", "Valid media ID and product ID are required")
        );
    }

    const success = await mediaModel.setPrimaryMedia(id, product_id);

    if (!success) {
      return res
        .status(404)
        .json(formatResponse("error", "Media not found or update failed"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Primary media set successfully"));
  }),
};

module.exports = mediaController;
