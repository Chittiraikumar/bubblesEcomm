const { formatResponse } = require("./responseFormatter");
const dotenv = require("dotenv");

dotenv.config({
  path: require("path").resolve(__dirname, "../../.env"),
});

// ✅ Permission cache for performance
const permissionCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// ✅ Dynamic database pool resolution
const getDbPool = () => {
  try {
    return require("../../services/auth-service/database/db-config");
  } catch (error) {
    try {
      return require("../../database/db-config");
    } catch (error2) {
      console.error("Failed to resolve database pool:", error2.message);
      throw new Error("Database pool not available");
    }
  }
};

/**
 * ✅ Permission verification middleware with role-based access control
 * @param {string} feature - The feature/resource being accessed
 * @param {string} action - The action being performed (create, read, update, delete)
 * @returns {Function} Express middleware function
 */
const verifyPermission = (feature, action) => {
  // ✅ Input validation
  if (!feature || typeof feature !== "string") {
    throw new Error("Feature parameter is required and must be a string");
  }
  if (!action || typeof action !== "string") {
    throw new Error("Action parameter is required and must be a string");
  }

  return async (req, res, next) => {
    try {
      const { role } = req.user;

      // ✅ Enhanced validation
      if (!role || typeof role !== "string") {
        return res
          .status(400)
          .json(formatResponse("error", "Valid role is required in token"));
      }

      console.log(`🔍 Verifying ${role} ➡️ ${feature}:${action}`);

      // ✅ Owner/Admin bypass with better role hierarchy
      const privilegedRoles = ["owner", "admin", "super_admin"];
      if (privilegedRoles.includes(role.toLowerCase())) {
        console.log(`✅ ${role} has privileged access`);
        return next();
      }

      // ✅ Check cache first
      const cacheKey = `${role}:${feature}:${action}`;
      const cached = permissionCache.get(cacheKey);

      if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        if (cached.allowed) {
          console.log(
            `✅ Permission granted (cached) for ${role} ➡️ ${feature}:${action}`
          );
          return next();
        } else {
          console.warn(
            `❌ Access denied (cached) for ${role} ➡️ ${feature}:${action}`
          );
          return res
            .status(403)
            .json(
              formatResponse(
                "error",
                "Access denied. Insufficient permissions."
              )
            );
        }
      }

      // ✅ Database permission check
      const pool = getDbPool();

      const [rows] = await pool.query(
        `SELECT 1 
         FROM ${process.env.AUTH_DB_NAME}.roles r
         JOIN ${process.env.AUTH_DB_NAME}.role_permissions rp ON r.id = rp.role_id
         JOIN ${process.env.AUTH_DB_NAME}.permissions p ON rp.permission_id = p.id
         WHERE r.name = ? AND p.feature = ? AND p.action = ? AND r.status = 'active'
         LIMIT 1`,
        [role, feature, action]
      );

      const allowed = rows.length > 0;

      // ✅ Cache the result
      permissionCache.set(cacheKey, {
        allowed,
        timestamp: Date.now(),
      });

      // ✅ Clean up old cache entries periodically
      if (permissionCache.size > 1000) {
        const now = Date.now();
        for (const [key, value] of permissionCache.entries()) {
          if (now - value.timestamp > CACHE_TTL) {
            permissionCache.delete(key);
          }
        }
      }

      if (allowed) {
        console.log(
          `✅ Permission granted for ${role} ➡️ ${feature}:${action}`
        );
        return next();
      } else {
        console.warn(`❌ Access denied for ${role} ➡️ ${feature}:${action}`);
        return res
          .status(403)
          .json(
            formatResponse(
              "error",
              "Access denied. You do not have permission for this action."
            )
          );
      }
    } catch (error) {
      console.error("❌ Error verifying permission:", error);

      // ✅ Specific error handling
      if (error.code === "ER_NO_SUCH_TABLE") {
        return res
          .status(500)
          .json(
            formatResponse("error", "Permission system not properly configured")
          );
      }

      if (error.code === "ECONNREFUSED") {
        return res
          .status(503)
          .json(formatResponse("error", "Database service unavailable"));
      }

      return res
        .status(500)
        .json(formatResponse("error", "Permission verification failed"));
    }
  };
};

// ✅ Cleanup function for graceful shutdown
const clearPermissionCache = () => {
  permissionCache.clear();
  console.log("✅ Permission cache cleared");
};

module.exports = {
  verifyPermission,
  clearPermissionCache,
};
