const pool = require("../../services/auth-service/database/db-config");
const { formatResponse } = require("./responseFormatter");
const dotenv = require("dotenv");

dotenv.config({
  path: require("path").resolve(__dirname, "../../services/auth-service/.env"),
});

const verifyPermission = (feature, action) => {
  return async (req, res, next) => {
    try {
      const { role } = req.user;

      if (!role) {
        return res
          .status(400)
          .json(formatResponse("error", "Role is missing in token"));
      }

      console.log(`🔍 Verifying ${role} ➡️ ${feature}:${action}`);
      // ✅ Owners always have full access
      if (role.toLowerCase() === "owner") {
        console.log("✅ Owner has full access");
        return next();
      }

      // Switch to the AUTH DB to check permissions
      await pool.query(`USE ${process.env.AUTH_DB_NAME}`);

      const [rows] = await pool.query(
        `
                SELECT 1
                FROM role_permissions rp
                JOIN roles r ON rp.role_id = r.id
                JOIN permissions p ON rp.permission_id = p.id
                WHERE r.name = ? AND p.feature = ? AND p.action = ?
            `,
        [role, feature, action]
      );

      if (!rows.length) {
        console.warn(`❌ Access denied for ${role} ➡️ ${feature}:${action}`);
        return res
          .status(403)
          .json(
            formatResponse(
              "error",
              "Access denied. You do not have permission."
            )
          );
      }

      console.log(`✅ Permission granted for ${role} ➡️ ${feature}:${action}`);
      next();
    } catch (error) {
      console.error("❌ Error verifying permission:", error);
      return res
        .status(500)
        .json(formatResponse("error", "Internal Server Error"));
    }
  };
};

module.exports = { verifyPermission };
