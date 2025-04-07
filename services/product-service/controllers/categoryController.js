const fs = require("fs");
const path = require("path");
const categoryModel = require("../models/categoryModel");
//const redisClient = require("../utils/cache");
const { jsonToCSV, parseCSV } = require("../utils/fileUtils");

const categoryController = {
  // ✅ Create Category (with cache invalidation)
  createCategory: async (req, res) => {
    try {
      const data = req.body;
      const { storeId } = req.user;
      console.log("Store ID fetch:", storeId);
      const category = await categoryModel.createCategory(data, storeId);

      // Invalidate cache
      // await redisClient.del(`category_tree_store_${data.store_id}`);

      res.status(201).json({
        status: "success",
        message: "Category created",
        data: category,
      });
    } catch (error) {
      console.error("❌ Create Category Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Categories list (with search, filter, pagination)
  getAllCategories: async (req, res) => {
    try {
      const storeId = req.query.store_id;
      if (!storeId) {
        return res
          .status(400)
          .json({ status: "error", message: "Store ID is required" });
      }

      const { search, status, parent_id, page, limit } = req.query;

      const result = await categoryModel.getCategories({
        storeId,
        search,
        status,
        parent_id,
        page: page || 1,
        limit: limit || 10,
      });

      res.status(200).json({
        status: "success",
        data: result.categories,
        pagination: result.pagination,
      });
    } catch (error) {
      console.error("❌ Get Categories Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Category by ID
  getCategoryById: async (req, res) => {
    try {
      const id = req.params.id;
      const category = await categoryModel.getCategoryById(id);
      if (!category)
        return res
          .status(404)
          .json({ status: "error", message: "Category not found" });
      res.status(200).json({ status: "success", data: category });
    } catch (error) {
      console.error("❌ Get Category By ID Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Update Category (with cache invalidation)
  updateCategory: async (req, res) => {
    try {
      const id = req.params.id;
      const data = req.body;

      const updated = await categoryModel.updateCategory(id, data);
      if (!updated)
        return res
          .status(404)
          .json({ status: "error", message: "Category not found" });

      // Invalidate cache
      // await redisClient.del(`category_tree_store_${data.store_id}`);

      res.status(200).json({ status: "success", message: "Category updated" });
    } catch (error) {
      console.error("❌ Update Category Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Delete Category (with cache invalidation)
  deleteCategory: async (req, res) => {
    try {
      const id = req.params.id;
      const category = await categoryModel.getCategoryById(id);
      if (!category)
        return res
          .status(404)
          .json({ status: "error", message: "Category not found" });

      const deleted = await categoryModel.deleteCategory(id);
      if (!deleted)
        return res
          .status(500)
          .json({ status: "error", message: "Failed to delete category" });

      // Invalidate cache
      // await redisClient.del(`category_tree_store_${category.store_id}`);

      res.status(200).json({ status: "success", message: "Category deleted" });
    } catch (error) {
      console.error("❌ Delete Category Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Export Categories (CSV or JSON)
  exportCategories: async (req, res) => {
    try {
      const storeId = req.query.store_id;
      const format = req.query.format || "json"; // 'csv' or 'json'

      if (!storeId) {
        return res
          .status(400)
          .json({ status: "error", message: "Store ID is required" });
      }

      const categories = await categoryModel.getAllCategoriesForStore(storeId);

      if (format === "csv") {
        const filePath = path.join(__dirname, "../../tmp/categories.csv");
        await jsonToCSV(categories);

        return res.download("categories.csv", "categories.csv", (err) => {
          if (err) {
            console.error("❌ Error sending CSV:", err);
            res
              .status(500)
              .json({ status: "error", message: "Error sending CSV" });
          } else {
            fs.unlinkSync(filePath); // delete file after download
          }
        });
      } else {
        res.setHeader(
          "Content-Disposition",
          "attachment; filename=categories.json"
        );
        res.json(categories);
      }
    } catch (error) {
      console.error("❌ Export Categories Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  importCategories: async (req, res) => {
    try {
      const storeId = req.body.store_id;

      if (!storeId) {
        return res
          .status(400)
          .json({ status: "error", message: "Store ID is required" });
      }

      if (!req.file) {
        return res
          .status(400)
          .json({ status: "error", message: "CSV file is required" });
      }

      const filePath = req.file.path;

      const csvData = await parseCSV(filePath);

      let inserted = 0;
      for (const row of csvData) {
        const newCategory = {
          store_id: storeId,
          name: row.name,
          parent_id: row.parent_id || null,
          slug: row.slug || row.name.toLowerCase().replace(/ /g, "-"),
          description: row.description || "",
          image: row.image || "",
          status: row.status || "active",
        };

        const category = await categoryModel.createCategory(newCategory);
        if (category.categoryId) inserted++;
      }

      // Invalidate cache after bulk import
      // await redisClient.del(`category_tree_store_${storeId}`);

      res.status(201).json({
        status: "success",
        message: `${inserted} categories imported successfully`,
      });
    } catch (error) {
      console.error("❌ Import Categories Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Category Tree with Redis caching
  getCategoryTree: async (req, res) => {
    try {
      const storeId = req.query.store_id;
      if (!storeId) {
        return res
          .status(400)
          .json({ status: "error", message: "Store ID is required" });
      }

      // const cacheKey = `category_tree_store_${storeId}`;
      // const cachedData = await redisClient.get(cacheKey);

      /* if (cachedData) {
      //  console.log("✅ Serving Category Tree from Redis Cache");
        return res.status(200).json({
          status: "success",
          message: "Category tree fetched from cache",
          data: JSON.parse(cachedData),
        });
      } */

      const tree = await categoryModel.getCategoryTree(storeId);
      // await redisClient.setEx(cacheKey, 300, JSON.stringify(tree)); // Cache for 5 min

      res.status(200).json({
        status: "success",
        message: "Category tree fetched successfully",
        data: tree,
      });
    } catch (error) {
      console.error("❌ Get Category Tree Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },
};

module.exports = categoryController;
