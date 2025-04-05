const productModel = require("../models/productModel");
const variantModel = require("../models/variantModel");
const attributeModel = require("../models/attributeModel");
const mediaModel = require("../models/mediaModel");
const reviewModel = require("../models/reviewModel");
const historyModel = require("../models/historyModel");
const vendorModel = require("../models/vendorModel");
const categoryModel = require("../models/categoryModel");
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
        throw Object.assign(new Error("Product not found"), {
          statusCode: 404,
        });

      const [variants, attributes, media, reviews] = await Promise.all([
        variantModel.getVariantsByProductId(product.id),
        attributeModel.getAttributesByProductId(product.id),
        mediaModel.getMediaByProductId(product.id),
        reviewModel.getReviewsByProductId(product.id, "approved"),
      ]);

      res.status(200).json({
        status: "success",
        data: { product, variants, attributes, media, reviews },
      });
    } catch (error) {
      next(error);
    }
  },

  updateProduct: async (req, res, next) => {
    try {
      const { uuid } = req.params;
      if (!uuid) {
        return res
          .status(400)
          .json({ status: "error", message: "Product UUID is required" });
      }

      const {
        product = {},
        variants = [],
        attributes = [],
        media = [],
      } = req.body;
      const { id: userId, storeId } = req.user;

      const oldProduct = await productModel.getProductByUUID(uuid);
      if (!oldProduct) {
        return res
          .status(404)
          .json({ status: "error", message: "Product not found" });
      }

      const updateFields = {};
      if (product.name && product.name !== oldProduct.name)
        updateFields.name = product.name;
      if (product.description && product.description !== oldProduct.description)
        updateFields.description = product.description;
      if (product.price && product.price !== oldProduct.price)
        updateFields.price = product.price;
      if (product.category_id && product.category_id !== oldProduct.category_id)
        updateFields.category_id = product.category_id;
      if (product.slug && product.slug !== oldProduct.slug)
        updateFields.slug = product.slug;

      if (Object.keys(updateFields).length > 0) {
        await productModel.updateProduct(storeId, uuid, updateFields);
      } else {
        console.log("✅ No product fields to update.");
      }

      if (!oldProduct.id) {
        console.error("❌ Error: oldProduct.id is missing!");
        return;
      } else {
        console.log("✅ oldProduct ID:", oldProduct.id);
      }

      // ✅ Update or Create Variants Based on SKU
      for (const variant of variants) {
        if (variant.sku) {
          const existingVariant = await variantModel.getVariantBySKU(
            oldProduct.id,
            variant.sku
          );

          if (existingVariant) {
            await variantModel.updateVariant(existingVariant.id, {
              price: variant.price ?? existingVariant.price,
              online_stock:
                variant.online_stock ?? existingVariant.online_stock,
              offline_stock:
                variant.offline_stock ?? existingVariant.offline_stock ?? 0, // Optional
              weight: variant.weight ?? existingVariant.weight ?? 0, // Optional
              status: variant.status ?? existingVariant.status ?? "active",
            });
          } else {
            await variantModel.createVariant({
              product_id: oldProduct.id,
              sku: variant.sku,
              price: variant.price ?? 0,
              online_stock: variant.online_stock ?? 0,
              offline_stock: variant.offline_stock ?? 0,
              weight: variant.weight ?? 0,
              status: variant.status ?? "active",
            });
          }
        }
      }

      // ✅ Update Attributes
      for (const attr of attributes) {
        if (attr.attribute_name) {
          const existingAttr = await attributeModel.getAttributeByName(
            oldProduct.id,
            attr.attribute_name
          );

          if (existingAttr) {
            await attributeModel.updateAttribute(existingAttr.id, {
              attribute_value: attr.attribute_value,
              unit: attr.unit,
            });
          } else {
            await attributeModel.createAttribute({
              ...attr,
              product_id: oldProduct.id,
            });
          }
        }
      }

      // ✅ Update Media
      // Fetch existing media for the product
      const existingMediaList = await mediaModel.getAllMediaURLsByProductId(
        oldProduct.id
      );
      const existingURLs = existingMediaList.map((m) => m.url);
      const newURLs = media.map((m) => m.url);

      // 🌀 Soft delete removed media
      for (const existing of existingMediaList) {
        if (!newURLs.includes(existing.url)) {
          await mediaModel.softDeleteMedia(existing.id);
        }
      }

      // 🛠 Create or Update Media
      for (const mediaItem of media) {
        if (!mediaItem.url) continue;

        const existingMedia = await mediaModel.getMediaByURL(
          oldProduct.id,
          mediaItem.url
        );

        if (existingMedia) {
          // ✅ Reactivate media if it was previously soft-deleted
          if (existingMedia.status === "deleted") {
            await mediaModel.updateMedia(existingMedia.id, {
              ...mediaItem,
              status: "active",
            });
          } else {
            // ✅ Optionally update type/is_primary
            await mediaModel.updateMedia(existingMedia.id, {
              ...mediaItem,
            });
          }
        } else {
          // ✅ Create new media
          await mediaModel.createMedia({
            ...mediaItem,
            product_id: oldProduct.id,
          });
        }
      }

      // ✅ Log product update history
      if (
        Object.keys(updateFields).length > 0 ||
        variants.length > 0 ||
        attributes.length > 0 ||
        media.length > 0
      ) {
        await historyModel.logHistory({
          product_id: oldProduct.id,
          action: "updated",
          changed_by: userId,
          changes: {
            before: oldProduct,
            after: { ...oldProduct, ...updateFields },
          },
        });
      }

      return res
        .status(200)
        .json({ status: "success", message: "Product updated successfully" });
    } catch (error) {
      console.error("❌ Update Product Error:", error);
      return next(error);
    }
  },

  // ✅ Delete Product
  deleteProduct: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { id: userId } = req.user;

      const product = await productModel.getProductById(id);
      if (!product)
        return res
          .status(404)
          .json({ status: "error", message: "Product not found" });

      await Promise.all([
        variantModel.deleteAllVariantsByProductId(id),
        attributeModel.deleteAllAttributesByProductId(id),
        mediaModel.deleteAllMediaByProductId(id),
        productModel.deleteProduct(id),
      ]);

      await historyModel.logHistory({
        product_id: id,
        action: "deleted",
        changed_by: userId,
        changes: { deleted: product },
      });
      res
        .status(200)
        .json({ status: "success", message: "Product deleted successfully" });
    } catch (error) {
      next(error);
    }
  },

  // ✅ Get All Products (Paginated, Filtered)
  getAllProducts: async (req, res, next) => {
    try {
      const user = req.user;
      if (!user || !user.storeId) {
        return res.status(400).json({
          status: "error",
          message: "Invalid user context. Store ID missing.",
          errors: [],
        });
      }

      const { storeId, role } = user;

      // Pagination & filter parsing
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const offset = (page - 1) * limit;

      const filters = { ...req.query };

      // Clean pagination params from filters
      delete filters.page;
      delete filters.limit;

      // Fetch products and total count
      const result = await productModel.getAllProducts(
        storeId,
        role,
        filters,
        limit,
        offset
      );

      const responsePayload = {
        products: result.products,
        pagination: {
          totalItems: result.totalItems,
          totalPages: Math.ceil(result.totalItems / limit),
          currentPage: page,
          pageSize: limit,
        },
      };

      return res.status(200).json({
        status: "success",
        message: "Products fetched successfully",
        data: responsePayload,
      });
    } catch (error) {
      console.error("❌ Error fetching products:", error.message);
      return res.status(500).json({
        status: "error",
        message: "Internal server error",
        errors: [],
      });
    }
  },
};

module.exports = productController;
