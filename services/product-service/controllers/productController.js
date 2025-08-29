const productModel = require("../models/productModel");
const variantModel = require("../models/variantModel");
const attributeModel = require("../models/attributeModel");
const mediaModel = require("../models/mediaModel");
const reviewModel = require("../models/reviewModel");
const vendorModel = require("../models/vendorModel");
const categoryModel = require("../models/categoryModel");
const historyModel = require("../models/historyModel");

const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");
const { processMediaUpload } = require("../controllers/mediaController");
const { v4: uuidv4 } = require("uuid");

// ✅ Async handler wrapper for error handling
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const productController = {
  /**
   * ✅ Create Product with Enhanced Validation
   */
  createProduct: asyncHandler(async (req, res) => {
    const { product, variants = [], media = [] } = req.body;
    const { id: userId, storeId, vendorId: userVendorId } = req.user;

    // ✅ Validation
    if (!storeId) {
      return res
        .status(403)
        .json(formatResponse("error", "Store not associated with user"));
    }

    const vendorId = userVendorId || product.vendor_id;
    if (!vendorId) {
      return res
        .status(403)
        .json(formatResponse("error", "Vendor not associated with product"));
    }

    // ✅ Validate vendor and category exist
    const [vendorExists, categoryExists] = await Promise.all([
      vendorModel.getVendorById(vendorId),
      categoryModel.getCategoryById(product.category_id),
    ]);

    if (!vendorExists) {
      return res
        .status(404)
        .json(formatResponse("error", "Vendor does not exist"));
    }

    if (!categoryExists) {
      return res
        .status(400)
        .json(formatResponse("error", "Category does not exist"));
    }

    // ✅ Validate unique SKUs
    if (variants.length > 0) {
      const skus = variants.map((v) => v.sku);
      const uniqueSkus = new Set(skus);
      if (skus.length !== uniqueSkus.size) {
        return res
          .status(400)
          .json(formatResponse("error", "Duplicate SKUs found in variants"));
      }
    }

    // ✅ Add store/vendor IDs
    product.store_id = storeId;
    product.vendor_id = vendorId;

    const newProduct = await productModel.createProduct({
      productData: product,
      variants,
      media,
      createdBy: userId,
    });

    res.status(201).json(
      formatResponse("success", "Product created successfully", {
        productId: newProduct.productId,
        productUuid: newProduct.uuid,
      })
    );
  }),

  /**
   * ✅ Get All Products with Enhanced Filtering
   */
  getAllProducts: asyncHandler(async (req, res) => {
    const { role, storeId } = req.user;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID missing in token"));
    }

    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 10, 100); // Max 100
    const offset = (page - 1) * limit;

    const filters = {
      name: req.query.name || null,
      status: req.query.status || null,
      category_id: req.query.category_id || null,
    };

    const result = await productModel.getAllProducts(
      storeId,
      role,
      filters,
      limit,
      offset
    );

    res.status(200).json(
      formatResponse("success", "Products fetched successfully", {
        products: result.products,
        pagination: {
          totalItems: result.totalItems,
          totalPages: result.totalPages,
          currentPage: result.currentPage,
          pageSize: result.pageSize,
        },
      })
    );
  }),

  /**
   * ✅ Get Product by UUID with Full Details
   */
  getProductByUUID: async (req, res, next) => {
    try {
      const { uuid } = req.params;
      const product = await productModel.getProductByUUID(uuid);

      if (!product) {
        return res
          .status(404)
          .json(formatResponse("error", "Product not found"));
      }

      res
        .status(200)
        .json(
          formatResponse("success", "Product fetched successfully", { product })
        );
    } catch (error) {
      next(error);
    }
  },

  /**
   * ✅ Update Product with History Logging
   */
  updateProduct: asyncHandler(async (req, res) => {
    const { uuid } = req.params;
    const { product = {} } = req.body;
    const { id: userId, storeId } = req.user;

    // ✅ Get old product for history
    const oldProduct = await productModel.getProductByUUID(uuid);
    if (!oldProduct) {
      return res.status(404).json(formatResponse("error", "Product not found"));
    }

    const result = await productModel.updateProduct(storeId, uuid, product);

    // ✅ Log history if changes were made
    if (Object.keys(product).length > 0) {
      await historyModel.logHistory({
        product_id: oldProduct.id,
        action: "updated",
        changed_by: userId,
        changes: {
          before: {
            name: oldProduct.name,
            description: oldProduct.description,
            status: oldProduct.status,
          },
          after: product,
        },
      });
    }

    res
      .status(200)
      .json(formatResponse("success", "Product updated successfully", result));
  }),

  /**
   * ✅ Delete Product with Enhanced Validation
   */
  deleteProduct: asyncHandler(async (req, res) => {
    const { uuid } = req.params;
    const { id: userId, storeId } = req.user;

    const product = await productModel.getProductByUUID(uuid);
    if (!product) {
      return res.status(404).json(formatResponse("error", "Product not found"));
    }

    const deleted = await productModel.deleteProduct(product.id);
    if (!deleted) {
      return res
        .status(500)
        .json(formatResponse("error", "Failed to delete product"));
    }

    // ✅ Log deletion
    await historyModel.logHistory({
      product_id: product.id,
      action: "deleted",
      changed_by: userId,
      changes: { deleted: product },
    });

    res
      .status(200)
      .json(formatResponse("success", "Product deleted successfully"));
  }),

  /**
   * ✅ Search Products with Enhanced Performance
   */
  searchProducts: asyncHandler(async (req, res) => {
    const { name } = req.query;
    const { storeId } = req.user;

    if (!name || !name.trim()) {
      return res
        .status(400)
        .json(formatResponse("error", "Search query is required"));
    }

    const results = await productModel.searchProductsWithInventoryByName(
      storeId,
      name.trim()
    );

    if (!results.length) {
      return res
        .status(404)
        .json(formatResponse("error", "No matching products found"));
    }

    res.status(200).json(
      formatResponse("success", "Products found", {
        count: results.length,
        products: results,
      })
    );
  }),

  /**
   * ✅ Get Product Statistics
   */
  getProductStats: asyncHandler(async (req, res) => {
    const { storeId } = req.user;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID missing in token"));
    }

    const stats = await productModel.getProductStats(storeId);

    res
      .status(200)
      .json(
        formatResponse(
          "success",
          "Product statistics fetched successfully",
          stats
        )
      );
  }),

  /**
   * ✅ Create Product with Features
   */
  createProductWithFeatures: asyncHandler(async (req, res) => {
    const { product, variants = [] } = req.body;
    const { id: userId, storeId, vendorId: userVendorId } = req.user;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Missing store association"));
    }

    const vendorId = userVendorId || product.vendor_id;
    if (!vendorId) {
      return res
        .status(400)
        .json(formatResponse("error", "Missing vendor association"));
    }

    // ✅ Validate category
    const category = await categoryModel.getCategoryById(product.category_id);
    if (!category) {
      return res
        .status(400)
        .json(formatResponse("error", "Invalid category ID"));
    }

    // ✅ Create product with features
    const newProduct = await productModel.createProduct({
      productData: { ...product, store_id: storeId, vendor_id: vendorId },
      variants,
      media: [],
      createdBy: userId,
    });

    res.status(201).json(
      formatResponse("success", "Product with features created successfully", {
        id: newProduct.productId,
        uuid: newProduct.uuid,
        productName: product.name,
      })
    );
  }),

  /**
   * ✅ Update Product with Features
   */
  updateProductWithFeatures: asyncHandler(async (req, res) => {
    const { uuid } = req.params;
    const { product = {}, variants = [] } = req.body;
    const { id: userId, storeId } = req.user;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Missing store association"));
    }

    const existingProduct = await productModel.getProductByUUID(uuid);
    if (!existingProduct) {
      return res.status(404).json(formatResponse("error", "Product not found"));
    }

    // ✅ Update product
    await productModel.updateProduct(storeId, uuid, product);

    // ✅ Handle variants update (simplified for this example)
    // In production, you'd want more sophisticated variant management

    res
      .status(200)
      .json(
        formatResponse("success", "Product and features updated successfully")
      );
  }),

  /**
   * ✅ Upload Product Media
   */
  uploadProductMedia: asyncHandler(async (req, res) => {
    const { productId, is_primary = false, type = "image" } = req.body;
    const { id: userId } = req.user;

    // ✅ Process file upload
    const fileData = await processMediaUpload(req);
    const fileUrl = fileData.url;

    // ✅ Validate product
    const product = await productModel.getProductById(productId);
    if (!product) {
      return res.status(404).json(formatResponse("error", "Product not found"));
    }

    // ✅ Create media record
    const mediaData = {
      product_id: productId,
      url: fileUrl,
      type,
      is_primary: is_primary === "true",
    };

    const media = await mediaModel.createMedia(mediaData);

    // ✅ Log history
    await historyModel.logHistory({
      product_id: productId,
      action: "media_added",
      changed_by: userId,
      changes: mediaData,
    });

    res.status(200).json(
      formatResponse("success", "Media uploaded and saved", {
        ...fileData,
        type,
        is_primary: mediaData.is_primary,
        mediaId: media.id,
      })
    );
  }),
};

module.exports = productController;
