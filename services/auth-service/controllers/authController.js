const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const pool = require("../database/db-config");
const redis = require("../../../shared/config/redisClient");
const userModel = require("../models/userModel");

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

  await redis.set(`refreshToken:${userId}`, refreshToken, "EX", 604800);
  return { accessToken, refreshToken };
};

const authController = {
  /** ✅ Register (Owner or Non-Owner) */
  register: async (req, res) => {
    const { name, phone, email, password, role } = req.body;
    const missingFields = userModel.validateRequiredFields({
      name,
      phone,
      email,
      password,
      role,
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
        storeId: req.user?.storeId,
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

  /** ✅ Login */
  login: async (req, res) => {
    const { email, password } = req.body;
    const url = req.headers.origin?.toLowerCase();

    let origin = null;

    if (url) {
      try {
        // Ensure the URL has a protocol
        const fixedUrl = /^https?:\/\//.test(url) ? url : `http://${url}`;

        const parsedUrl = new URL(fixedUrl);
        let hostname = parsedUrl.hostname;

        // Remove "www." if present
        if (hostname.startsWith("www.")) {
          hostname = hostname.slice(4);
        }

        origin = hostname;
      } catch (err) {
        console.error("Invalid origin URL:", err.message);
      }
    }

    let connection;

    try {
      const user = await userModel.findUserByEmail(email);

      if (!user || !(await bcrypt.compare(password, user.password))) {
        return res
          .status(401)
          .json(formatResponse("error", "Invalid credentials"));
      }

      connection = await pool.getConnection();

      // ✅ Owner Login
      if (user.role.toLowerCase() === "owner") {
        const [ownerStores] = await connection.query(
          `
    SELECT us.store_id, s.store_name, s.domain_name
    FROM user_stores us
    JOIN ${process.env.STORE_DB_NAME}.stores s ON us.store_id = s.id
    WHERE us.user_id = ? AND s.domain_name = ?
  `,
          [user.id, origin] // 👈 use the host directly here
        );

        let store = null; // Default to null if no store is assigned
        let storeId = null;

        if (ownerStores.length > 0) {
          const domain = req.headers.origin?.toLowerCase();

          // Default to first store
          store = ownerStores[0];

          // If domain matches a store, pick it
          if (domain) {
            const matchedStore = ownerStores.find(
              (s) => s.domain_name.toLowerCase() === domain
            );
            if (matchedStore) {
              store = matchedStore;
            }
          }

          storeId = store.store_id;
        }

        const { accessToken, refreshToken } = await generateTokens(
          user.id,
          user.role,
          storeId
        );

        connection.release();

        return res.status(200).json(
          formatResponse("success", "Owner login successful", {
            accessToken,
            refreshToken,
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role,
            },
            store, // null if no stores exist yet
          })
        );
      }

      // ✅ Non-Owner Login (Admin, Manager, Employee, Customer)
      const [userStores] = await connection.query(
        `
            SELECT us.store_id, s.store_name, s.domain_name
            FROM user_stores us
            JOIN ${process.env.STORE_DB_NAME}.stores s ON us.store_id = s.id
            WHERE us.user_id = ?
        `,
        [user.id]
      );

      if (!userStores.length) {
        connection.release();
        return res
          .status(403)
          .json(formatResponse("error", "User is not assigned to any store"));
      }

      const domain = req.headers.origin?.toLowerCase();
      let store = userStores[0];

      if (domain) {
        const matchedStore = userStores.find(
          (s) => s.domain_name.toLowerCase() === domain
        );
        if (matchedStore) {
          store = matchedStore;
        } else {
          connection.release();
          return res
            .status(404)
            .json(
              formatResponse("error", "Store not found for the given domain")
            );
        }
      }

      const { accessToken, refreshToken } = await generateTokens(
        user.id,
        user.role,
        store.store_id
      );

      connection.release();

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
      if (connection) connection.release();
      console.error("❌ Login Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Logout */
  logout: async (req, res) => {
    try {
      await redis.del(`refreshToken:${req.user.id}`);
      return res
        .status(200)
        .json(formatResponse("success", "User logged out successfully"));
    } catch (error) {
      console.error("❌ Logout Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Get User Info */
  getUser: async (req, res) => {
    try {
      const user = await userModel.findUserById(req.user.id);
      if (!user) {
        return res.status(404).json(formatResponse("error", "User not found"));
      }
      return res
        .status(200)
        .json(formatResponse("success", "User retrieved successfully", user));
    } catch (error) {
      console.error("❌ Get User Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Customer Self-Register by Domain */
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

  /** ✅ Customer Login by Domain */
  loginCustomerByDomain: async (req, res) => {
    const { email, password } = req.body;
    const domain = req.headers.origin?.toLowerCase();

    let connection;
    try {
      connection = await pool.getConnection();

      // 1. Get store by domain
      await connection.query(`USE ${process.env.STORE_DB_NAME}`);
      const [storeRows] = await connection.query(
        `
                SELECT id, store_name, domain_name
                FROM stores
                WHERE LOWER(domain_name) = ? AND is_deleted = FALSE
            `,
        [domain]
      );

      if (!storeRows.length) {
        connection.release();
        return res
          .status(404)
          .json(formatResponse("error", "Store not found for this domain"));
      }

      const store = storeRows[0];
      const storeId = store.id;

      // 2. Switch to AUTH DB
      await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

      // 3. Find user
      const [userRows] = await connection.query(
        `
                SELECT u.id, u.name, u.email, u.password, r.name AS role
                FROM users u
                JOIN user_roles ur ON u.id = ur.user_id
                JOIN roles r ON ur.role_id = r.id
                WHERE u.email = ?
            `,
        [email]
      );

      if (!userRows.length) {
        connection.release();
        return res
          .status(404)
          .json(formatResponse("error", "Invalid email or password"));
      }

      const user = userRows[0];

      // 4. Validate customer role
      if (user.role.toLowerCase() !== "customer") {
        connection.release();
        return res
          .status(403)
          .json(
            formatResponse("error", "Only customers can login from this route")
          );
      }

      // 5. Validate password
      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        connection.release();
        return res
          .status(401)
          .json(formatResponse("error", "Invalid email or password"));
      }

      // 6. Generate JWT tokens ✅
      const { accessToken, refreshToken } = await generateTokens(
        user.id,
        user.role,
        storeId
      );

      connection.release();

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
      if (connection) connection.release();
      console.error("❌ loginCustomerByDomain Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },
  /** ✅ Get All Users for Current Store */
  getUsersByStore: async (req, res) => {
    const storeId = req.user?.storeId;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID is missing in the token"));
    }

    let connection;
    try {
      connection = await pool.getConnection();

      await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

      const [users] = await connection.query(
        `
      SELECT u.id, u.name, u.email, u.phone, r.name AS role
      FROM users u
      JOIN user_roles ur ON u.id = ur.user_id
      JOIN roles r ON ur.role_id = r.id
      JOIN user_stores us ON u.id = us.user_id
      WHERE us.store_id = ?;
      `,
        [storeId]
      );

      connection.release();

      return res
        .status(200)
        .json(formatResponse("success", "Users fetched successfully", users));
    } catch (error) {
      if (connection) connection.release();
      console.error("❌ getUsersByStore Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },
};

module.exports = authController;
