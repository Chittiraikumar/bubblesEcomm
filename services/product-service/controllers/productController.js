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
const { errorHandler } = require("../../../shared/middlewares/errorHandler");
const { v4: uuidv4 } = require("uuid");
const pool = require("../database/db-config");
const normalize = (val) => (val || "").toString().trim().toLowerCase();
const path = require("path");
const fs = require("fs");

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

  // ✅ Create Product with Features
  createProductWithFeatures: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const { product, variants = [] } = req.body;
      const { id: userId, storeId, vendorId: userVendorId } = req.user;
      const vendorId = userVendorId || product.vendor_id;

      if (!storeId || !vendorId) {
        return res
          .status(400)
          .json(
            formatResponse("error", "Missing store or vendor association.")
          );
      }

      const category = await categoryModel.getCategoryById(product.category_id);
      if (!category) {
        return res
          .status(400)
          .json(formatResponse("error", "Invalid category ID"));
      }

      const productUUID = uuidv4();
      const [productResult] = await connection.query(
        `INSERT INTO products (uuid, store_id, vendor_id, category_id, name, slug, description, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          productUUID,
          storeId,
          vendorId,
          product.category_id,
          product.name,
          product.slug,
          product.description || "",
          product.status || "draft",
        ]
      );
      const productId = productResult.insertId;

      const responseVariants = [];
      for (const variant of variants) {
        const existing = await variantModel.getVariantBySKU(
          productId,
          variant.sku
        );
        if (existing) {
          throw new Error(
            `Duplicate SKU "${variant.sku}" found for this product`
          );
        }

        const [variantResult] = await connection.query(
          `INSERT INTO product_variants 
     (product_id, sku, price, weight, status)
     VALUES (?, ?, ?, ?, ?)`,
          [
            productId,
            variant.sku,
            variant.price,
            variant.weight ?? 0,
            variant.status ?? "active",
          ]
        );
        const variantId = variantResult.insertId;

        const variantAttributes = [];
        for (const attr of variant.attributes || []) {
          await connection.query(
            `INSERT INTO product_attributes (variant_id, attribute_name, attribute_value, unit)
             VALUES (?, ?, ?, ?)`,
            [
              variantId,
              attr.attribute_name,
              attr.attribute_value,
              attr.unit || null,
            ]
          );
          variantAttributes.push(attr);
        }

        responseVariants.push({
          sku: variant.sku,
          price: variant.price,
          attributes: variantAttributes,
        });
      }

      await connection.commit();

      return res.status(201).json(
        formatResponse("success", "Product with features created", {
          productName: product.name,
          variants: responseVariants,
        })
      );
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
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
      if (
        product.name &&
        normalize(product.name) !== normalize(oldProduct.name)
      )
        updateFields.name = product.name;
      if (
        product.description &&
        normalize(product.description) !== normalize(oldProduct.description)
      )
        updateFields.description = product.description;
      if (
        product.status &&
        normalize(product.status) !== normalize(oldProduct.status)
      )
        updateFields.status = product.status;

      if (Object.keys(updateFields).length > 0) {
        await productModel.updateProduct(storeId, uuid, updateFields);
      }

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
          after: updateFields,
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
      const variants = await variantModel.getVariantsByProductId(productId);

      await Promise.all([
        variantModel.deleteAllVariantsByProductId(productId),
        attributeModel.softDeleteAllAttributesByVariantIds(
          variants.map((v) => v.id)
        ),
        mediaModel.softDeleteMedia(productId),
        productModel.deleteProduct(productId),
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

  // ✅ Upload image and associate it with a product

  uploadProductMedia: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const { productId, is_primary = false, type = "image" } = req.body;
      const { id: userId } = req.user;

      // ✅ Upload file and get URL
      let fileData;
      try {
        fileData = await processMediaUpload(req);
      } catch (err) {
        return res
          .status(400)
          .json(formatResponse("error", err.message || "Upload failed"));
      }

      const fileUrl = fileData.url;

      // ✅ Validate product
      const product = await productModel.getProductById(productId);
      if (!product) {
        return res
          .status(404)
          .json(formatResponse("error", "Product not found"));
      }

      // ✅ Insert media
      const mediaData = {
        product_id: productId,
        url: fileUrl,
        type,
        is_primary: is_primary === "true",
      };

      const media = await mediaModel.createMedia(mediaData, connection);

      await historyModel.logHistory(
        {
          product_id: productId,
          action: "media_added",
          changed_by: userId,
          changes: mediaData,
        },
        connection
      );

      await connection.commit();

      return res.status(200).json(
        formatResponse("success", "Media uploaded and saved", {
          ...fileData,
          type,
          is_primary: mediaData.is_primary,
          mediaId: media.id,
        })
      );
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  },
};

module.exports = productController;
