const pool = require("../database/db-config");

const categoryModel = {
  /**
   * ✅ MISSING FUNCTION: Get Category by Name and Store ID
   */
  getCategoryByName: async (categoryName, storeId) => {
    try {
      const [rows] = await pool.query(
        `SELECT id, name, store_id, status, description, created_at, updated_at
         FROM categories 
         WHERE name = ? AND store_id = ? AND status != 'deleted'
         LIMIT 1`,
        [categoryName, storeId]
      );

      return rows[0] || null;
    } catch (error) {
      console.error("❌ Error in getCategoryByName model:", error);
      throw error;
    }
  },

  /**
   * ✅ UPDATED: Create Category - Fixed signature to match productBulkController expectations
   */
  createCategory: async (data, storeId) => {
    try {
      const [result] = await pool.query(
        `INSERT INTO categories (store_id, name, parent_id, slug, description, image, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          storeId, // ✅ Uses storeId parameter
          data.name,
          data.parent_id || null,
          data.slug ||
            (data.name
              ? data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
              : ""),
          data.description || "",
          data.image || "",
          data.status || "active",
        ]
      );

      return {
        categoryId: result.insertId,
        id: result.insertId, // ✅ Added alias for compatibility
      };
    } catch (error) {
      console.error("❌ Error in createCategory model:", error);
      throw error;
    }
  },

  // ✅ Keep all your existing functions below...
  getCategories: async ({
    storeId,
    search = "",
    status,
    parent_id,
    page = 1,
    limit = 10,
  }) => {
    try {
      const offset = (page - 1) * limit;
      const filters = [`store_id = ?`, `status != 'deleted'`];
      const values = [storeId];

      if (status) {
        filters.push(`status = ?`);
        values.push(status);
      }

      if (parent_id !== undefined) {
        filters.push(`parent_id ${parent_id === "null" ? "IS NULL" : "= ?"}`);
        if (parent_id !== "null") {
          values.push(parent_id);
        }
      }

      if (search) {
        filters.push(`(name LIKE ? OR slug LIKE ?)`);
        values.push(`%${search}%`, `%${search}%`);
      }

      const whereClause = filters.length
        ? `WHERE ${filters.join(" AND ")}`
        : "";

      const [categories] = await pool.query(
        `SELECT * FROM categories ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...values, Number(limit), Number(offset)]
      );

      const [[{ count }]] = await pool.query(
        `SELECT COUNT(*) AS count FROM categories ${whereClause}`,
        values
      );

      return {
        categories,
        pagination: {
          total: count,
          page: Number(page),
          limit: Number(limit),
          pages: Math.ceil(count / limit),
        },
      };
    } catch (error) {
      console.error("❌ Error in getCategories model:", error);
      throw error;
    }
  },

  getCategoryById: async (id) => {
    try {
      const [categories] = await pool.query(
        `SELECT * FROM categories WHERE id = ? AND status != 'deleted'`,
        [id]
      );
      return categories[0] || null;
    } catch (error) {
      console.error("❌ Error in getCategoryById model:", error);
      throw error;
    }
  },

  getCategoryByIdWithStore: async (id, storeId) => {
    try {
      const [rows] = await pool.query(
        `SELECT * FROM categories WHERE id = ? AND store_id = ? AND status != 'deleted'`,
        [id, storeId]
      );
      return rows[0] || null;
    } catch (error) {
      console.error("❌ Error in getCategoryByIdWithStore model:", error);
      throw error;
    }
  },

  updateCategory: async (id, data) => {
    try {
      const fields = [];
      const values = [];

      if (data.name !== undefined) {
        fields.push("name = ?");
        values.push(data.name);
      }

      if (data.parent_id !== undefined) {
        fields.push("parent_id = ?");
        values.push(data.parent_id || null);
      }

      if (data.slug !== undefined) {
        fields.push("slug = ?");
        values.push(data.slug);
      }

      if (data.description !== undefined) {
        fields.push("description = ?");
        values.push(data.description);
      }

      if (data.image !== undefined) {
        fields.push("image = ?");
        values.push(data.image);
      }

      if (data.status !== undefined) {
        fields.push("status = ?");
        values.push(data.status);
      }

      if (fields.length === 0) {
        return false; // Nothing to update
      }

      values.push(id);
      const [result] = await pool.query(
        `UPDATE categories SET ${fields.join(", ")} WHERE id = ?`,
        values
      );

      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error in updateCategory model:", error);
      throw error;
    }
  },

  deleteCategory: async (id, storeId) => {
    try {
      const [result] = await pool.query(
        `UPDATE categories SET status = 'deleted' WHERE id = ? AND store_id = ?`,
        [id, storeId]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error in deleteCategory model:", error);
      throw error;
    }
  },

  getAllCategoriesForStore: async (storeId) => {
    try {
      const [categories] = await pool.query(
        `SELECT * FROM categories WHERE store_id = ? AND status = 'active' ORDER BY parent_id ASC, name ASC`,
        [storeId]
      );
      return categories;
    } catch (error) {
      console.error("❌ Error in getAllCategoriesForStore model:", error);
      throw error;
    }
  },

  getCategoryTree: async (storeId) => {
    try {
      const categories = await categoryModel.getAllCategoriesForStore(storeId);
      const categoryMap = {};

      categories.forEach((cat) => {
        categoryMap[cat.id] = { ...cat, children: [] };
      });

      const tree = [];
      categories.forEach((cat) => {
        if (cat.parent_id) {
          if (categoryMap[cat.parent_id]) {
            categoryMap[cat.parent_id].children.push(categoryMap[cat.id]);
          }
        } else {
          tree.push(categoryMap[cat.id]);
        }
      });

      return tree;
    } catch (error) {
      console.error("❌ Error in getCategoryTree model:", error);
      throw error;
    }
  },
};

module.exports = categoryModel;
