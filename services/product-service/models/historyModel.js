const pool = require("../database/db-config");

const historyModel = {
  /**
   * ✅ Log History Entry with Enhanced Security
   */
  logHistory: async (data, connection = null) => {
    try {
      const dbConnection = connection || pool;

      // ✅ Get latest version for this product
      const latestVersion = await historyModel.getLatestVersionByProductId(
        data.product_id
      );
      const newVersion = latestVersion + 1;

      // ✅ Use execute() for prepared statements (SQL injection protection)
      const [result] = await dbConnection.execute(
        `INSERT INTO product_history (product_id, action, changed_by, changes, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          data.product_id,
          data.action,
          data.changed_by,
          JSON.stringify(data.changes) || null,
          newVersion,
        ]
      );

      return {
        historyId: result.insertId,
        version: newVersion,
        success: true,
      };
    } catch (error) {
      console.error("❌ Error logging history:", error);
      throw error;
    }
  },

  /**
   * ✅ Get History by Product ID with Enhanced Security
   */
  getHistoryByProductId: async (productId, limit = 50, offset = 0) => {
    try {
      const [history] = await pool.execute(
        `SELECT ph.*, u.name as changed_by_name
         FROM product_history ph
         LEFT JOIN users u ON ph.changed_by = u.id
         WHERE ph.product_id = ?
         ORDER BY ph.created_at DESC, ph.version DESC
         LIMIT ? OFFSET ?`,
        [productId, limit, offset]
      );
      return history;
    } catch (error) {
      console.error("❌ Error fetching history by product ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Specific History Entry by ID with Enhanced Security
   */
  getHistoryById: async (id) => {
    try {
      const [history] = await pool.execute(
        `SELECT ph.*, u.name as changed_by_name
         FROM product_history ph
         LEFT JOIN users u ON ph.changed_by = u.id
         WHERE ph.id = ?
         LIMIT 1`,
        [id]
      );
      return history[0] || null;
    } catch (error) {
      console.error("❌ Error fetching history by ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Latest Version by Product ID with Enhanced Security
   */
  getLatestVersionByProductId: async (productId) => {
    try {
      const [result] = await pool.execute(
        `SELECT MAX(version) as latestVersion 
         FROM product_history 
         WHERE product_id = ?`,
        [productId]
      );
      return result[0].latestVersion || 0;
    } catch (error) {
      console.error("❌ Error fetching latest version:", error);
      throw error;
    }
  },

  /**
   * ✅ Get History by Product and Version with Enhanced Security
   */
  getHistoryByProductAndVersion: async (productId, version) => {
    try {
      const [history] = await pool.execute(
        `SELECT ph.*, u.name as changed_by_name
         FROM product_history ph
         LEFT JOIN users u ON ph.changed_by = u.id
         WHERE ph.product_id = ? AND ph.version = ?
         LIMIT 1`,
        [productId, version]
      );
      return history[0] || null;
    } catch (error) {
      console.error("❌ Error fetching history by product and version:", error);
      throw error;
    }
  },

  /**
   * ✅ Get History Count for Pagination
   */
  getHistoryCountByProductId: async (productId) => {
    try {
      const [rows] = await pool.execute(
        `SELECT COUNT(*) as total FROM product_history WHERE product_id = ?`,
        [productId]
      );
      return rows[0].total;
    } catch (error) {
      console.error("❌ Error getting history count:", error);
      throw error;
    }
  },

  /**
   * ✅ Get All History with Enhanced Filtering
   */
  getAllHistory: async (filters = {}, limit = 50, offset = 0) => {
    try {
      let whereClause = "";
      const params = [];

      if (filters.action) {
        whereClause += " WHERE ph.action = ?";
        params.push(filters.action);
      }

      if (filters.changed_by) {
        whereClause += whereClause
          ? " AND ph.changed_by = ?"
          : " WHERE ph.changed_by = ?";
        params.push(filters.changed_by);
      }

      params.push(limit, offset);

      const [history] = await pool.execute(
        `SELECT ph.*, u.name as changed_by_name, p.name as product_name
         FROM product_history ph
         LEFT JOIN users u ON ph.changed_by = u.id
         LEFT JOIN products p ON ph.product_id = p.id
         ${whereClause}
         ORDER BY ph.created_at DESC
         LIMIT ? OFFSET ?`,
        params
      );
      return history;
    } catch (error) {
      console.error("❌ Error fetching all history:", error);
      throw error;
    }
  },

  /**
   * ✅ Delete History Entry (Use with caution)
   */
  deleteHistory: async (id) => {
    try {
      const [result] = await pool.execute(
        `DELETE FROM product_history WHERE id = ?`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error deleting history:", error);
      throw error;
    }
  },

  /**
   * ✅ Clean Old History (Keep only recent records)
   */
  cleanOldHistory: async (daysToKeep = 90) => {
    try {
      const [result] = await pool.execute(
        `DELETE FROM product_history 
         WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)`,
        [daysToKeep]
      );
      return {
        success: true,
        deletedRecords: result.affectedRows,
      };
    } catch (error) {
      console.error("❌ Error cleaning old history:", error);
      throw error;
    }
  },
};

module.exports = historyModel;
