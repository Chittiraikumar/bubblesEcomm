const pool = require("../database/db-config");
const {
  formatResponse,
  handleDatabaseError,
  handleValidationError,
} = require("../../../shared/middlewares/responseFormatter");

const storeController = {
  /**
   * ✅ Create a new store (Requires store_prefix)
   
  createStore: async (req, res) => {
    const {
      store_name,
      email,
      phone,
      domain_name,
      location,
      address,
      store_prefix,
      store_suffix,
    } = req.body;
    const userId = req.user.id;

    // ✅ Ensure only owners can create stores
    if (req.user.role.toLowerCase() !== "owner") {
      return res
        .status(403)
        .json(
          formatResponse("error", "Only owners are allowed to create stores.")
        );
    }

    // ✅ Input validation
    const missingFields = {};
    if (!store_name) missingFields.store_name = "Store name is required.";
    if (!email) missingFields.email = "Email is required.";
    if (!phone) missingFields.phone = "Phone number is required.";
    if (!domain_name) missingFields.domain_name = "Domain name is required.";
    if (!store_prefix || store_prefix.length < 2 || store_prefix.length > 4) {
      missingFields.store_prefix = "Store prefix must be 2 to 4 characters.";
    }
    if (store_suffix && (store_suffix.length < 2 || store_suffix.length > 4)) {
      missingFields.store_suffix = "Store suffix must be 2 to 4 characters.";
    }

    if (Object.keys(missingFields).length > 0) {
      return res.status(400).json(handleValidationError(missingFields));
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const AUTH_DB = process.env.AUTH_DB_NAME?.trim();
      const STORE_DB = process.env.STORE_DB_NAME?.trim();

      // ✅ Check if the owner has reached MAX_STORES_PER_OWNER in AUTH_DB.user_stores
      const [ownedStores] = await connection.query(
        `
                SELECT COUNT(*) AS count
                FROM ${AUTH_DB}.user_stores
                WHERE user_id = ?
            `,
        [userId]
      );

      if (ownedStores[0].count >= parseInt(process.env.MAX_STORES_PER_OWNER)) {
        await connection.rollback();
        return res
          .status(400)
          .json(
            formatResponse(
              "error",
              "Maximum number of stores reached for this owner."
            )
          );
      }

      // ✅ Check for duplicates in STORE_DB.stores
      const [existing] = await connection.query(
        `
                SELECT email, phone, domain_name FROM ${STORE_DB}.stores 
                WHERE email = ? OR phone = ? OR domain_name = ?
            `,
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

        await connection.rollback();
        return res
          .status(400)
          .json(
            formatResponse(
              "error",
              `Store already exists with the same ${duplicateFields.join(
                ", "
              )}.`
            )
          );
      }

      // ✅ Insert store into STORE_DB.stores
      const [storeResult] = await connection.query(
        `
                INSERT INTO ${STORE_DB}.stores (
                    uuid, store_name, email, phone, domain_name, location, address, store_prefix, store_suffix
                ) VALUES (
                    UUID(), ?, ?, ?, ?, ?, ?, ?, ?
                )
            `,
        [
          store_name,
          email,
          phone,
          domain_name,
          location || null,
          address || null,
          store_prefix,
          store_suffix || null,
        ]
      );

      const storeId = storeResult.insertId;
      console.log(`🟢 Store created with ID: ${storeId}`);

      // ✅ Get owner role_id from AUTH_DB.roles
      const [roleRows] = await connection.query(
        `
                SELECT id FROM ${AUTH_DB}.roles WHERE name = ?
            `,
        ["owner"]
      );

      if (!roleRows.length) {
        await connection.rollback();
        return res
          .status(400)
          .json(formatResponse("error", "Owner role not found in roles table"));
      }

      const roleId = roleRows[0].id;

      // ✅ Link owner to the store in AUTH_DB.user_stores
      await connection.query(
        `
                INSERT INTO ${AUTH_DB}.user_stores (user_id, store_id, role_id)
                VALUES (?, ?, ?)
            `,
        [userId, storeId, roleId]
      );

      console.log(
        `✅ user_stores updated: user_id = ${userId}, store_id = ${storeId}, role_id = ${roleId}`
      );

      await connection.commit();

      return res.status(201).json(
        formatResponse(
          "success",
          "Store created and linked to owner successfully",
          {
            storeId,
          }
        )
      );
    } catch (error) {
      if (connection) await connection.rollback();
      console.error("❌ Store Creation Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    } finally {
      if (connection) connection.release();
    }
  },
*/

  /**   ✅ Create a new store (Requires store_prefix)
   */

  createStore: async (req, res) => {
    const {
      store_name,
      email,
      phone,
      domain_name,
      location,
      address,
      store_prefix,
      store_suffix,
    } = req.body;

    // ✅ Input validation
    const missingFields = {};
    if (!store_name) missingFields.store_name = "Store name is required.";
    if (!email) missingFields.email = "Email is required.";
    if (!phone) missingFields.phone = "Phone number is required.";
    if (!domain_name) missingFields.domain_name = "Domain name is required.";
    if (!store_prefix || store_prefix.length < 2 || store_prefix.length > 4) {
      missingFields.store_prefix = "Store prefix must be 2 to 4 characters.";
    }
    if (store_suffix && (store_suffix.length < 2 || store_suffix.length > 4)) {
      missingFields.store_suffix = "Store suffix must be 2 to 4 characters.";
    }

    if (Object.keys(missingFields).length > 0) {
      return res.status(400).json(handleValidationError(missingFields));
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const STORE_DB = process.env.STORE_DB_NAME?.trim();

      // ✅ Check for duplicates in STORE_DB.stores
      const [existing] = await connection.query(
        `
        SELECT email, phone, domain_name 
        FROM ${STORE_DB}.stores 
        WHERE email = ? OR phone = ? OR domain_name = ?
      `,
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

        await connection.rollback();
        return res
          .status(400)
          .json(
            formatResponse(
              "error",
              `Store already exists with the same ${duplicateFields.join(
                ", "
              )}.`
            )
          );
      }

      // ✅ Insert store into STORE_DB.stores
      const [storeResult] = await connection.query(
        `
        INSERT INTO ${STORE_DB}.stores (
          uuid, store_name, email, phone, domain_name, location, address, store_prefix, store_suffix
        ) VALUES (
          UUID(), ?, ?, ?, ?, ?, ?, ?, ?
        )
      `,
        [
          store_name,
          email,
          phone,
          domain_name,
          location || null,
          address || null,
          store_prefix,
          store_suffix || null,
        ]
      );

      const storeId = storeResult.insertId;
      console.log(`🟢 Store created with ID: ${storeId}`);

      await connection.commit();

      // ✅ Success response
      return res.status(201).json(
        formatResponse("success", "Store created successfully", {
          storeId,
          store_name,
          email,
          phone,
          domain_name,
        })
      );
    } catch (error) {
      if (connection) await connection.rollback();
      console.error("❌ Store Creation Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    } finally {
      if (connection) connection.release();
    }
  },

  /**
   * ✅ Get store by ID
   */
  getStoreById: async (req, res) => {
    const storeId = req.params.id;
    let connection;

    try {
      connection = await pool.getConnection();
      const STORE_DB = process.env.STORE_DB_NAME?.trim();

      const [stores] = await connection.query(
        `
                SELECT id, uuid, store_name, domain_name, store_prefix, store_suffix, location, address
                FROM ${STORE_DB}.stores
                WHERE id = ? AND is_deleted = FALSE
            `,
        [storeId]
      );

      if (!stores.length) {
        return res.status(404).json(formatResponse("error", "Store not found"));
      }

      return res
        .status(200)
        .json(
          formatResponse("success", "Store fetched successfully", stores[0])
        );
    } catch (error) {
      console.error("❌ Get Store by ID Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    } finally {
      if (connection) connection.release();
    }
  },

  /**
   * ✅ Get store by Domain name (Public)
   */
  getStoreByDomain: async (req, res) => {
    const domain = req.query.domain?.toLowerCase().trim();

    if (!domain) {
      return res
        .status(400)
        .json(formatResponse("error", "Domain is required"));
    }

    let connection;
    try {
      connection = await pool.getConnection();
      const STORE_DB = process.env.STORE_DB_NAME?.trim();

      // Optional: Basic DB name validation (alphanumeric + underscores only)
      if (!/^[a-zA-Z0-9_]+$/.test(STORE_DB)) {
        return res
          .status(500)
          .json(formatResponse("error", "Invalid store DB configuration"));
      }

      const [stores] = await connection.query(
        `
        SELECT id, uuid, store_name, domain_name, store_prefix, store_suffix, location, address
        FROM ${STORE_DB}.stores
        WHERE domain_name = ? AND is_deleted = FALSE
      `,
        [domain]
      );

      if (!stores.length) {
        return res
          .status(404)
          .json(
            formatResponse("error", "Store not found for the given domain")
          );
      }

      return res
        .status(200)
        .json(
          formatResponse("success", "Store fetched successfully", stores[0])
        );
    } catch (error) {
      console.error("❌ Get Store by Domain Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    } finally {
      if (connection) connection.release();
    }
  },

  /**
   * ✅ Soft Delete Store by ID
   */
  deleteStore: async (req, res) => {
    const storeId = req.params.id;
    let connection;

    try {
      connection = await pool.getConnection();
      const STORE_DB = process.env.STORE_DB_NAME?.trim();

      const [store] = await connection.query(
        `
                SELECT id FROM ${STORE_DB}.stores WHERE id = ? AND is_deleted = FALSE
            `,
        [storeId]
      );

      if (!store.length) {
        return res.status(404).json(formatResponse("error", "Store not found"));
      }

      await connection.query(
        `
                UPDATE ${STORE_DB}.stores SET is_deleted = TRUE WHERE id = ?
            `,
        [storeId]
      );

      return res
        .status(200)
        .json(formatResponse("success", "Store deleted successfully"));
    } catch (error) {
      console.error("❌ Delete Store Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    } finally {
      if (connection) connection.release();
    }
  },
};

module.exports = storeController;
