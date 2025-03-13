const pool = require("../../../database/db-config");

exports.createStore = async (req, res) => {
    try {
        const { store_name, email, phone, domain_name, location, address } = req.body;

        // ✅ Validate required fields
        if (!store_name || !email || !phone || !domain_name || !location || !address) {
            return res.status(400).json({ message: "All fields are required" });
        }

        // ✅ Check if store domain, email, or phone already exists
        const [existingStore] = await pool.query(
            "SELECT * FROM stores WHERE domain_name = ? OR email = ? OR phone = ?", 
            [domain_name, email, phone]
        );

        if (existingStore.length > 0) {
            return res.status(400).json({ message: "Store domain, email, or phone already exists" });
        }

        // ✅ Insert new store
        const [result] = await pool.query(
            "INSERT INTO stores (uuid, store_name, email, phone, domain_name, location, address) VALUES (UUID(), ?, ?, ?, ?, ?, ?)",
            [store_name, email, phone, domain_name, location, address]
        );

        res.status(201).json({ message: "Store created successfully", storeId: result.insertId });
    } catch (error) {
        console.error("❌ Error creating store:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};


exports.getStoreById = async (req, res) => {
    try {
        const { id } = req.params;

        const [stores] = await pool.query("SELECT * FROM stores WHERE id = ?", [id]);
        const store = stores[0];

        if (!store) {
            return res.status(404).json({ message: "Store not found" });
        }

        res.json(store);
    } catch (error) {
        console.error("Error fetching store:", error);
        res.status(500).json({ message: "Error fetching store" });
    }
};

exports.getStoreByDomain = async (req, res) => {
    try {
        const { domain } = req.query;
        
        
        if (!domain) {
            return res.status(400).json({ message: "Domain is required" });
        }

        console.log(`🔍 Searching for store with domain: ${domain}`);

        const [stores] = await pool.query(
            "SELECT * FROM stores WHERE LOWER(domain_name) = LOWER(?) AND is_deleted = FALSE", 
            [domain]
        );

        if (stores.length === 0) {
            console.warn(`❌ No store found for domain: ${domain}`);
            return res.status(404).json({ message: "Store not found for this domain" });
        }

        console.log(`✅ Store found: ${stores[0].store_name}`);
        res.json(stores[0]);
    } catch (error) {
        console.error("❌ Error fetching store by domain:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

exports.deleteStore = async (req, res) => {
    try {
        const { id } = req.params;

        const [result] = await pool.query("UPDATE stores SET is_deleted = TRUE WHERE id = ?", [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Store not found or already deleted" });
        }

        res.json({ message: "Store deleted successfully" });
    } catch (error) {
        console.error("Error deleting store:", error);
        res.status(500).json({ message: "Error deleting store" });
    }
};
