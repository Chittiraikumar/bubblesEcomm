const pool = require("../../../database/db-config");

/**
 * ✅ Check if a user has permission for a specific feature and action.
 * @param {number} userId 
 * @param {string} feature 
 * @param {string} action 
 * @returns {boolean}
 */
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

        return rows[0]?.count > 0;
    } catch (error) {
        console.error("❌ Error checking role permission:", error);
        return false;
    }
};

/**
 * ✅ Get all roles assigned to a user.
 * @param {number} userId 
 * @returns {Array<string>}
 */
const getUserRoles = async (userId) => {
    try {
        const [roles] = await pool.query(
            `SELECT r.name 
             FROM user_roles ur
             JOIN roles r ON ur.role_id = r.id
             WHERE ur.user_id = ?`,
            [userId]
        );

        return roles.map(role => role.name);
    } catch (error) {
        console.error("❌ Error fetching user roles:", error);
        return [];
    }
};

/**
 * ✅ Validate whether a user can perform a feature-action.
 * @param {number} userId 
 * @param {string} feature 
 * @param {string} action 
 * @returns {boolean}
 */
const canUserPerformAction = async (userId, feature, action) => {
    try {
        const userRoles = await getUserRoles(userId);

        if (userRoles.includes("owner")) {
            return true; // Owner bypass
        }

        return await checkRolePermission(userId, feature, action);
    } catch (error) {
        console.error("❌ Error validating user action:", error);
        return false;
    }
};

/**
 * ✅ Create a new permission (feature + action).
 * @param {string} feature 
 * @param {string} action 
 * @returns {number} permissionId
 */
const createPermission = async (feature, action) => {
    try {
        const [result] = await pool.query(
            `INSERT INTO permissions (feature, action) VALUES (?, ?)`,
            [feature, action]
        );

        return result.insertId;
    } catch (error) {
        console.error("❌ Error creating permission:", error);
        throw error;
    }
};

/**
 * ✅ Get all permissions.
 * @returns {Array<object>}
 */
const getPermissions = async () => {
    try {
        const [permissions] = await pool.query(`SELECT * FROM permissions`);
        return permissions;
    } catch (error) {
        console.error("❌ Error fetching permissions:", error);
        throw error;
    }
};

/**
 * ✅ Validate if a creatorRole can assign a targetRole.
 * Requires the creator to have 'users:edit' permission.
 * @param {string} creatorRole 
 * @param {string} targetRole 
 * @returns {boolean}
 */
const validateRoleAssignment = async (creatorRole, targetRole) => {
    try {
        const [rows] = await pool.query(
            `SELECT rp.*
             FROM role_permissions rp
             JOIN roles r_creator ON rp.role_id = r_creator.id
             JOIN permissions p ON rp.permission_id = p.id
             WHERE r_creator.name = ? 
               AND p.feature = 'users' 
               AND p.action = 'edit'
               AND EXISTS (
                   SELECT 1 
                   FROM roles r_target 
                   WHERE r_target.name = ? 
                     AND r_target.id = rp.role_id
               )`,
            [creatorRole, targetRole]
        );

        return rows.length > 0;
    } catch (error) {
        console.error("❌ Error validating role assignment:", error);
        throw error;
    }
};

module.exports = {
    checkRolePermission,
    getUserRoles,
    canUserPerformAction,
    createPermission,
    getPermissions,
    validateRoleAssignment
};
