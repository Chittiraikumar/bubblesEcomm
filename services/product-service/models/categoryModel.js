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
        `INSERT INTO categories (store_id, name, parent_id, slug, description, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          storeId, // ✅ Uses storeId parameter
          data.name,
          data.parent_id || null,
          data.slug ||
            (data.name
              ? data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
              : ""),
          data.description || "",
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
      const filters = [`c.store_id = ?`, `c.status != 'deleted'`];
      const values = [storeId];

      if (status) {
        filters.push(`c.status = ?`);
        values.push(status);
      }
      if (parent_id !== undefined) {
        filters.push(`c.parent_id ${parent_id === "null" ? "IS NULL" : "= ?"}`);
        if (parent_id !== "null") values.push(parent_id);
      }
      if (search) {
        filters.push(`(c.name LIKE ? OR c.slug LIKE ?)`);
        values.push(`%${search}%`, `%${search}%`);
      }

      const whereClause = filters.length
        ? `WHERE ${filters.join(" AND ")}`
        : "";

      const [categories] = await pool.query(
        `SELECT c.*,
              (
                SELECT url
                FROM product_media
                WHERE category_id = c.id AND status != 'deleted'
                ORDER BY is_primary DESC, id ASC
                LIMIT 1
              ) AS image_url
       FROM categories c
       ${whereClause}
       ORDER BY c.created_at DESC
       LIMIT ? OFFSET ?`,
        [...values, Number(limit), Number(offset)]
      );

      const [[{ count }]] = await pool.query(
        `SELECT COUNT(*) AS count FROM categories c ${whereClause}`,
        values
      );

      return {
        categories: categories.map((c) => ({
          ...c,
          image_url: c.image_url || null,
        })),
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

  // categoryModel.getCategoryById — add category-level image_url
  getCategoryById: async (id) => {
    try {
      const [categories] = await pool.query(
        `SELECT c.*,
              (
                SELECT url
                FROM product_media
                WHERE category_id = c.id AND status != 'deleted'
                ORDER BY is_primary DESC, id ASC
                LIMIT 1
              ) AS image_url
       FROM categories c
       WHERE c.id = ? AND c.status != 'deleted'
       LIMIT 1`,
        [id]
      );
      const cat = categories[0] || null;
      return cat ? { ...cat, image_url: cat.image_url || null } : null;
    } catch (error) {
      console.error("❌ Error in getCategoryById model:", error);
      throw error;
    }
  },

  // categoryModel.getCategoryByIdWithStore — add category-level image_url
  getCategoryByIdWithStore: async (id, storeId) => {
    try {
      const [rows] = await pool.query(
        `SELECT c.*,
              (
                SELECT url
                FROM product_media
                WHERE category_id = c.id AND status != 'deleted'
                ORDER BY is_primary DESC, id ASC
                LIMIT 1
              ) AS image_url
       FROM categories c
       WHERE c.id = ? AND c.store_id = ? AND c.status != 'deleted'
       LIMIT 1`,
        [id, storeId]
      );
      const cat = rows[0] || null;
      return cat ? { ...cat, image_url: cat.image_url || null } : null;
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
