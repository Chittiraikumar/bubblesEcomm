// ✅ productController.js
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
const { errorHandler } = require("../../../shared/middlewares/errorHandler");

const productController = {
  // ✅ Create Product
  createProduct: async (req, res, next) => {
    try {
      const { product, variants = [], attributes = [], media = [] } = req.body;
      const { id: userId, storeId, vendorId: userVendorId } = req.user;
      const vendorId = userVendorId || product.vendor_id;
      const { category_id } = product;

      if (!storeId) {
        return res
          .status(403)
          .json(formatResponse("error", "Store not associated with user"));
      }

      if (!vendorId) {
        return res
          .status(403)
          .json(formatResponse("error", "Vendor not associated with product"));
      }

      // Validate Vendor & Category
      const [vendorExists, categoryExists] = await Promise.all([
        vendorModel.getVendorById(vendorId),
        categoryModel.getCategoryById(category_id),
      ]);

      if (!vendorExists) {
        return res
          .status(404)
          .json(formatResponse("error", "Vendor does not exist."));
      }

      if (!categoryExists) {
        return res
          .status(400)
          .json(formatResponse("error", "Category does not exist."));
      }

      // Add store/vendor IDs
      product.store_id = storeId;
      product.vendor_id = vendorId;

      // 👇 Send everything to the model
      const newProduct = await productModel.createProduct({
        productData: product,
        variants,
        attributes,
        media,
        createdBy: userId,
      });

      res.status(201).json(
        formatResponse("success", "Product created successfully", {
          productId: newProduct.productId,
          productUuid: newProduct.uuid,
        })
      );
    } catch (error) {
      if (error.code) {
        return res.status(500).json(error);
      }
      next(error);
    }
  },

  // ✅ Get Product by UUID
  getProductByUUID: async (req, res, next) => {
    try {
      const { uuid } = req.params;
      const product = await productModel.getProductByUUID(uuid);
      if (!product)
        return res
          .status(404)
          .json(formatResponse("error", "Product not found"));

      const variants = await variantModel.getVariantsByProductId(product.id);
      const variantsWithAttributes = await Promise.all(
        variants.map(async (variant) => {
          const attributes = await attributeModel.getAttributesByVariantId(
            variant.id
          );
          return { ...variant, attributes };
        })
      );

      const [media, reviews] = await Promise.all([
        mediaModel.getMediaByProductId(product.id),
        reviewModel.getReviewsByProductId(product.id, "approved"),
      ]);

      res.status(200).json(
        formatResponse("success", "Product fetched successfully", {
          product: {
            ...product,
            variants: variantsWithAttributes,
            media,
            reviews,
          },
        })
      );
    } catch (error) {
      next(error);
    }
  },

  // ✅ Update Product (Only name, description, status)
  updateProduct: async (req, res, next) => {
    try {
      const { uuid } = req.params;
      const { product = {}, variants = [], media = [] } = req.body;
      const { id: userId, storeId } = req.user;

      const oldProduct = await productModel.getProductByUUID(uuid);
      if (!oldProduct) {
        return res
          .status(404)
          .json(formatResponse("error", "Product not found"));
      }

      const updateFields = {};
      if (product.name && product.name !== oldProduct.name)
        updateFields.name = product.name;
      if (product.description && product.description !== oldProduct.description)
        updateFields.description = product.description;
      if (product.status && product.status !== oldProduct.status)
        updateFields.status = product.status;

      if (Object.keys(updateFields).length > 0) {
        await productModel.updateProduct(storeId, uuid, updateFields);
      } else {
        console.log("✅ No product fields to update.");
      }

      await historyModel.logHistory({
        product_id: oldProduct.id,
        action: "updated",
        changed_by: userId,
        changes: {
          before: oldProduct,
          after: { ...oldProduct, ...updateFields },
        },
      });

      res
        .status(200)
        .json(formatResponse("success", "Product updated successfully"));
    } catch (error) {
      next(error);
    }
  },

  // ✅ Delete Product
  deleteProduct: async (req, res, next) => {
    try {
      const { uuid } = req.params;
      const { id: userId } = req.user;

      const product = await productModel.getProductByUUID(uuid);
      if (!product || !product.id)
        return res
          .status(404)
          .json(formatResponse("error", "Product not found"));

      const productId = product.id;
      console.log("Product ID:", productId); // Debugging line
      const variants = await variantModel.getVariantsByProductId(productId);
      console.log(
        "Deleted attributes for variants:",
        variants.map((v) => v.id)
      );
      await Promise.all([
        variantModel.deleteAllVariantsByProductId(productId),
        attributeModel.softDeleteAllAttributesByVariantIds(
          variants.map((v) => v.id)
          // Debugging line
        ),
        mediaModel.softDeleteMedia(productId),
        productModel.deleteProduct(productId), // ⬅️ now soft delete
      ]);

      await historyModel.logHistory({
        product_id: productId,
        action: "deleted",
        changed_by: userId,
        changes: { deleted: product },
      });

      res
        .status(200)
        .json(formatResponse("success", "Product deleted successfully"));
    } catch (error) {
      next(error);
    }
  },

  // ✅ Get All Products
  getAllProducts: async (req, res) => {
    try {
      const { role, storeId } = req.user;
      if (!storeId)
        return res
          .status(400)
          .json(formatResponse("error", "Store ID missing in token"));

      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const offset = (page - 1) * limit;
      const filters = { name: req.query.name || null };

      const { products, totalItems } = await productModel.getAllProducts(
        storeId,
        role,
        filters,
        limit,
        offset
      );

      return res.status(200).json(
        formatResponse("success", "Products fetched successfully", {
          products,
          pagination: {
            totalItems,
            totalPages: Math.ceil(totalItems / limit),
            currentPage: page,
            pageSize: limit,
          },
        })
      );
    } catch (error) {
      res.status(500).json(formatResponse("error", "Failed to fetch products"));
    }
  },
};

module.exports = productController;
