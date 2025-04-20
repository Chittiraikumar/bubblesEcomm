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

  // ✅ Update Product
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

      // 🔁 Variants and Attributes
      for (const variant of variants) {
        let variantId;
        const existingVariant = await variantModel.getVariantBySKU(
          oldProduct.id,
          variant.sku
        );

        if (existingVariant) {
          await variantModel.updateVariant(existingVariant.id, variant);
          variantId = existingVariant.id;
        } else {
          const newVariant = await variantModel.createVariant({
            ...variant,
            product_id: oldProduct.id,
          });
          variantId = newVariant.variantId;
        }

        // 🔁 Attributes for this variant
        if (variant.attributes) {
          for (const attr of variant.attributes) {
            const existingAttr =
              await attributeModel.getAttributeByVariantIdAndName(
                variantId,
                attr.attribute_name
              );

            if (existingAttr) {
              await attributeModel.updateAttribute(existingAttr.id, attr);
            } else {
              await attributeModel.createAttribute({
                ...attr,
                variant_id: variantId,
              });
            }
          }
        }
      }

      // 🔁 Media Handling
      const existingMediaList = await mediaModel.getAllMediaURLsByProductId(
        oldProduct.id
      );
      const existingURLs = existingMediaList.map((m) => m.url);
      const newURLs = media.map((m) => m.url);

      for (const existing of existingMediaList) {
        if (!newURLs.includes(existing.url)) {
          await mediaModel.softDeleteMedia(existing.id);
        }
      }

      for (const m of media) {
        if (!m.url) continue;
        const existing = await mediaModel.getMediaByURL(oldProduct.id, m.url);

        if (existing) {
          if (existing.status === "deleted") {
            await mediaModel.updateMedia(existing.id, {
              ...m,
              status: "active",
            });
          } else {
            await mediaModel.updateMedia(existing.id, m);
          }
        } else {
          await mediaModel.createMedia({ ...m, product_id: oldProduct.id });
        }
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
      const { id } = req.params;
      const { id: userId } = req.user;

      const product = await productModel.getProductById(id);
      if (!product)
        return res
          .status(404)
          .json(formatResponse("error", "Product not found"));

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
