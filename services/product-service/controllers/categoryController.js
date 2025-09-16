const fs = require("fs");
const path = require("path");
const categoryModel = require("../models/categoryModel");
const mediaModel = require("../models/mediaModel");
const { processMediaUpload } = require("./mediaController");
const { jsonToCSV, parseCSV } = require("../utils/fileUtils");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

// Optional: Redis client for caching (uncomment when needed)
// const redisClient = require("../utils/cache");

const categoryController = {
  /**
   * ✅ Create Category
   * POST /api/categories
   */
  createCategory: async (req, res) => {
    try {
      const data = req.body;
      if (req.file) {
        data.image = req.file.filename;
      }
      const { storeId } = req.user;
      // Validation
      if (!data.name || !data.name.trim()) {
        return res
          .status(400)
          .json(formatResponse("error", "Category name is required"));
      }

      if (!data.slug || !data.slug.trim()) {
        return res
          .status(400)
          .json(formatResponse("error", "Category slug is required"));
      }

      // Additional validation
      const validationErrors = {};

      if (data.name && data.name.length > 255) {
        validationErrors.name =
          "Category name must be less than 255 characters";
      }

      if (data.slug && !/^[a-z0-9-]+$/.test(data.slug)) {
        validationErrors.slug =
          "Slug can only contain lowercase letters, numbers, and hyphens";
      }

      if (Object.keys(validationErrors).length > 0) {
        return res
          .status(400)
          .json(
            formatResponse("error", "Validation failed", null, validationErrors)
          );
      }

      console.log("🔍 Creating category for store:", storeId);
      console.log("📝 Category data:", data);

      const category = await categoryModel.createCategory(data, storeId);

      // Invalidate cache if using Redis
      // await redisClient.del(`category_tree_store_${storeId}`);

      res
        .status(201)
        .json(
          formatResponse("success", "Category created successfully", category)
        );
    } catch (error) {
      console.error("❌ Create Category Error:", error);

      // Handle specific database errors
      if (error.code === "ER_DUP_ENTRY") {
        return res
          .status(409)
          .json(
            formatResponse("error", "Category with this slug already exists")
          );
      }

      res.status(500).json(
        formatResponse("error", "Failed to create category", null, {
          details: error.message,
        })
      );
    }
  },

  /**
   * ✅ Get All Categories (with search, filter, pagination)
   * GET /api/categories
   */
  getAllCategories: async (req, res) => {
    try {
      const storeId = req.user?.storeId;

      if (!storeId) {
        return res
          .status(400)
          .json(formatResponse("error", "Store ID is missing in the token"));
      }

      const { search, status, parent_id, page = 1, limit = 10 } = req.query;

      // Validate pagination parameters
      const pageNum = Math.max(1, parseInt(page) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 10)); // Max 100 per page

      console.log("🔍 Fetching categories for store:", storeId);
      console.log("📊 Query params:", {
        search,
        status,
        parent_id,
        page: pageNum,
        limit: limitNum,
      });

      const result = await categoryModel.getCategories({
        storeId,
        search,
        status,
        parent_id,
        page: page,
        limit: limit,
      });

      res.status(200).json(
        formatResponse(
          "success",
          "Categories fetched successfully",
          result.categories,
          {
            pagination: result.pagination,
          }
        )
      );
    } catch (error) {
      console.error("❌ Get Categories Error:", error);
      res.status(500).json(
        formatResponse("error", "Failed to fetch categories", null, {
          details: error.message,
        })
      );
    }
  },

  /**
   * ✅ Get Category by ID
   * GET /api/categories/:id
   */
  getCategoryById: async (req, res) => {
    try {
      const { id } = req.params;
      const { storeId } = req.user;

      // Validate ID
      if (!id || isNaN(parseInt(id))) {
        return res
          .status(400)
          .json(formatResponse("error", "Invalid category ID"));
      }

      console.log("🔍 Fetching category ID:", id, "for store:", storeId);

      const category = await categoryModel.getCategoryById(parseInt(id));

      if (!category) {
        return res
          .status(404)
          .json(formatResponse("error", "Category not found"));
      }

      // Check store ownership
      if (category.store_id !== storeId) {
        return res
          .status(403)
          .json(
            formatResponse("error", "Unauthorized access to this category")
          );
      }

      res
        .status(200)
        .json(
          formatResponse("success", "Category fetched successfully", category)
        );
    } catch (error) {
      console.error("❌ Get Category By ID Error:", error);
      res.status(500).json(
        formatResponse("error", "Failed to fetch category", null, {
          details: error.message,
        })
      );
    }
  },

  /**
   * ✅ Update Category
   * PUT /api/categories/:id
   */
  updateCategory: async (req, res) => {
    try {
      const { id } = req.params;
      const data = req.body;
      if (req.file) {
        data.image = req.file.filename;
      }
      const { storeId } = req.user;

      // Validate ID
      if (!id || isNaN(parseInt(id))) {
        return res
          .status(400)
          .json(formatResponse("error", "Invalid category ID"));
      }

      // Check if category exists and belongs to store
      const existingCategory = await categoryModel.getCategoryById(
        parseInt(id)
      );
      if (!existingCategory) {
        return res
          .status(404)
          .json(formatResponse("error", "Category not found"));
      }

      if (existingCategory.store_id !== storeId) {
        return res
          .status(403)
          .json(
            formatResponse("error", "Unauthorized access to this category")
          );
      }

      // Validation for updates
      const validationErrors = {};

      if (
        data.name &&
        (typeof data.name !== "string" || data.name.length > 255)
      ) {
        validationErrors.name =
          "Category name must be a string with less than 255 characters";
      }

      if (data.slug && !/^[a-z0-9-]+$/.test(data.slug)) {
        validationErrors.slug =
          "Slug can only contain lowercase letters, numbers, and hyphens";
      }

      if (Object.keys(validationErrors).length > 0) {
        return res
          .status(400)
          .json(
            formatResponse("error", "Validation failed", null, validationErrors)
          );
      }

      console.log("🔄 Updating category ID:", id, "with data:", data);

      const updated = await categoryModel.updateCategory(parseInt(id), data);

      if (!updated) {
        return res
          .status(500)
          .json(formatResponse("error", "Failed to update category"));
      }

      // Invalidate cache
      // await redisClient.del(`category_tree_store_${storeId}`);

      res
        .status(200)
        .json(formatResponse("success", "Category updated successfully"));
    } catch (error) {
      console.error("❌ Update Category Error:", error);

      if (error.code === "ER_DUP_ENTRY") {
        return res
          .status(409)
          .json(
            formatResponse("error", "Category with this slug already exists")
          );
      }

      res.status(500).json(
        formatResponse("error", "Failed to update category", null, {
          details: error.message,
        })
      );
    }
  },

  /**
   * ✅ Delete Category (Soft Delete)
   * DELETE /api/categories/:id
   */
  deleteCategory: async (req, res) => {
    try {
      const { id } = req.params;
      const { storeId } = req.user;

      // Validate ID
      if (!id || isNaN(parseInt(id))) {
        return res
          .status(400)
          .json(formatResponse("error", "Invalid category ID"));
      }

      console.log("🗑️ Deleting category ID:", id, "for store:", storeId);

      // Check if category exists
      const category = await categoryModel.getCategoryById(parseInt(id));
      if (!category) {
        return res
          .status(404)
          .json(formatResponse("error", "Category not found"));
      }

      // Check store ownership
      if (category.store_id !== storeId) {
        return res
          .status(403)
          .json(
            formatResponse("error", "Unauthorized access to this category")
          );
      }

      const deleted = await categoryModel.deleteCategory(parseInt(id), storeId);

      if (!deleted) {
        return res
          .status(500)
          .json(formatResponse("error", "Failed to delete category"));
      }

      // Invalidate cache
      // await redisClient.del(`category_tree_store_${storeId}`);

      res
        .status(200)
        .json(formatResponse("success", "Category deleted successfully"));
    } catch (error) {
      console.error("❌ Delete Category Error:", error);
      res.status(500).json(
        formatResponse("error", "Failed to delete category", null, {
          details: error.message,
        })
      );
    }
  },

  /**
   * ✅ Get Category Tree
   * GET /api/categories/tree
   */
  getCategoryTree: async (req, res) => {
    try {
      const { storeId } = req.user;

      if (!storeId) {
        return res
          .status(400)
          .json(formatResponse("error", "Store ID is missing in the token"));
      }

      console.log("🌳 Fetching category tree for store:", storeId);

      // Check cache first
      // const cacheKey = `category_tree_store_${storeId}`;
      // const cachedData = await redisClient.get(cacheKey);
      // if (cachedData) {
      //   return res.status(200).json(
      //     formatResponse("success", "Category tree fetched from cache", JSON.parse(cachedData))
      //   );
      // }

      const tree = await categoryModel.getCategoryTree(storeId);

      // Cache the result
      // await redisClient.setEx(cacheKey, 300, JSON.stringify(tree)); // Cache for 5 minutes

      res
        .status(200)
        .json(
          formatResponse("success", "Category tree fetched successfully", tree)
        );
    } catch (error) {
      console.error("❌ Get Category Tree Error:", error);
      res.status(500).json(
        formatResponse("error", "Failed to fetch category tree", null, {
          details: error.message,
        })
      );
    }
  },

  /**
   * ✅ Export Categories (CSV or JSON)
   * GET /api/categories/export?format=csv|json
   */
  exportCategories: async (req, res) => {
    try {
      const { storeId } = req.user;
      const format = req.query.format || "json";

      if (!storeId) {
        return res
          .status(400)
          .json(formatResponse("error", "Store ID is missing in the token"));
      }

      console.log(
        "📤 Exporting categories for store:",
        storeId,
        "format:",
        format
      );

      const categories = await categoryModel.getAllCategoriesForStore(storeId);

      if (categories.length === 0) {
        return res
          .status(404)
          .json(formatResponse("error", "No categories found to export"));
      }

      if (format.toLowerCase() === "csv") {
        // Ensure tmp directory exists
        const tmpDir = path.join(__dirname, "../../tmp");
        if (!fs.existsSync(tmpDir)) {
          fs.mkdirSync(tmpDir, { recursive: true });
        }

        const filePath = path.join(tmpDir, `categories_${Date.now()}.csv`);

        await jsonToCSV(categories, filePath);

        return res.download(filePath, `categories_${storeId}.csv`, (err) => {
          if (err) {
            console.error("❌ Error sending CSV:", err);
            return res
              .status(500)
              .json(formatResponse("error", "Failed to download CSV file"));
          }

          // Clean up file after sending
          try {
            fs.unlinkSync(filePath);
          } catch (cleanupError) {
            console.warn(
              "⚠️ Failed to cleanup CSV file:",
              cleanupError.message
            );
          }
        });
      } else {
        // JSON export
        res.setHeader(
          "Content-Disposition",
          `attachment; filename=categories_${storeId}.json`
        );
        res.setHeader("Content-Type", "application/json");
        res.json({
          status: "success",
          message: "Categories exported successfully",
          data: categories,
          exportedAt: new Date().toISOString(),
          storeId,
        });
      }
    } catch (error) {
      console.error("❌ Export Categories Error:", error);
      res.status(500).json(
        formatResponse("error", "Failed to export categories", null, {
          details: error.message,
        })
      );
    }
  },

  /**
   * ✅ Import Categories from CSV
   * POST /api/categories/import
   */
  importCategories: async (req, res) => {
    try {
      const { storeId } = req.user;

      if (!storeId) {
        return res
          .status(400)
          .json(formatResponse("error", "Store ID is missing in the token"));
      }

      if (!req.file) {
        return res
          .status(400)
          .json(formatResponse("error", "CSV file is required"));
      }

      console.log("📥 Importing categories for store:", storeId);
      console.log("📁 File info:", {
        originalName: req.file.originalname,
        size: req.file.size,
        path: req.file.path,
      });

      const filePath = req.file.path;
      const csvData = await parseCSV(filePath);

      if (!csvData || csvData.length === 0) {
        // Clean up uploaded file
        try {
          fs.unlinkSync(filePath);
        } catch (cleanupError) {
          console.warn(
            "⚠️ Failed to cleanup uploaded file:",
            cleanupError.message
          );
        }

        return res
          .status(400)
          .json(formatResponse("error", "CSV file is empty or invalid"));
      }

      let inserted = 0;
      let errors = [];

      for (let i = 0; i < csvData.length; i++) {
        const row = csvData[i];

        try {
          // Validate required fields
          if (!row.name || !row.name.trim()) {
            errors.push(`Row ${i + 1}: Category name is required`);
            continue;
          }

          const newCategory = {
            name: row.name.trim(),
            parent_id: row.parent_id ? parseInt(row.parent_id) : null,
            slug: row.slug
              ? row.slug.trim().toLowerCase()
              : row.name
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, ""),
            description: row.description ? row.description.trim() : "",
            image: row.image ? row.image.trim() : "",
            status:
              row.status &&
              ["active", "inactive"].includes(row.status.toLowerCase())
                ? row.status.toLowerCase()
                : "active",
          };

          const category = await categoryModel.createCategory(
            newCategory,
            storeId
          );

          if (category.categoryId) {
            inserted++;
          }
        } catch (error) {
          console.error(`❌ Error importing row ${i + 1}:`, error.message);
          errors.push(`Row ${i + 1}: ${error.message}`);
        }
      }

      // Clean up uploaded file
      try {
        fs.unlinkSync(filePath);
      } catch (cleanupError) {
        console.warn(
          "⚠️ Failed to cleanup uploaded file:",
          cleanupError.message
        );
      }

      // Invalidate cache
      // await redisClient.del(`category_tree_store_${storeId}`);

      const responseData = {
        imported: inserted,
        total: csvData.length,
        errors: errors.length > 0 ? errors : undefined,
      };

      if (inserted === 0 && errors.length > 0) {
        return res
          .status(400)
          .json(
            formatResponse("error", "No categories were imported", responseData)
          );
      }

      res
        .status(201)
        .json(
          formatResponse(
            "success",
            `Successfully imported ${inserted} of ${csvData.length} categories`,
            responseData
          )
        );
    } catch (error) {
      console.error("❌ Import Categories Error:", error);

      // Clean up uploaded file if it exists
      if (req.file && req.file.path) {
        try {
          fs.unlinkSync(req.file.path);
        } catch (cleanupError) {
          console.warn(
            "⚠️ Failed to cleanup uploaded file:",
            cleanupError.message
          );
        }
      }

      res.status(500).json(
        formatResponse("error", "Failed to import categories", null, {
          details: error.message,
        })
      );
    }
  },

  /**
   * ✅ Get Categories Statistics
   * GET /api/categories/stats
   */
  getStats: async (req, res) => {
    try {
      const { storeId } = req.user;

      if (!storeId) {
        return res
          .status(400)
          .json(formatResponse("error", "Store ID is missing in the token"));
      }

      console.log("📊 Fetching category statistics for store:", storeId);

      // Get all categories to calculate stats
      const allCategories = await categoryModel.getAllCategoriesForStore(
        storeId
      );

      const stats = {
        total: allCategories.length,
        active: allCategories.filter((cat) => cat.status === "active").length,
        inactive: allCategories.filter((cat) => cat.status === "inactive")
          .length,
        parentCategories: allCategories.filter((cat) => !cat.parent_id).length,
        childCategories: allCategories.filter((cat) => cat.parent_id).length,
        lastUpdated:
          allCategories.length > 0
            ? allCategories.reduce(
                (latest, cat) =>
                  new Date(cat.updated_at) > new Date(latest)
                    ? cat.updated_at
                    : latest,
                allCategories[0].updated_at
              )
            : null,
      };

      res
        .status(200)
        .json(
          formatResponse(
            "success",
            "Category statistics fetched successfully",
            stats
          )
        );
    } catch (error) {
      console.error("❌ Get Category Stats Error:", error);
      res.status(500).json(
        formatResponse("error", "Failed to fetch category statistics", null, {
          details: error.message,
        })
      );
    }
  },
  /**
   * ✅ Upload Category Media (similar to product)
   */
  uploadCategoryMedia: async (req, res) => {
    try {
      const { categoryId, is_primary = false, type = "image" } = req.body;
      const { id: userId } = req.user;

      // ✅ Process file upload with verification
      const fileData = await processMediaUpload(req);
      const fileUrl = fileData.url;

      // ✅ Validate category
      const category = await categoryModel.getCategoryById(categoryId);
      if (!category) {
        return res
          .status(404)
          .json(formatResponse("error", "Category not found"));
      }

      // ✅ Create media record (use category_id; assume mediaModel supports it)
      const mediaData = {
        category_id: categoryId,
        url: fileUrl,
        type,
        is_primary: is_primary === "true",
      };

      const media = await mediaModel.createMedia(mediaData);

      res.status(200).json(
        formatResponse("success", "Media uploaded and saved for category", {
          ...fileData,
          type,
          is_primary: mediaData.is_primary,
          mediaId: media.id,
        })
      );
    } catch (error) {
      console.error("❌ Upload Category Media Error:", error);
      res.status(500).json(
        formatResponse("error", "Failed to upload category media", null, {
          details: error.message,
        })
      );
    }
  },
};

module.exports = categoryController;
