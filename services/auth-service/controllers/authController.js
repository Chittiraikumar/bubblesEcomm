const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const authPool = require("../../../shared/database/auth-db-config");
const storePool = require("../../../shared/database/store-db-config");
const userModel = require("../models/userModel");
const {
  extractHostnameFromOrigin,
} = require("../../../shared/middlewares/urlUtils");
const {
  formatResponse,
  handleDatabaseError,
  handleValidationError,
} = require("../../../shared/middlewares/responseFormatter");

const privateKey = fs.readFileSync(
  path.resolve(__dirname, "../../../shared/keys/private.pem"),
  "utf8"
);

/** ✅ JWT Token Generator */
const generateTokens = async (userId, role, storeId = null) => {
  const accessToken = jwt.sign({ id: userId, role, storeId }, privateKey, {
    algorithm: "RS256",
    expiresIn: process.env.JWT_EXPIRY,
  });

  const refreshToken = jwt.sign({ id: userId }, privateKey, {
    algorithm: "RS256",
    expiresIn: process.env.JWT_REFRESH_EXPIRY,
  });

  return { accessToken, refreshToken };
};

const authController = {
  /** ✅ Register (Owner or Non-Owner) - SECURE VERSION */
  register: async (req, res) => {
    const { name, phone, email, password, role } = req.body;
    let storeId;

    if (role.toLowerCase() !== "owner") {
      storeId = req.user?.storeId;
      console.log("Non-owner registration, assigned storeId:", req.user);
    } else {
      storeId = req.body.storeId;
      console.log("Owner registration, provided storeId:", storeId);
    }

    const missingFields = userModel.validateRequiredFields({
      name,
      phone,
      email,
      password,
      role,
      storeId,
    });

    if (Object.keys(missingFields).length > 0) {
      return res.status(400).json(handleValidationError(missingFields));
    }

    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const user = await userModel.registerUser({
        name,
        phone,
        email,
        hashedPassword,
        role,
        requesterId: req.user?.id,
        storeId: storeId || null,
      });

      if (!user.success) {
        return res.status(400).json(formatResponse("error", user.message));
      }

      return res
        .status(201)
        .json(formatResponse("success", user.message, user.data));
    } catch (error) {
      console.error("❌ Register Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Login - SECURE VERSION */
  login: async (req, res) => {
    const { email, password } = req.body;
    const url = req.headers.origin?.toLowerCase();
    const origin = extractHostnameFromOrigin(url);
    console.log("Login Origin:", origin);

    let authConnection, storeConnection;

    try {
      const user = await userModel.findUserByEmail(email);
      if (!user || !(await bcrypt.compare(password, user.password))) {
        return res
          .status(401)
          .json(formatResponse("error", "Invalid credentials"));
      }

      authConnection = await authPool.getConnection();
      storeConnection = await storePool.getConnection();

      // Get user stores from auth database
      const [userStoreRows] = await authConnection.query(
        `SELECT us.store_id 
         FROM user_stores us 
         WHERE us.user_id = ?`,
        [user.id]
      );

      if (!userStoreRows.length) {
        return res
          .status(403)
          .json(formatResponse("error", "User is not assigned to any store"));
      }

      const storeIds = userStoreRows.map((row) => row.store_id);

      // Get store information from store database
      const placeholders = storeIds.map(() => "?").join(",");
      const [storeRows] = await storeConnection.query(
        `SELECT id, store_name, domain_name 
         FROM stores 
         WHERE id IN (${placeholders}) 
         AND domain_name = ? 
         AND is_deleted = FALSE`,
        [...storeIds, origin]
      );

      if (!storeRows.length) {
        return res
          .status(403)
          .json(
            formatResponse(
              "error",
              "User is not assigned to any store for this domain"
            )
          );
      }

      const store = storeRows[0];
      const { accessToken, refreshToken } = await generateTokens(
        user.id,
        user.role,
        store.id
      );

      return res.status(200).json(
        formatResponse("success", "Login successful", {
          accessToken,
          refreshToken,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
          },
          store,
        })
      );
    } catch (error) {
      console.error("❌ Login Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    } finally {
      if (authConnection) authConnection.release();
      if (storeConnection) storeConnection.release();
    }
  },

  /** ✅ Customer Self-Register by Domain - SECURE VERSION */
  registerCustomerByDomain: async (req, res) => {
    const { name, email, phone, password } = req.body;
    const domain = req.headers.origin?.toLowerCase();

    const missingFields = userModel.validateRequiredFields({
      name,
      phone,
      email,
      password,
    });

    if (Object.keys(missingFields).length > 0) {
      return res.status(400).json(handleValidationError(missingFields));
    }

    try {
      const result = await userModel.registerCustomer({
        name,
        email,
        phone,
        password,
        domain,
      });

      if (!result.success) {
        return res.status(400).json(formatResponse("error", result.message));
      }

      return res
        .status(201)
        .json(formatResponse("success", result.message, result.data));
    } catch (error) {
      console.error("❌ registerCustomerByDomain Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Customer Login by Domain - SECURE VERSION */
  loginCustomerByDomain: async (req, res) => {
    const { email, password } = req.body;
    const domain = req.headers.origin?.toLowerCase();

    let authConnection, storeConnection;

    try {
      authConnection = await authPool.getConnection();
      storeConnection = await storePool.getConnection();

      // 1. Get store by domain from store database
      const [storeRows] = await storeConnection.query(
        `SELECT id, store_name, domain_name
         FROM stores
         WHERE LOWER(domain_name) = ? AND is_deleted = FALSE`,
        [domain]
      );

      if (!storeRows.length) {
        return res
          .status(404)
          .json(formatResponse("error", "Store not found for this domain"));
      }

      const store = storeRows[0];
      const storeId = store.id;

      // 2. Find user in auth database
      const [userRows] = await authConnection.query(
        `SELECT u.id, u.name, u.email, u.password, r.name AS role
         FROM users u
         JOIN user_roles ur ON u.id = ur.user_id
         JOIN roles r ON ur.role_id = r.id
         WHERE u.email = ?`,
        [email]
      );

      if (!userRows.length) {
        return res
          .status(404)
          .json(formatResponse("error", "Invalid email or password"));
      }

      const user = userRows[0];

      // 3. Validate customer role
      if (user.role.toLowerCase() !== "customer") {
        return res
          .status(403)
          .json(
            formatResponse("error", "Only customers can login from this route")
          );
      }

      // 4. Validate password
      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        return res
          .status(401)
          .json(formatResponse("error", "Invalid email or password"));
      }

      // 5. Check user-store association
      const [userStoreRows] = await authConnection.query(
        `SELECT * FROM user_stores WHERE user_id = ? AND store_id = ?`,
        [user.id, storeId]
      );

      if (!userStoreRows.length) {
        return res
          .status(403)
          .json(
            formatResponse("error", "Customer not associated with this store")
          );
      }

      // 6. Generate JWT tokens
      const { accessToken, refreshToken } = await generateTokens(
        user.id,
        user.role,
        storeId
      );

      return res.status(200).json(
        formatResponse("success", "Customer login successful", {
          accessToken,
          refreshToken,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
          },
          store: {
            id: store.id,
            store_name: store.store_name,
            domain_name: store.domain_name,
          },
        })
      );
    } catch (error) {
      console.error("❌ loginCustomerByDomain Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    } finally {
      if (authConnection) authConnection.release();
      if (storeConnection) storeConnection.release();
    }
  },
};

module.exports = authController;
