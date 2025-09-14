const pool = require("../database/db-config");

const mediaModel = {
  /**
   * ✅ Create Media with Enhanced Validation
   */
  createMedia: async (data, connection = null) => {
    try {
      const dbConnection = connection || pool;

      // ✅ Use execute() for prepared statements (SQL injection protection)
      const [result] = await dbConnection.execute(
        `INSERT INTO product_media (product_id, variant_id, url, type, is_primary, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'active', NOW(), NOW())`,
        [
          data.product_id,
          data.variant_id || null,
          data.url,
          data.type || "image",
          data.is_primary || false,
        ]
      );

      return {
        mediaId: result.insertId,
        success: true,
      };
    } catch (error) {
      console.error("❌ Error creating media:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Media by ID with Enhanced Security
   */
  getMediaById: async (id) => {
    try {
      const [rows] = await pool.execute(
        `SELECT id, product_id, variant_id, url, type, is_primary, status, created_at, updated_at
         FROM product_media
         WHERE id = ? AND status != 'deleted'
         LIMIT 1`,
        [id]
      );
      return rows[0] || null;
    } catch (error) {
      console.error("❌ Error fetching media by ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Media by Product ID with Ordering
   */
  getMediaByProductId: async (productId, limit = 50) => {
    try {
      const [rows] = await pool.execute(
        `SELECT id, product_id, variant_id, url, type, is_primary, status, created_at, updated_at
         FROM product_media
         WHERE product_id = ? AND status != 'deleted'
         ORDER BY is_primary DESC, created_at ASC
         LIMIT ?`,
        [productId, limit]
      );
      return rows;
    } catch (error) {
      console.error("❌ Error fetching media by product ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Media by URL (for duplicate checking)
   */
  getMediaByURL: async (scopeId, mediaUrl, scopeType = "product") => {
    try {
      let query;
      let params;
      if (scopeType === "variant") {
        query = `SELECT id, product_id, variant_id, url, type, is_primary, status
                 FROM product_media
                 WHERE variant_id = ? AND url = ? AND status != 'deleted'
                 LIMIT 1`;
        params = [scopeId, mediaUrl];
      } else {
        query = `SELECT id, product_id, variant_id, url, type, is_primary, status
                 FROM product_media
                 WHERE product_id = ? AND url = ? AND status != 'deleted'
                 LIMIT 1`;
        params = [scopeId, mediaUrl];
      }
      const [rows] = await pool.execute(query, params);
      return rows[0] || null;
    } catch (error) {
      console.error("❌ Error fetching media by URL:", error);
      throw error;
    }
  },

  /**
   * ✅ Update Media with Dynamic Field Updates and Validation
   */
  updateMedia: async (id, data) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // ✅ Check if media exists
      const [existingMedia] = await connection.execute(
        `SELECT id, product_id, variant_id FROM product_media WHERE id = ? AND status != 'deleted'`,
        [id]
      );

      if (existingMedia.length === 0) {
        throw new Error("Media not found");
      }

      const fields = [];
      const values = [];

      // ✅ Only update provided fields with validation
      if (data.url !== undefined && data.url.trim() !== "") {
        fields.push("url = ?");
        values.push(data.url.trim());
      }
      if (data.type !== undefined && ["image", "video"].includes(data.type)) {
        fields.push("type = ?");
        values.push(data.type);
      }
      if (data.variant_id !== undefined) {
        fields.push("variant_id = ?");
        values.push(data.variant_id);
      }
      if (data.is_primary !== undefined) {
        // ✅ If setting as primary, unset other primary media for the scope
        const scopeId =
          existingMedia[0].variant_id || existingMedia[0].product_id;
        const scopeType = existingMedia[0].variant_id ? "variant" : "product";
        if (data.is_primary) {
          if (scopeType === "variant") {
            await connection.execute(
              `UPDATE product_media SET is_primary = false WHERE variant_id = ? AND id != ?`,
              [scopeId, id]
            );
          } else {
            await connection.execute(
              `UPDATE product_media SET is_primary = false WHERE product_id = ? AND id != ?`,
              [scopeId, id]
            );
          }
        }
        fields.push("is_primary = ?");
        values.push(data.is_primary);
      }
      if (
        data.status !== undefined &&
        ["active", "inactive", "deleted"].includes(data.status)
      ) {
        fields.push("status = ?");
        values.push(data.status);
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

      const query = `UPDATE product_media SET ${fields.join(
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
      console.error("❌ Error updating media:", error);
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Soft Delete Media by ID (Recommended)
   */
  softDeleteMediaById: async (id) => {
    try {
      const [result] = await pool.execute(
        `UPDATE product_media 
         SET status = 'deleted', updated_at = NOW() 
         WHERE id = ? AND status != 'deleted'`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error soft deleting media:", error);
      throw error;
    }
  },

  /**
   * ✅ Hard Delete Media (Use with caution)
   */
  deleteMedia: async (id) => {
    try {
      const [result] = await pool.execute(
        `DELETE FROM product_media WHERE id = ?`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error hard deleting media:", error);
      throw error;
    }
  },

  /**
   * ✅ Soft Delete All Media by Product ID (Batch Operation)
   */
  deleteAllMediaByProductId: async (productId) => {
    try {
      const [result] = await pool.execute(
        `UPDATE product_media 
         SET status = 'deleted', updated_at = NOW() 
         WHERE product_id = ? AND status != 'deleted'`,
        [productId]
      );
      return result.affectedRows;
    } catch (error) {
      console.error("❌ Error deleting media by product ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Media Count by Product ID
   */
  getMediaCountByProductId: async (productId) => {
    try {
      const [rows] = await pool.execute(
        `SELECT COUNT(*) as count FROM product_media 
         WHERE product_id = ? AND status != 'deleted'`,
        [productId]
      );
      return rows[0].count;
    } catch (error) {
      console.error("❌ Error counting media:", error);
      throw error;
    }
  },

  /**
   * ✅ Set Primary Media (ensures only one primary per product)
   */
  setPrimaryMedia: async (mediaId, scopeId, scopeType = "product") => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // ✅ Unset all primary media for the scope
      let unsetQuery;
      if (scopeType === "variant") {
        unsetQuery = `UPDATE product_media SET is_primary = false WHERE variant_id = ?`;
      } else {
        unsetQuery = `UPDATE product_media SET is_primary = false WHERE product_id = ?`;
      }
      await connection.execute(unsetQuery, [scopeId]);

      // ✅ Set the specified media as primary
      let setQuery;
      if (scopeType === "variant") {
        setQuery = `UPDATE product_media SET is_primary = true, updated_at = NOW()
         WHERE id = ? AND variant_id = ? AND status != 'deleted'`;
      } else {
        setQuery = `UPDATE product_media SET is_primary = true, updated_at = NOW()
         WHERE id = ? AND product_id = ? AND status != 'deleted'`;
      }
      const [result] = await connection.execute(setQuery, [mediaId, scopeId]);

      await connection.commit();
      return result.affectedRows > 0;
    } catch (error) {
      await connection.rollback();
      console.error("❌ Error setting primary media:", error);
      throw error;
    } finally {
      connection.release();
    }
  },
};

module.exports = mediaModel;
