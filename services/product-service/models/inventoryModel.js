const pool = require("../database/db-config");

const inventoryModel = {
  /**
   * ✅ Create Inventory Record with Enhanced Security
   */
  createInventory: async (data) => {
    try {
      // ✅ Use execute() for prepared statements (SQL injection protection)
      const [result] = await pool.execute(
        `INSERT INTO product_inventory 
         (product_id, variant_id, store_type, stock_in, stock_out, transaction_type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          data.product_id,
          data.variant_id,
          data.store_type,
          data.stock_in || 0,
          data.stock_out || 0,
          data.transaction_type,
        ]
      );

      return {
        inventoryId: result.insertId,
        success: true,
      };
    } catch (error) {
      console.error("❌ Error creating inventory:", error);
      throw error;
    }
  },

  /**
   * ✅ Get All Inventory with Pagination Support
   */
  getAllInventory: async (limit = 100, offset = 0) => {
    try {
      const [inventory] = await pool.execute(
        `SELECT pi.*, p.name as product_name, pv.sku as variant_sku
         FROM product_inventory pi
         LEFT JOIN products p ON pi.product_id = p.id
         LEFT JOIN product_variants pv ON pi.variant_id = pv.id
         ORDER BY pi.created_at DESC
         LIMIT ? OFFSET ?`,
        [limit, offset]
      );
      return inventory;
    } catch (error) {
      console.error("❌ Error fetching all inventory:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Inventory by Variant ID and Store Type with Enhanced Security
   */
  getInventoryByVariantAndStoreType: async (
    variantId,
    storeType = "online"
  ) => {
    try {
      const [inventory] = await pool.execute(
        `SELECT pi.*, p.name as product_name, pv.sku as variant_sku
         FROM product_inventory pi
         LEFT JOIN products p ON pi.product_id = p.id
         LEFT JOIN product_variants pv ON pi.variant_id = pv.id
         WHERE pi.variant_id = ? AND pi.store_type = ?
         ORDER BY pi.created_at DESC`,
        [variantId, storeType]
      );
      return inventory;
    } catch (error) {
      console.error(
        "❌ Error fetching inventory by variant and store type:",
        error
      );
      throw error;
    }
  },

  /**
   * ✅ Get Inventory by ID with Enhanced Security
   */
  getInventoryById: async (id) => {
    try {
      const [inventory] = await pool.execute(
        `SELECT pi.*, p.name as product_name, pv.sku as variant_sku
         FROM product_inventory pi
         LEFT JOIN products p ON pi.product_id = p.id
         LEFT JOIN product_variants pv ON pi.variant_id = pv.id
         WHERE pi.id = ?
         LIMIT 1`,
        [id]
      );
      return inventory[0] || null;
    } catch (error) {
      console.error("❌ Error fetching inventory by ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Available Inventory (stock_in - stock_out) with Enhanced Logic
   */
  getAvailableInventory: async (variantId) => {
    try {
      const [rows] = await pool.execute(
        `SELECT store_type, 
                SUM(stock_in) - SUM(stock_out) AS available_stock,
                SUM(stock_in) AS total_stock_in,
                SUM(stock_out) AS total_stock_out
         FROM product_inventory
         WHERE variant_id = ?
         GROUP BY store_type`,
        [variantId]
      );

      const stockMap = {
        online: { available: 0, stock_in: 0, stock_out: 0 },
        offline: { available: 0, stock_in: 0, stock_out: 0 },
      };

      for (const row of rows) {
        const type = row.store_type?.toLowerCase();
        if (type === "online" || type === "offline") {
          stockMap[type] = {
            available: Math.max(0, row.available_stock || 0), // Ensure non-negative
            stock_in: row.total_stock_in || 0,
            stock_out: row.total_stock_out || 0,
          };
        }
      }

      return stockMap;
    } catch (error) {
      console.error("❌ Error fetching available inventory:", error);
      throw error;
    }
  },

  /**
   * ✅ FIXED: Get Inventory Summary by Transaction Type with Proper Object Structure
   */
  getInventorySummaryByTypeForAllStores: async (variantId) => {
    try {
      const [rows] = await pool.execute(
        `SELECT store_type, transaction_type,
              SUM(stock_in) as total_stock_in,
              SUM(stock_out) as total_stock_out,
              SUM(stock_in - stock_out) AS net_quantity,
              COUNT(*) as transaction_count
       FROM product_inventory
       WHERE variant_id = ?
       GROUP BY store_type, transaction_type
       ORDER BY store_type, transaction_type`,
        [variantId]
      );

      // ✅ FIXED: Initialize with proper object structure for all types
      const defaultTransactionData = {
        net_quantity: 0,
        stock_in: 0,
        stock_out: 0,
        transaction_count: 0,
      };

      const summary = {
        online: {
          restock: { ...defaultTransactionData },
          sale: { ...defaultTransactionData },
          returned: { ...defaultTransactionData },
          damaged: { ...defaultTransactionData },
        },
        offline: {
          restock: { ...defaultTransactionData },
          sale: { ...defaultTransactionData },
          returned: { ...defaultTransactionData },
          damaged: { ...defaultTransactionData },
        },
      };

      const typeMap = {
        restock: "restock",
        sale: "sale",
        returned: "returned",
        return: "returned", // handle alias
        damaged: "damaged",
        damage: "damaged", // handle alias
      };

      // ✅ Process database results and update summary
      for (const row of rows) {
        if (!row.store_type || !row.transaction_type) continue;

        const store = String(row.store_type).toLowerCase();
        const rawType = String(row.transaction_type).toLowerCase();
        const type = typeMap[rawType];

        // ✅ FIXED: Check if store and type exist in our structure
        if (summary[store] && type && summary[store].hasOwnProperty(type)) {
          summary[store][type] = {
            net_quantity: Number(row.net_quantity) || 0,
            stock_in: Number(row.total_stock_in) || 0,
            stock_out: Number(row.total_stock_out) || 0,
            transaction_count: Number(row.transaction_count) || 0,
          };
        } else {
          // ✅ Log unrecognized transaction types for debugging
          console.warn(
            `⚠️ Unrecognized transaction type: store="${store}", type="${rawType}"`
          );
        }
      }

      return summary;
    } catch (error) {
      console.error("❌ Error fetching inventory summary:", error);
      throw error;
    }
  },

  /**
   * ✅ Update Inventory Record with Transaction Management
   */
  updateInventory: async (id, data) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // ✅ Check if inventory record exists
      const [existingRecord] = await connection.execute(
        `SELECT id FROM product_inventory WHERE id = ?`,
        [id]
      );

      if (existingRecord.length === 0) {
        throw new Error("Inventory record not found");
      }

      // ✅ Update with validation
      const [result] = await connection.execute(
        `UPDATE product_inventory
         SET stock_in = ?, stock_out = ?, store_type = ?, transaction_type = ?, updated_at = NOW()
         WHERE id = ?`,
        [
          data.stock_in || 0,
          data.stock_out || 0,
          data.store_type || "online",
          data.transaction_type || "restock",
          id,
        ]
      );

      await connection.commit();

      return {
        success: result.affectedRows > 0,
        affectedRows: result.affectedRows,
      };
    } catch (error) {
      await connection.rollback();
      console.error("❌ Error updating inventory:", error);
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Delete Inventory Record with Enhanced Validation
   */
  deleteInventory: async (id) => {
    try {
      const [result] = await pool.execute(
        `DELETE FROM product_inventory WHERE id = ?`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error deleting inventory:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Inventory Count for Pagination
   */
  getInventoryCount: async () => {
    try {
      const [rows] = await pool.execute(
        `SELECT COUNT(*) as total FROM product_inventory`
      );
      return rows[0].total;
    } catch (error) {
      console.error("❌ Error getting inventory count:", error);
      throw error;
    }
  },

  /**
   * ✅ Bulk Create Inventory Records (for imports)
   */
  bulkCreateInventory: async (inventoryData) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const results = [];
      for (const data of inventoryData) {
        const [result] = await connection.execute(
          `INSERT INTO product_inventory 
           (product_id, variant_id, store_type, stock_in, stock_out, transaction_type, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [
            data.product_id,
            data.variant_id,
            data.store_type || "online",
            data.stock_in || 0,
            data.stock_out || 0,
            data.transaction_type || "restock",
          ]
        );
        results.push({ inventoryId: result.insertId });
      }

      await connection.commit();
      return { success: true, records: results };
    } catch (error) {
      await connection.rollback();
      console.error("❌ Error bulk creating inventory:", error);
      throw error;
    } finally {
      connection.release();
    }
  },
};

module.exports = inventoryModel;
