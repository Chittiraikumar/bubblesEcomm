const pool = require("../../../database/db-config");

const historyModel = {
  // ✅ Log History Entry
  logHistory: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_history (product_id, action, changed_by, changes)
       VALUES (?, ?, ?, ?)`,
      [
        data.product_id,
        data.action,
        data.changed_by,
        JSON.stringify(data.changes) || null
      ]
    );
    return { historyId: result.insertId };
  },

  // ✅ Get History by Product ID
  getHistoryByProductId: async (productId) => {
    const [history] = await pool.query(
      `SELECT * FROM product_history WHERE product_id = ? ORDER BY created_at DESC`,
      [productId]
    );
    return history;
  },

  // ✅ Get Specific History Entry by ID
  getHistoryById: async (id) => {
    const [history] = await pool.query(
      `SELECT * FROM product_history WHERE id = ?`,
      [id]
    );
    return history[0] || null;
  },

  getLatestVersionByProductId: async (productId) => {
    const [result] = await pool.query(
      `SELECT MAX(version) as latestVersion FROM product_history WHERE product_id = ?`,
      [productId]
    );
    return result[0].latestVersion || 0;
  },

  logHistory: async (data) => {
    const latestVersion = await historyModel.getLatestVersionByProductId(data.product_id);
    const newVersion = latestVersion + 1;
  
    const [result] = await pool.query(
      `INSERT INTO product_history (product_id, action, changed_by, changes, version)
       VALUES (?, ?, ?, ?, ?)`,
      [
        data.product_id,
        data.action,
        data.changed_by,
        JSON.stringify(data.changes) || null,
        newVersion
      ]
    );
    return { historyId: result.insertId, version: newVersion };
  },
  
  getHistoryByProductAndVersion: async (productId, version) => {
    const [history] = await pool.query(
      `SELECT * FROM product_history WHERE product_id = ? AND version = ?`,
      [productId, version]
    );
    return history[0] || null;
  }  
  
};



module.exports = historyModel;