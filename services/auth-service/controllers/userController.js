const formatResponse = require("../../../shared/middlewares/responseFormatter");
const permissionModel = require("../models/permissionModel");


// ✅ API to Create a Permission
const createPermission = async (req, res) => {
    try {
        const { feature, action } = req.body;

        // 🔹 Validate input
        if (!feature || !action) {
            return res.status(400).json({ error: "Feature and action are required" });
        }

        // 🔹 Insert into the permissions table
        const [result] = await pool.query(
            "INSERT INTO permissions (feature, action) VALUES (?, ?)",
            [feature, action]
        );

        res.status(201).json({
            message: "Permission created successfully",
            permission_id: result.insertId,
        });
    } catch (error) {
        console.error("❌ Error creating permission:", error);
        res.status(500).json({ error: "Error creating permission" });
    }
};

module.exports = { createPermission}; 