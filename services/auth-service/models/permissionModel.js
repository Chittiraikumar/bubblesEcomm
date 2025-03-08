const pool = require("../../../database/db-config");

const checkRolePermission = async (userId, feature, action) => {
    try {
        const [rows] = await pool.query(
            `SELECT COUNT(*) AS count
             FROM user_roles ur
             JOIN role_permissions rp ON ur.role_id = rp.role_id
             JOIN permissions p ON rp.permission_id = p.id
             WHERE ur.user_id = ? AND p.feature = ? AND p.action = ?`,
            [userId, feature, action]
        );

        return rows[0].count > 0;
    } catch (error) {
        console.error("❌ Error checking role permission:", error);
        return false;
    }
};

const getUserRoles = async (userId) => {
    try {
        const [roles] = await pool.query(
            `SELECT r.name FROM user_roles ur
             JOIN roles r ON ur.role_id = r.id
             WHERE ur.user_id = ?`,
            [userId]
        );
        return roles.map((role) => role.name);
    } catch (error) {
        console.error("❌ Error fetching user roles:", error);
        return [];
    }
};

const canUserPerformAction = async (userId, feature, action) => {
    try {
        const userRoles = await this.getUserRoles(userId);
        if (userRoles.includes("owner")) return true; // Owners can do everything

        return await this.checkRolePermission(userId, feature, action);
    } catch (error) {
        console.error("❌ Error in permission check:", error);
        return false;
    }
};

const createPermission = async (feature, action) => {
    try {
        const [result] = await pool.query(
            "INSERT INTO permissions (feature, action) VALUES (?, ?)",
            [feature, action]
        );
        return result.insertId;
    } catch (error) {
        console.error("❌ Error inserting permission into DB:", error);
        throw error;
    }
};

// ✅ FIX: Ensure `getPermissions` function exists
const getPermissions = async () => {
    try {
        const [permissions] = await pool.query("SELECT * FROM permissions");
        return permissions;
    } catch (error) {
        console.error("❌ Error fetching permissions:", error);
        throw error;
    }
};


const validateRoleAssignment = async (creatorRole, targetRole) => {
    try {
        console.log(`🔍 Checking if ${creatorRole} can create ${targetRole}...`);

        // ✅ Query to check if the creator role has permission to create the target role
        const [rows] = await pool.query(
            `SELECT rp.* 
             FROM role_permissions rp
             JOIN roles r ON rp.role_id = r.id
             JOIN permissions p ON rp.permission_id = p.id
             WHERE r.name = ? AND p.feature = 'users' AND p.action = 'create' 
             AND EXISTS (
                SELECT 1 FROM roles r2 WHERE r2.name = ? AND r2.id = rp.role_id
             )`,
            [creatorRole, targetRole]
        );

        console.log("🔹 Query Result:", rows); // ✅ Debugging log
        return rows.length > 0;  // ✅ Returns true if permission exists
    } catch (error) {
        console.error("❌ Error validating role assignment:", error);
        throw error;
    }
};

module.exports = { checkRolePermission, getUserRoles, canUserPerformAction, createPermission, getPermissions, validateRoleAssignment, }; 