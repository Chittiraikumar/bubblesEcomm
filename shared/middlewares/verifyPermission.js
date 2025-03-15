const pool = require("../../database/db-config");
const { canUserPerformAction } = require("../../services/auth-service/models/permissionModel");
const formatResponse = require("../middlewares/responseFormatter");

const verifyPermission = (feature, action) => async (req, res, next) => {
    try {
        console.log("🟢 Received Token Data:", req.user); // ✅ Log full user object
        console.log(`🔍 Checking permission for ${req.user.role} on ${feature}:${action}`);

        if (!req.user || !req.user.role) {
            return res.status(400).json(formatResponse("error", "Role is missing in JWT token"));
        }

        // ✅ Allow full access for Owners
        if (req.user.role === "owner") {
            console.log("✅ Owner has full access");
            return next();
        }

        // ✅ Query database for permissions
        const [rows] = await pool.query(
            `SELECT 1 FROM role_permissions rp
             JOIN roles r ON rp.role_id = r.id
             JOIN permissions p ON rp.permission_id = p.id
             WHERE r.name = ? AND p.feature = ? AND p.action = ?`,
            [req.user.role, feature, action]
        );

        console.log("🔹 DB Query Result:", rows); // ✅ Log what DB returns

        if (rows.length > 0) {
            console.log("✅ Permission granted");
            return next();
        }

        console.log("❌ Permission denied");
        return res.status(403).json(formatResponse("error", "Permission denied"));
    } catch (error) {
        console.error("❌ Error verifying permissions:", error);
        res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
};

module.exports = { verifyPermission };