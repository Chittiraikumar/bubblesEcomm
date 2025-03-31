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

      // Validate Vendor & Category Existence
      const [vendorExists, categoryExists] = await Promise.all([
        vendorModel.getVendorById(vendorId),
        categoryModel.getCategoryById(category_id),
      ]);

      if (!vendorExists) {
        return res
          .status(404)
          .json(
            formatResponse(
              "error",
              "Vendor does not exist. Please provide a valid vendor."
            )
          );
      }

      if (!categoryExists) {
        return res
          .status(400)
          .json(
            formatResponse(
              "error",
              "Category does not exist. Please provide a valid category."
            )
          );
      }

      product.store_id = storeId;
      product.vendor_id = vendorId;

      const newProduct = await productModel.createProduct(storeId, product);
      const productId = newProduct.productId;

      await Promise.all([
        ...variants.map((variant) => {
          variant.product_id = productId;
          return variantModel.createVariant(variant);
        }),
        ...attributes.map((attribute) => {
          attribute.product_id = productId;
          return attributeModel.createAttribute(attribute);
        }),
        ...media.map((mediaItem) => {
          mediaItem.product_id = productId;
          return mediaModel.createMedia(mediaItem);
        }),
      ]);

      await historyModel.logHistory({
        product_id: productId,
        action: "created",
        changed_by: userId,
        changes: { product, variants, attributes, media },
      });

      res.status(201).json(
        formatResponse("success", "Product created successfully", {
          productId,
        })
      );
    } catch (error) {
      if (error.code) {
        return res.status(500).json(errorHandler(error));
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
      // ✅ Ensure `uuid` is correctly extracted from params
      const { uuid } = req.params;
      if (!uuid) {
        return res
          .status(400)
          .json({ status: "error", message: "Product UUID is required" });
      }

      // ✅ Ensure `req.body` contains valid product data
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

      // ✅ Only update changed fields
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

      if (!oldProduct || !oldProduct.id) {
        console.error("❌ Error: oldProduct.id is missing!");
        return;
      } else {
        console.log("✅ oldProduct ID:", oldProduct.id);
      }

      // ✅ Update Variants without full deletion
      for (const variant of variants) {
        if (variant.sku) {
          const existingVariant = await variantModel.getVariantBySKU(
            oldProduct.id,
            variant.sku
          );
          if (existingVariant) {
            console.log(`🛠 Updating variant SKU: ${variant.sku}`);
            await variantModel.updateVariant(existingVariant.id, {
              price: variant.price ?? existingVariant.price,
              stock: variant.stock ?? existingVariant.stock,
            });
          } else {
            console.log(`➕ Adding new variant SKU: ${variant.sku}`);
            await variantModel.createVariant({
              ...variant,
              product_id: oldProduct.id,
            });
          }
        }
      }

      // ✅ Update Attributes
      for (const attr of attributes) {
        if (attr.name) {
          const existingAttr = await attributeModel.getAttributeByName(
            oldProduct.id,
            attr.name
          );
          if (existingAttr) {
            console.log(`🛠 Updating attribute: ${attr.name}`);
            await attributeModel.updateAttribute(existingAttr.id, {
              value: attr.value,
            });
          } else {
            console.log(`➕ Adding new attribute: ${attr.name}`);
            await attributeModel.createAttribute({
              ...attr,
              product_id: oldProduct.id,
            });
          }
        }
      }

      // ✅ Update Media
      for (const mediaItem of media) {
        if (mediaItem.url) {
          const existingMedia = await mediaModel.getMediaByURL(
            oldProduct.id,
            mediaItem.url
          );
          if (!existingMedia) {
            console.log(`➕ Adding new media: ${mediaItem.url}`);
            await mediaModel.createMedia({
              ...mediaItem,
              product_id: oldProduct.id,
            });
          }
        }
      }

      // ✅ Log Changes only if updates were made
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
      const {
        store_id: storeId,
        search,
        category_id,
        status,
        priceMin,
        priceMax,
        page = 1,
        limit = 10,
      } = req.query;
      const result = await productModel.getProducts({
        storeId,
        search,
        categoryId: category_id,
        status,
        priceMin,
        priceMax,
        page,
        limit,
      });
      res.status(200).json({
        status: "success",
        data: result.products,
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  },
};

module.exports = productController;
