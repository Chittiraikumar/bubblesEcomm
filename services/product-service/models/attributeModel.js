const pool = require("../database/db-config");

const attributeModel = {
  /**
   * ✅ Create Attribute for Variant
   */
  createAttribute: async (data) => {
    try {
      // ✅ Use execute() for prepared statements (SQL injection protection)
      const [result] = await pool.execute(
        `INSERT INTO product_attributes (variant_id, attribute_name, attribute_value, unit, status)
         VALUES (?, ?, ?, ?, ?)`,
        [
          data.variant_id,
          data.attribute_name,
          data.attribute_value,
          data.unit || null,
          data.status || "active",
        ]
      );
      return { attributeId: result.insertId };
    } catch (error) {
      console.error("❌ Error creating attribute:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Attributes by Variant ID (only active ones)
   */
  getAttributesByVariantId: async (variantId) => {
    try {
      const [attributes] = await pool.execute(
        `SELECT id, variant_id, attribute_name, attribute_value, unit, status, created_at, updated_at
         FROM product_attributes 
         WHERE variant_id = ? AND status != 'deleted'
         ORDER BY created_at ASC`,
        [variantId]
      );
      return attributes;
    } catch (error) {
      console.error("❌ Error fetching attributes:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Single Attribute by ID
   */
  getAttributeById: async (id) => {
    try {
      const [rows] = await pool.execute(
        `SELECT * FROM product_attributes WHERE id = ? AND status != 'deleted' LIMIT 1`,
        [id]
      );
      return rows[0] || null;
    } catch (error) {
      console.error("❌ Error fetching attribute by ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Update Attribute with Dynamic Fields
   */
  updateAttribute: async (id, data) => {
    try {
      const fields = [];
      const values = [];

      // ✅ Only update provided fields
      if (data.attribute_name !== undefined) {
        fields.push("attribute_name = ?");
        values.push(data.attribute_name);
      }
      if (data.attribute_value !== undefined) {
        fields.push("attribute_value = ?");
        values.push(data.attribute_value);
      }
      if (data.unit !== undefined) {
        fields.push("unit = ?");
        values.push(data.unit);
      }
      if (data.status !== undefined) {
        fields.push("status = ?");
        values.push(data.status);
      }

      if (fields.length === 0) {
        return { success: false, message: "No fields to update" };
      }

      // ✅ Add updated_at timestamp
      fields.push("updated_at = NOW()");
      values.push(id);

      const query = `UPDATE product_attributes SET ${fields.join(
        ", "
      )} WHERE id = ?`;
      const [result] = await pool.execute(query, values);

      return {
        success: result.affectedRows > 0,
        affectedRows: result.affectedRows,
      };
    } catch (error) {
      console.error("❌ Error updating attribute:", error);
      throw error;
    }
  },

  /**
   * ✅ Soft Delete Attribute (Recommended)
   */
  softDeleteAttribute: async (id) => {
    try {
      const [result] = await pool.execute(
        `UPDATE product_attributes 
         SET status = 'deleted', updated_at = NOW() 
         WHERE id = ? AND status != 'deleted'`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error soft deleting attribute:", error);
      throw error;
    }
  },

  /**
   * ✅ Hard Delete Attribute (Use with caution)
   */
  deleteAttribute: async (id) => {
    try {
      const [result] = await pool.execute(
        `DELETE FROM product_attributes WHERE id = ?`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error deleting attribute:", error);
      throw error;
    }
  },

  /**
   * ✅ Soft Delete All Attributes by Variant IDs (Batch Operation)
   */
  softDeleteAllAttributesByVariantIds: async (variantIds) => {
    if (!variantIds || variantIds.length === 0) {
      return { success: false, message: "No variant IDs provided" };
    }

    try {
      const placeholders = variantIds.map(() => "?").join(",");
      const [result] = await pool.execute(
        `UPDATE product_attributes 
         SET status = 'deleted', updated_at = NOW() 
         WHERE variant_id IN (${placeholders}) AND status != 'deleted'`,
        variantIds
      );
      return {
        success: true,
        affectedRows: result.affectedRows,
      };
    } catch (error) {
      console.error("❌ Error batch soft deleting attributes:", error);
      throw error;
    }
  },

  /**
   * ✅ Delete All Attributes by Variant ID (Single Variant)
   */
  deleteAllAttributesByVariantId: async (variantId) => {
    try {
      const [result] = await pool.execute(
        `UPDATE product_attributes 
         SET status = 'deleted', updated_at = NOW() 
         WHERE variant_id = ? AND status != 'deleted'`,
        [variantId]
      );
      return result.affectedRows;
    } catch (error) {
      console.error("❌ Error deleting attributes by variant ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Attributes Count by Variant ID
   */
  getAttributesCountByVariantId: async (variantId) => {
    try {
      const [rows] = await pool.execute(
        `SELECT COUNT(*) as count FROM product_attributes 
         WHERE variant_id = ? AND status != 'deleted'`,
        [variantId]
      );
      return rows[0].count;
    } catch (error) {
      console.error("❌ Error counting attributes:", error);
      throw error;
    }
  },
};

module.exports = attributeModel;
