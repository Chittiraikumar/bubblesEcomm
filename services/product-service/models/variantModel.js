const pool = require("../database/db-config");

const variantModel = {
  // ✅ Create Variant
  createVariant: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_variants 
     (product_id, sku, price, online_stock, offline_stock, weight, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.product_id,
        data.sku,
        data.price ?? 0,
        data.online_stock ?? 0,
        data.offline_stock ?? 0,
        data.weight ?? 0,
        data.status ?? "active",
      ]
    );
    return { variantId: result.insertId };
  },

  getVariantBySKU: async (product_id, sku) => {
    try {
      const [rows] = await pool.query(
        `SELECT * FROM product_variants 
       WHERE product_id = ? AND sku = ? AND status != 'deleted' 
       LIMIT 1`,
        [product_id, sku]
      );
      return rows[0] || null;
    } catch (error) {
      console.error("❌ Error in getVariantBySKU:", error);
      throw error;
    }
  },

  // ✅ Get Variants by Product ID
  getVariantsByProductId: async (productId) => {
    const [variants] = await pool.query(
      `SELECT * FROM product_variants WHERE product_id = ? AND status != 'deleted'`,
      [productId]
    );
    return variants;
  },

  // ✅ Get Variant by ID
  getVariantById: async (id) => {
    const [variants] = await pool.query(
      `SELECT * FROM product_variants WHERE id = ? AND status != 'deleted'`,
      [id]
    );
    return variants[0] || null;
  },

  // ✅ Update Variant
  updateVariant: async (id, data) => {
    const fields = [];
    const values = [];

    for (const key of [
      "sku",
      "price",
      "online_stock",
      "offline_stock",
      "weight",
      "status",
    ]) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key]);
      }
    }

    if (fields.length === 0) return false;

    values.push(id);
    const query = `UPDATE product_variants SET ${fields.join(
      ", "
    )} WHERE id = ?`;
    const [result] = await pool.query(query, values);

    return result.affectedRows > 0;
  },

  // ✅ Delete Variant (Soft Delete)
  deleteVariant: async (id) => {
    const [result] = await pool.query(
      `UPDATE product_variants SET status = 'deleted' WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  },

  deleteAllVariantsByProductId: async (productId) => {
    const [result] = await pool.query(
      `UPDATE product_variants SET status = 'deleted' WHERE product_id = ?`,
      [productId]
    );
    return result.affectedRows;
  },
};

module.exports = variantModel;
