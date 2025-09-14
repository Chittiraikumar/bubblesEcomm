const { storePool } = require("../database/db-config");

const storeModel = {
  /**
   * ✅ Create Store - SECURE VERSION
   */
  createStore: async (storeData) => {
    const {
      store_name,
      email,
      phone,
      domain_name,
      location,
      address,
      store_prefix,
      store_suffix,
      logo,
    } = storeData;

    const connection = await storePool.getConnection();

    try {
      await connection.beginTransaction();

      // Check for duplicates
      const [existing] = await connection.query(
        `SELECT email, phone, domain_name 
         FROM stores 
         WHERE email = ? OR phone = ? OR domain_name = ?`,
        [email, phone, domain_name]
      );

      if (existing.length > 0) {
        const duplicateFields = [];
        existing.forEach((store) => {
          if (store.email === email) duplicateFields.push("Email");
          if (store.phone === phone) duplicateFields.push("Phone");
          if (store.domain_name === domain_name)
            duplicateFields.push("Domain Name");
        });

        throw new Error(
          `Store already exists with the same ${duplicateFields.join(", ")}.`
        );
      }

      // Insert new store
      const [result] = await connection.query(
        `INSERT INTO stores (
           uuid, store_name, email, phone, domain_name,
           location, address, store_prefix, store_suffix, logo
         ) VALUES (UUID(), ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          store_name,
          email,
          phone,
          domain_name,
          location || null,
          address || null,
          store_prefix,
          store_suffix || null,
          logo || null,
        ]
      );

      await connection.commit();

      return {
        success: true,
        data: {
          storeId: result.insertId,
          uuid: `Generated automatically`,
          store_name,
          email,
          phone,
          domain_name,
          location,
          address,
          store_prefix,
          store_suffix,
          logo,
        },
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Get Store by ID - SECURE VERSION
   */
  getStoreById: async (storeId) => {
    const connection = await storePool.getConnection();

    try {
      const [stores] = await connection.query(
        `SELECT id, uuid, store_name, email, phone, domain_name,
                store_prefix, store_suffix, location, address, logo,
                created_at, updated_at
         FROM stores
         WHERE id = ? AND is_deleted = FALSE`,
        [storeId]
      );

      return stores.length ? stores[0] : null;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Get Store by Domain - SECURE VERSION
   */
  getStoreByDomain: async (domain) => {
    const connection = await storePool.getConnection();

    try {
      const [stores] = await connection.query(
        `SELECT id, uuid, store_name, email, phone, domain_name,
                store_prefix, store_suffix, location, address, logo,
                created_at, updated_at
         FROM stores
         WHERE LOWER(domain_name) = LOWER(?) AND is_deleted = FALSE`,
        [domain]
      );

      return stores.length ? stores[0] : null;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Soft Delete Store - SECURE VERSION
   */
  softDeleteStore: async (storeId) => {
    const connection = await storePool.getConnection();

    try {
      await connection.beginTransaction();

      // Check if store exists
      const [existing] = await connection.query(
        `SELECT id, store_name FROM stores WHERE id = ? AND is_deleted = FALSE`,
        [storeId]
      );

      if (!existing.length) {
        await connection.rollback();
        return { success: false, message: "Store not found" };
      }

      // Soft delete
      const [result] = await connection.query(
        `UPDATE stores SET is_deleted = TRUE, updated_at = NOW() WHERE id = ?`,
        [storeId]
      );

      await connection.commit();

      return {
        success: result.affectedRows > 0,
        message:
          result.affectedRows > 0
            ? `Store '${existing[0].store_name}' deleted successfully`
            : "Failed to delete store",
        deletedStore: existing[0],
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Get All Active Stores - SECURE VERSION
   */
  getAllStores: async (limit = 50, offset = 0, searchTerm = null) => {
    const connection = await storePool.getConnection();

    try {
      let query = `
        SELECT id, uuid, store_name, email, phone, domain_name,
               location, store_prefix, store_suffix, logo,
               created_at, updated_at
        FROM stores
        WHERE is_deleted = FALSE
      `;
      let countQuery = `SELECT COUNT(*) as total FROM stores WHERE is_deleted = FALSE`;
      let queryParams = [];
      let countParams = [];

      // Add search functionality
      if (searchTerm) {
        const searchCondition = ` AND (
          store_name LIKE ? OR 
          email LIKE ? OR 
          domain_name LIKE ? OR 
          location LIKE ?
        )`;

        query += searchCondition;
        countQuery += searchCondition;

        const searchValue = `%${searchTerm}%`;
        queryParams = [searchValue, searchValue, searchValue, searchValue];
        countParams = [searchValue, searchValue, searchValue, searchValue];
      }

      query += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
      queryParams.push(limit, offset);

      const [stores] = await connection.query(query, queryParams);
      const [countResult] = await connection.query(countQuery, countParams);

      return {
        stores,
        pagination: {
          total: countResult[0].total,
          limit,
          offset,
          currentPage: Math.floor(offset / limit) + 1,
          totalPages: Math.ceil(countResult[0].total / limit),
          hasNext: offset + limit < countResult[0].total,
          hasPrev: offset > 0,
        },
      };
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Update Store - SECURE VERSION
   */
  updateStore: async (storeId, updateData) => {
    const connection = await storePool.getConnection();

    try {
      await connection.beginTransaction();

      // Check if store exists
      const [existingStore] = await connection.query(
        `SELECT id, store_name FROM stores WHERE id = ? AND is_deleted = FALSE`,
        [storeId]
      );

      if (!existingStore.length) {
        await connection.rollback();
        return { success: false, message: "Store not found" };
      }

      // Build dynamic update query
      const updateFields = Object.keys(updateData);
      const updateValues = Object.values(updateData);

      if (updateFields.length === 0) {
        await connection.rollback();
        return { success: false, message: "No fields to update" };
      }

      // Check for duplicate email/phone/domain if being updated
      if (updateData.email || updateData.phone || updateData.domain_name) {
        let duplicateCheckQuery = `
          SELECT id, email, phone, domain_name 
          FROM stores 
          WHERE id != ? AND is_deleted = FALSE AND (
        `;
        let duplicateParams = [storeId];
        let conditions = [];

        if (updateData.email) {
          conditions.push("email = ?");
          duplicateParams.push(updateData.email);
        }
        if (updateData.phone) {
          conditions.push("phone = ?");
          duplicateParams.push(updateData.phone);
        }
        if (updateData.domain_name) {
          conditions.push("domain_name = ?");
          duplicateParams.push(updateData.domain_name);
        }

        duplicateCheckQuery += conditions.join(" OR ") + ")";

        const [duplicates] = await connection.query(
          duplicateCheckQuery,
          duplicateParams
        );

        if (duplicates.length > 0) {
          const conflictFields = [];
          duplicates.forEach((store) => {
            if (store.email === updateData.email) conflictFields.push("Email");
            if (store.phone === updateData.phone) conflictFields.push("Phone");
            if (store.domain_name === updateData.domain_name)
              conflictFields.push("Domain");
          });

          await connection.rollback();
          return {
            success: false,
            message: `Another store already uses the same ${conflictFields.join(
              ", "
            )}`,
          };
        }
      }

      const setClause = updateFields.map((field) => `${field} = ?`).join(", ");

      const [result] = await connection.query(
        `UPDATE stores SET ${setClause}, updated_at = NOW() 
         WHERE id = ? AND is_deleted = FALSE`,
        [...updateValues, storeId]
      );

      await connection.commit();

      return {
        success: result.affectedRows > 0,
        message:
          result.affectedRows > 0
            ? `Store '${existingStore[0].store_name}' updated successfully`
            : "Store not found",
        updatedFields: updateFields,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Get Store Statistics - BONUS FUNCTION
   */
  getStoreStats: async () => {
    const connection = await storePool.getConnection();

    try {
      const [stats] = await connection.query(`
        SELECT 
          COUNT(*) as total_stores,
          COUNT(CASE WHEN is_deleted = FALSE THEN 1 END) as active_stores,
          COUNT(CASE WHEN is_deleted = TRUE THEN 1 END) as deleted_stores,
          COUNT(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 1 END) as recent_stores
        FROM stores
      `);

      return stats[0];
    } finally {
      connection.release();
    }
  },
};

module.exports = storeModel;
