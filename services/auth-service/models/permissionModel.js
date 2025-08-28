const authPool = require("../../../shared/database/auth-db-config");

/**
 * ✅ Check if a user has permission for a specific feature and action - SECURE VERSION
 */
const checkRolePermission = async (userId, feature, action) => {
  const connection = await authPool.getConnection();
  try {
    const [rows] = await connection.query(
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
  } finally {
    connection.release();
  }
};

/**
 * ✅ Get all roles assigned to a user - SECURE VERSION
 */
const getUserRoles = async (userId) => {
  const connection = await authPool.getConnection();
  try {
    const [roles] = await connection.query(
      `SELECT r.name
       FROM user_roles ur
       JOIN roles r ON ur.role_id = r.id
       WHERE ur.user_id = ?`,
      [userId]
    );
    return roles.map((role) => role.name);
  } catch (error) {
    console.error("❌ Error fetching user roles:", error);
    return [];
  } finally {
    connection.release();
  }
};

/**
 * ✅ Validate whether a user can perform a feature-action - SECURE VERSION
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
 * ✅ Create a new permission - SECURE VERSION
 */
const createPermission = async (feature, action) => {
  const connection = await authPool.getConnection();
  try {
    const [result] = await connection.query(
      `INSERT INTO permissions (feature, action) VALUES (?, ?)`,
      [feature, action]
    );
    return result.insertId;
  } catch (error) {
    console.error("❌ Error creating permission:", error);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * ✅ Get all permissions - SECURE VERSION
 */
const getPermissions = async () => {
  const connection = await authPool.getConnection();
  try {
    const [permissions] = await connection.query(`SELECT * FROM permissions`);
    return permissions;
  } catch (error) {
    console.error("❌ Error fetching permissions:", error);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * ✅ Validate role assignment - SECURE VERSION
 */
const validateRoleAssignment = async (creatorRole, targetRole) => {
  const connection = await authPool.getConnection();
  try {
    const [rows] = await connection.query(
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
  } finally {
    connection.release();
  }
};

module.exports = {
  checkRolePermission,
  getUserRoles,
  canUserPerformAction,
  createPermission,
  getPermissions,
  validateRoleAssignment,
};
