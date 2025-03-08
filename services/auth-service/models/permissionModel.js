const pool = require("../../../database/db-config");

/**
 * ✅ Check if a role has permission to create another role.
 * @param {string} creatorRole - Role of the user creating another user.
 * @param {string} targetRole - Role of the user being created.
 * @returns {boolean} - Returns true if permission exists, otherwise false.
 */
exports.checkRolePermission = async (creatorRole, targetRole) => {
    try {
        const [rows] = await pool.query(
            "SELECT COUNT(*) as count FROM user_permissions WHERE creator_role = ? AND target_role = ?",
            [creatorRole, targetRole]
        );
        return rows[0].count > 0; // ✅ Returns `true` if permission exists
    } catch (error) {
        console.error("❌ Error checking role permission:", error);
        return false;
    }
};

/**
 * ✅ Associate a user with a role permission (Manually assign permissions).
 * - Prevents duplicate permissions using `INSERT IGNORE`
 * @param {string} creatorRole - Role of the user granting permission.
 * @param {string} targetRole - Role of the user receiving permission.
 * @returns {object} - Returns result of the insert operation.
 */
exports.assignUserPermission = async (creatorRole, targetRole) => {
    try {
        const [result] = await pool.query(
            "INSERT IGNORE INTO user_permissions (creator_role, target_role) VALUES (?, ?)", // ✅ Prevent duplicate insertion
            [creatorRole, targetRole]
        );
        return result;
    } catch (error) {
        console.error("❌ Error assigning user permission:", error);
        throw new Error("Failed to assign permission");
    }
};

/**
 * ✅ Get all permissions for a given role.
 * @param {string} role - The role to fetch permissions for.
 * @returns {array} - List of permissions.
 */
exports.getPermissionsByRole = async (role) => {
    try {
        const [rows] = await pool.query(
            "SELECT target_role FROM user_permissions WHERE creator_role = ?",
            [role]
        );
        return rows.map(row => row.target_role);
    } catch (error) {
        console.error("❌ Error fetching role permissions:", error);
        return [];
    }
};
