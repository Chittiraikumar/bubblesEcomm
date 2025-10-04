const pool = require("../database/db-config");

const variantModel = {
  /**
   * ✅ Create Variant with Enhanced Validation
   */
  createVariant: async (data) => {
    try {
      // ✅ Use execute() for prepared statements (SQL injection protection)
      const [result] = await pool.execute(
        `INSERT INTO product_variants (product_id, sku, price, weight, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          data.product_id,
          data.sku,
          data.price ?? 0,
          data.weight ?? 0,
          data.status ?? "active",
        ]
      );
      return {
        variantId: result.insertId,
        success: true,
      };
    } catch (error) {
      console.error("❌ Error creating variant:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Variant by SKU with Enhanced Security
   */
  getVariantBySKU: async (product_id, sku) => {
    try {
      const [rows] = await pool.execute(
        `SELECT v.*,
              (
                SELECT url
                FROM product_media
                WHERE variant_id = v.id AND status != 'deleted'
                ORDER BY is_primary DESC, id ASC
                LIMIT 1
              ) AS image_url
       FROM product_variants v
       WHERE v.product_id = ? AND v.sku = ? AND v.status != 'deleted'
       LIMIT 1`,
        [product_id, sku]
      );
      const row = rows[0] || null;
      return row ? { ...row, image_url: row.image_url || null } : null;
    } catch (error) {
      console.error("❌ Error in getVariantBySKU:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Variants by Product ID with Pagination Support
   */
  getVariantsByProductId: async (productId, limit = 50, offset = 0) => {
    try {
      const [variants] = await pool.execute(
        `SELECT v.*,
              (
                SELECT url
                FROM product_media
                WHERE variant_id = v.id AND status != 'deleted'
                ORDER BY is_primary DESC, id ASC
                LIMIT 1
              ) AS image_url
       FROM product_variants v
       WHERE v.product_id = ? AND v.status != 'deleted'
       ORDER BY v.created_at DESC
       LIMIT ? OFFSET ?`,
        [productId, limit, offset]
      );
      return variants.map((v) => ({ ...v, image_url: v.image_url || null }));
    } catch (error) {
      console.error("❌ Error fetching variants by product ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Variant by ID with Enhanced Error Handling
   */
  getVariantById: async (id) => {
    try {
      const [variants] = await pool.execute(
        `SELECT v.*,
              (
                SELECT url
                FROM product_media
                WHERE variant_id = v.id AND status != 'deleted'
                ORDER BY is_primary DESC, id ASC
                LIMIT 1
              ) AS image_url
       FROM product_variants v
       WHERE v.id = ? AND v.status != 'deleted'
       LIMIT 1`,
        [id]
      );
      const row = variants[0] || null;
      return row ? { ...row, image_url: row.image_url || null } : null;
    } catch (error) {
      console.error("❌ Error fetching variant by ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Update Variant with Dynamic Field Updates
   */
  updateVariant: async (id, data) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // ✅ Check if variant exists
      const [existingVariant] = await connection.execute(
        `SELECT id FROM product_variants WHERE id = ? AND status != 'deleted'`,
        [id]
      );

      if (existingVariant.length === 0) {
        throw new Error("Variant not found");
      }

      const fields = [];
      const values = [];

      // ✅ Only update provided fields
      const allowedFields = ["sku", "price", "weight", "status"];
      for (const key of allowedFields) {
        if (data[key] !== undefined) {
          fields.push(`${key} = ?`);
          values.push(data[key]);
        }
      }

      if (fields.length === 0) {
        return {
          success: false,
          message: "No valid fields to update",
        };
      }

      // ✅ Add updated_at timestamp
      fields.push("updated_at = NOW()");
      values.push(id);

      const query = `UPDATE product_variants SET ${fields.join(
        ", "
      )} WHERE id = ?`;
      const [result] = await connection.execute(query, values);

      await connection.commit();

      return {
        success: result.affectedRows > 0,
        affectedRows: result.affectedRows,
      };
    } catch (error) {
      await connection.rollback();
      console.error("❌ Error updating variant:", error);
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Soft Delete Variant (Recommended)
   */
  deleteVariant: async (id) => {
    try {
      const [result] = await pool.execute(
        `UPDATE product_variants 
         SET status = 'deleted', updated_at = NOW() 
         WHERE id = ? AND status != 'deleted'`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error soft deleting variant:", error);
      throw error;
    }
  },

  /**
   * ✅ Hard Delete Variant (Use with caution)
   */
  hardDeleteVariant: async (id) => {
    try {
      const [result] = await pool.execute(
        `DELETE FROM product_variants WHERE id = ?`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error hard deleting variant:", error);
      throw error;
    }
  },

  /**
   * ✅ Soft Delete All Variants by Product ID (Batch Operation)
   */
  deleteAllVariantsByProductId: async (productId) => {
    try {
      const [result] = await pool.execute(
        `UPDATE product_variants 
         SET status = 'deleted', updated_at = NOW() 
         WHERE product_id = ? AND status != 'deleted'`,
        [productId]
      );
      return result.affectedRows;
    } catch (error) {
      console.error("❌ Error deleting variants by product ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Variant Count by Product ID
   */
  getVariantCountByProductId: async (productId) => {
    try {
      const [rows] = await pool.execute(
        `SELECT COUNT(*) as count FROM product_variants 
         WHERE product_id = ? AND status != 'deleted'`,
        [productId]
      );
      return rows[0].count;
    } catch (error) {
      console.error("❌ Error counting variants:", error);
      throw error;
    }
  },

  /**
   * ✅ Check if SKU exists for different variant
   */
  checkDuplicateSKU: async (sku, productId, excludeVariantId = null) => {
    try {
      let query = `SELECT id FROM product_variants 
                   WHERE sku = ? AND product_id = ? AND status != 'deleted'`;
      let params = [sku, productId];

      if (excludeVariantId) {
        query += ` AND id != ?`;
        params.push(excludeVariantId);
      }

      const [rows] = await pool.execute(query, params);
      return rows.length > 0;
    } catch (error) {
      console.error("❌ Error checking duplicate SKU:", error);
      throw error;
    }
  },
};

module.exports = variantModel;
