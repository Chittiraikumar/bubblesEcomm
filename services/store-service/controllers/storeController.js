const pool = require("../../../database/db-config");

exports.createStore = async (req, res) => {
    try {
        const { store_name, email, phone, domain_name, location, address } = req.body;

        const [existingStore] = await pool.query("SELECT * FROM stores WHERE domain_name = ?", [domain_name]);
        if (existingStore.length > 0) {
            return res.status(400).json({ message: "Store domain already exists" });
        }

        const [result] = await pool.query(
            "INSERT INTO stores (uuid, store_name, email, phone, domain_name, location, address) VALUES (UUID(), ?, ?, ?, ?, ?, ?)",
            [store_name, email, phone, domain_name, location, address]
        );

        res.status(201).json({ message: "Store created successfully", storeId: result.insertId });
    } catch (error) {
        console.error("Error creating store:", error);
        res.status(500).json({ message: "Error creating store" });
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
        

        const [stores] = await pool.query("SELECT * FROM stores WHERE LOWER(domain_name) = LOWER(?) AND is_deleted = FALSE", [domain]);
      

        const store = stores[0];

        if (!store) {
           
            return res.status(404).json({ message: "Store not found for this domain" });
        }

       
        res.json(store);
    } catch (error) {
        console.error("Error fetching store by domain:", error);
        res.status(500).json({ message: "Error fetching store" });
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
