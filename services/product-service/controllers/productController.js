const productModel = require("../models/productModel");
const variantModel = require("../models/variantModel");
const attributeModel = require("../models/attributeModel");
const mediaModel = require("../models/mediaModel");
const reviewModel = require("../models/reviewModel");
const historyModel = require("../models/historyModel");

const productController = {
  // ✅ Create Product
  createProduct: async (req, res, next) => {
    try {
      const { product, variants, attributes, media } = req.body;
      const userId = req.user.id;
      const storeId = req.user.storeId;
      const vendorId = req.user.vendorId || product.vendor_id;

      if (!storeId) {
        const error = new Error("Store not associated with user");
        error.statusCode = 403;
        throw error;
      }

      if (!vendorId) {
        const error = new Error("Vendor not associated with product");
        error.statusCode = 403;
        throw error;
      }

      product.store_id = storeId;
      product.vendor_id = vendorId;

      const newProduct = await productModel.createProduct(storeId, product);
      const productId = newProduct.productId;

      if (variants && variants.length > 0) {
        for (const variant of variants) {
          variant.product_id = productId;
          await variantModel.createVariant(variant);
        }
      }

      if (attributes && attributes.length > 0) {
        for (const attribute of attributes) {
          attribute.product_id = productId;
          await attributeModel.createAttribute(attribute);
        }
      }

      if (media && media.length > 0) {
        for (const mediaItem of media) {
          mediaItem.product_id = productId;
          await mediaModel.createMedia(mediaItem);
        }
      }

      await historyModel.logHistory({
        product_id: productId,
        action: "created",
        changed_by: userId,
        changes: { product, variants, attributes, media }
      });

      res.status(201).json({ status: "success", message: "Product created", data: { productId } });
    } catch (error) {
      next(error);
    }
  },

  // ✅ Get Product by ID
  getProductById: async (req, res, next) => {
    try {
      const id = req.params.id;
      const product = await productModel.getProductById(id);
      if (!product) {
        const error = new Error("Product not found");
        error.statusCode = 404;
        throw error;
      }

      const variants = await variantModel.getVariantsByProductId(id);
      const attributes = await attributeModel.getAttributesByProductId(id);
      const media = await mediaModel.getMediaByProductId(id);
      const reviews = await reviewModel.getReviewsByProductId(id, "approved");

      res.status(200).json({
        status: "success",
        data: { product, variants, attributes, media, reviews }
      });
    } catch (error) {
      next(error);
    }
  },

  // ✅ Update Product
  updateProduct: async (req, res, next) => {
    try {
      const id = req.params.id;
      const { product, variants, attributes, media } = req.body;
      const userId = req.user.id;

      const oldProduct = await productModel.getProductById(id);
      if (!oldProduct) {
        const error = new Error("Product not found");
        error.statusCode = 404;
        throw error;
      }

      await productModel.updateProduct(id, product);
      await variantModel.deleteAllVariantsByProductId(id);

      if (variants && variants.length > 0) {
        for (const variant of variants) {
          variant.product_id = id;
          await variantModel.createVariant(variant);
        }
      }

      await attributeModel.deleteAllAttributesByProductId(id);
      if (attributes && attributes.length > 0) {
        for (const attribute of attributes) {
          attribute.product_id = id;
          await attributeModel.createAttribute(attribute);
        }
      }

      await mediaModel.deleteAllMediaByProductId(id);
      if (media && media.length > 0) {
        for (const mediaItem of media) {
          mediaItem.product_id = id;
          await mediaModel.createMedia(mediaItem);
        }
      }

      await historyModel.logHistory({
        product_id: id,
        action: "updated",
        changed_by: userId,
        changes: { before: oldProduct, after: product }
      });

      res.status(200).json({ status: "success", message: "Product updated successfully" });
    } catch (error) {
      console.error("❌ Update Product Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Delete Product
  deleteProduct: async (req, res) => {
    try {
      const id = req.params.id;
      const userId = req.user.id;

      const product = await productModel.getProductById(id);
      if (!product) return res.status(404).json({ status: "error", message: "Product not found" });

      await variantModel.deleteAllVariantsByProductId(id);
      await attributeModel.deleteAllAttributesByProductId(id);
      await mediaModel.deleteAllMediaByProductId(id);
      await productModel.deleteProduct(id);

      // Log History
      await historyModel.logHistory({
        product_id: id,
        action: "deleted",
        changed_by: userId,
        changes: { deleted: product }
      });

      res.status(200).json({ status: "success", message: "Product deleted successfully" });
    } catch (error) {
      console.error("❌ Delete Product Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get All Products (Paginated, Filtered)
  getAllProducts: async (req, res) => {
    try {
      const storeId = req.query.store_id;
      const { search, category_id, status, priceMin, priceMax, page, limit } = req.query;

      const result = await productModel.getProducts({
        storeId,
        search,
        categoryId: category_id,
        status,
        priceMin,
        priceMax,
        page: page || 1,
        limit: limit || 10
      });

      res.status(200).json({
        status: "success",
        data: result.products,
        pagination: result.pagination
      });
    } catch (error) {
      console.error("❌ Get Products Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },
};

module.exports = productController;
