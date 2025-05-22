const pool = require("../database/db-config");

const categoryModel = {
  // ✅ Create Category
  createCategory: async (data, storeId) => {
    const [result] = await pool.query(
      `INSERT INTO categories (store_id, name, parent_id, slug, description, image, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        storeId,
        data.name,
        data.parent_id || null,
        data.slug,
        data.description || "",
        data.image || "",
        data.status || "active",
      ]
    );
    return { categoryId: result.insertId };
  },

  // ✅ Get Categories with search, filter, pagination
  getCategories: async ({
    storeId,
    search = "",
    status,
    parent_id,
    page = 1,
    limit = 10,
  }) => {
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

    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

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
  },

  // ✅ Get a single category by ID
  getCategoryById: async (id) => {
    const [categories] = await pool.query(
      `SELECT * FROM categories WHERE id = ? AND status != 'deleted'`,
      [id]
    );
    return categories[0] || null;
  },

  // ✅ Get a category by ID + Store (for extra security)
  getCategoryByIdWithStore: async (id, storeId) => {
    const [rows] = await pool.query(
      `SELECT * FROM categories WHERE id = ? AND store_id = ? AND status != 'deleted'`,
      [id, storeId]
    );
    return rows[0] || null;
  },

  // ✅ Update Category
  updateCategory: async (id, data) => {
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
  },

  // ✅ Soft Delete Category
  deleteCategory: async (id, storeId) => {
    const [result] = await pool.query(
      `UPDATE categories SET status = 'deleted' WHERE id = ? AND store_id = ?`,
      [id, storeId]
    );
    return result.affectedRows > 0;
  },

  // ✅ Get all categories flat (for tree)
  getAllCategoriesForStore: async (storeId) => {
    const [categories] = await pool.query(
      `SELECT * FROM categories WHERE store_id = ? AND status = 'active' ORDER BY parent_id ASC, name ASC`,
      [storeId]
    );
    return categories;
  },

  // ✅ Category Tree Structure
  getCategoryTree: async (storeId) => {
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
  },
};

module.exports = categoryModel;
