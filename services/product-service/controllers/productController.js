const productModel = require("../models/productModel");
const variantModel = require("../models/variantModel");
const attributeModel = require("../models/attributeModel");
const mediaModel = require("../models/mediaModel");
const reviewModel = require("../models/reviewModel");
const historyModel = require("../models/historyModel");
const esClient = require("../utils/esClient");

const productController = {
  // ✅ Create Product (Full)
  createProduct: async (req, res) => {
    try {
        const { product, variants, attributes, media } = req.body;
        const userId = req.user.id;
        const storeId = req.user.store_id; // Fetch store ID from auth token

        if (!storeId) {
            return res.status(403).json({ status: "error", message: "Store not associated with user" });
        }

        // Attach store ID to product
        product.store_id = storeId;

        // Create product in DB
        const newProduct = await productModel.createProduct(product);
        const productId = newProduct.productId;

        // Create Variants
        if (variants && variants.length > 0) {
            for (const variant of variants) {
                variant.product_id = productId;
                await variantModel.createVariant(variant);
            }
        }

        // Create Attributes
        if (attributes && attributes.length > 0) {
            for (const attribute of attributes) {
                attribute.product_id = productId;
                await attributeModel.createAttribute(attribute);
            }
        }

        // Create Media
        if (media && media.length > 0) {
            for (const mediaItem of media) {
                mediaItem.product_id = productId;
                await mediaModel.createMedia(mediaItem);
            }
        }

        // Log history
        await historyModel.logHistory({
            product_id: productId,
            action: "created",
            changed_by: userId,
            changes: { product, variants, attributes, media }
        });

        // Index to ElasticSearch
        await esClient.index({
            index: "products",
            id: productId.toString(),
            body: {
                name: product.name,
                description: product.description,
                price: variants && variants.length ? variants[0].price : 0,
                status: product.status,
                rating: 0 // default rating, update with reviews if available
            }
        });

        res.status(201).json({ status: "success", message: "Product created", data: { productId } });
    } catch (error) {
        console.error("❌ Create Product Error:", error);
        res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
},


  // ✅ Get Product by ID (Full Details)
  getProductById: async (req, res) => {
    try {
      const id = req.params.id;

      const product = await productModel.getProductById(id);
      if (!product) return res.status(404).json({ status: "error", message: "Product not found" });

      const variants = await variantModel.getVariantsByProductId(id);
      const attributes = await attributeModel.getAttributesByProductId(id);
      const media = await mediaModel.getMediaByProductId(id);
      const reviews = await reviewModel.getReviewsByProductId(id, "approved");

      res.status(200).json({
        status: "success",
        data: { product, variants, attributes, media, reviews }
      });
    } catch (error) {
      console.error("❌ Get Product Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Update Product
  updateProduct: async (req, res) => {
    try {
      const id = req.params.id;
      const { product, variants, attributes, media } = req.body;
      const userId = req.user.id;

      const oldProduct = await productModel.getProductById(id);
      const oldVariants = await variantModel.getVariantsByProductId(id);
      const oldAttributes = await attributeModel.getAttributesByProductId(id);

      const updated = await productModel.updateProduct(id, product);
      if (!updated) return res.status(404).json({ status: "error", message: "Product not found" });

      // Reset Variants
      await variantModel.deleteAllVariantsByProductId(id);
      if (variants && variants.length > 0) {
        for (const variant of variants) {
          variant.product_id = id;
          await variantModel.createVariant(variant);
        }
      }

      // Reset Attributes
      await attributeModel.deleteAllAttributesByProductId(id);
      if (attributes && attributes.length > 0) {
        for (const attribute of attributes) {
          attribute.product_id = id;
          await attributeModel.createAttribute(attribute);
        }
      }

      // Reset Media
      await mediaModel.deleteAllMediaByProductId(id);
      if (media && media.length > 0) {
        for (const mediaItem of media) {
          mediaItem.product_id = id;
          await mediaModel.createMedia(mediaItem);
        }
      }

      // Log History
      await historyModel.logHistory({
        product_id: id,
        action: "updated",
        changed_by: userId,
        changes: {
          before: { product: oldProduct, variants: oldVariants, attributes: oldAttributes },
          after: { product, variants, attributes }
        }
      });

      // Update ElasticSearch Index
      await esClient.index({
        index: "products",
        id: id.toString(),
        body: {
          name: product.name,
          description: product.description,
          price: variants && variants.length ? variants[0].price : 0,
          status: product.status
        }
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

      // Delete from ElasticSearch
      await esClient.delete({
        index: "products",
        id: id.toString()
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

  // ✅ Search Products (ElasticSearch)
  searchProduct: async (req, res) => {
    try {
      const searchTerm = req.query.q;
      const priceMin = req.query.priceMin || 0;
      const priceMax = req.query.priceMax || 999999;

      const { body } = await esClient.search({
        index: "products",
        query: {
          bool: {
            must: [
              { match: { name: searchTerm } }
            ],
            filter: [
              { range: { price: { gte: priceMin, lte: priceMax } } },
              { term: { status: "published" } }
            ]
          }
        }
      });

      const results = body.hits.hits.map((hit) => hit._source);

      res.status(200).json({ status: "success", data: results });
    } catch (error) {
      console.error("❌ ElasticSearch Search Error:", error);
      res.status(500).json({ status: "error", message: "Search failed" });
    }
  }
};

module.exports = productController;