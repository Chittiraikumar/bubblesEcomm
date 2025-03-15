const pool = require("../../../database/db-config");
const { formatResponse } = require("../../../shared/middlewares/responseFormatter");

exports.createStore = async (req, res) => {
    try {
        const { store_name, email, phone, domain_name, location, address } = req.body;
        const ownerId = req.user.id; // Authenticated Owner

        if (!store_name || !email || !phone || !domain_name || !location || !address) {
            return res.status(400).json(formatResponse("error", "All fields are required"));
        }

        const connection = await pool.getConnection();
        await connection.beginTransaction();

        // ✅ Check if Owner Exceeded Store Limit (From `auth-service` DB)
        await connection.query(`USE ${process.env.AUTH_DB_NAME}`);
        const [ownerStores] = await connection.query(
            "SELECT COUNT(*) AS store_count FROM owner_stores WHERE owner_id = ?",
            [ownerId]
        );

        if (ownerStores[0].store_count >= process.env.MAX_STORES_PER_OWNER) {
            connection.release();
            return res.status(400).json(formatResponse("error", "Owner has reached the max store limit."));
        }

        // ✅ Switch to `store-service` DB for store creation
        await connection.query(`USE ${process.env.DB_NAME}`);
        const [existingStore] = await connection.query(
            "SELECT * FROM stores WHERE domain_name = ? OR email = ? OR phone = ?",
            [domain_name, email, phone]
        );

        if (existingStore.length > 0) {
            connection.release();
            return res.status(400).json(formatResponse("error", "Store domain, email, or phone already exists"));
        }

        // ✅ Insert New Store
        const [result] = await connection.query(
            "INSERT INTO stores (uuid, store_name, email, phone, domain_name, location, address) VALUES (UUID(), ?, ?, ?, ?, ?, ?)",
            [store_name, email, phone, domain_name, location, address]
        );

        const newStoreId = result.insertId;

        // ✅ Store Owner Reference in `auth-service`
        await connection.query(`USE ${process.env.AUTH_DB_NAME}`);
        await connection.query(
            "INSERT INTO owner_stores (owner_id, store_id) VALUES (?, ?)",
            [ownerId, newStoreId]
        );

        await connection.commit();
        connection.release();

        res.status(201).json(formatResponse("success", "Store created successfully", { storeId: newStoreId }));
    } catch (error) {
        console.error("❌ Error creating store:", error);
        res.status(500).json(formatResponse("error", "Internal server error"));
    }
};

exports.getStoreById = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query(`USE ${process.env.DB_NAME}`);

        const [stores] = await pool.query("SELECT * FROM stores WHERE id = ?", [id]);
        if (stores.length === 0) {
            return res.status(404).json(formatResponse("error", "Store not found"));
        }

        res.status(200).json(formatResponse("success", "Store retrieved successfully", stores[0]));
    } catch (error) {
        console.error("❌ Error fetching store:", error);
        res.status(500).json(formatResponse("error", "Error fetching store"));
    }
};

exports.getStoreByDomain = async (req, res) => {
    const connection = await pool.getConnection();

    try {
        await connection.query(`USE ${process.env.DB_NAME}`);

        const domain = req.query.domain;
        if (!domain) {
            return res.status(400).json(formatResponse("error", "Domain is required"));
        }

        const [store] = await connection.query(
            "SELECT * FROM stores WHERE LOWER(domain_name) = LOWER(?) AND is_deleted = FALSE",
            [domain]
        );

        if (!store.length) {
            return res.status(404).json(formatResponse("error", `Store not found for domain: ${domain}`));
        }

        res.status(200).json(formatResponse("success", "Store found", store[0]));
    } catch (error) {
        console.error(`❌ Error fetching store by domain: ${error.message}`);
        res.status(500).json(formatResponse("error", "Internal server error"));
    } finally {
        connection.release();
    }
};

exports.deleteStore = async (req, res) => {
    try {
        const { id } = req.params;

        const [result] = await pool.query("UPDATE stores SET is_deleted = TRUE WHERE id = ?", [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json(formatResponse("error", "Store not found or already deleted"));
        }

        res.status(200).json(formatResponse("success", "Store deleted successfully"));
    } catch (error) {
        console.error("❌ Error deleting store:", error);
        res.status(500).json(formatResponse("error", "Error deleting store"));
    }
};
