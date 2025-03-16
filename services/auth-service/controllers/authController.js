const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");

const redis = require("../../../shared/config/redisClient");
const pool = require("../../../database/db-config");
const userModel = require("../models/userModel");

const { formatResponse, handleDatabaseError, handleValidationError } = require("../../../shared/middlewares/responseFormatter");

// Load RSA keys for JWT
const privateKeyPath = path.resolve(__dirname, "../../../shared/keys/private.pem");
const publicKeyPath = path.resolve(__dirname, "../../../shared/keys/public.pem");

if (!fs.existsSync(privateKeyPath) || !fs.existsSync(publicKeyPath)) {
    throw new Error("❌ RSA keys are missing in /shared/keys/");
}

const privateKey = fs.readFileSync(privateKeyPath, "utf8");
const publicKey = fs.readFileSync(publicKeyPath, "utf8");

/**
 * ✅ Helper to generate JWT tokens
 */
const generateTokens = async (userId, role, storeId = null) => {
    const accessToken = jwt.sign({ id: userId, role, storeId }, privateKey, {
        algorithm: "RS256",
        expiresIn: process.env.JWT_EXPIRY
    });

    const refreshToken = jwt.sign({ id: userId }, privateKey, {
        algorithm: "RS256",
        expiresIn: process.env.JWT_REFRESH_EXPIRY
    });

    await redis.set(`refreshToken:${userId}`, refreshToken, "EX", 604800);

    return { accessToken, refreshToken };
};

/**
 * ✅ Helper to check if user is owner
 */
const ownerCheck = async (userId) => {
    const ownerCheck = await userModel.isOwnerById(userId);

    if (!ownerCheck.success) {
        return { success: false, message: ownerCheck.message || "Unable to verify owner status" };
    }

    if (!ownerCheck.isOwner) {
        return { success: false, message: "Access denied. Only owners are allowed to perform this action." };
    }

    return { success: true };
};

const authController = {

    /**
     * ✅ Register a new user (Owner or Non-Owner)
     */
    register: async (req, res) => {
        const { name, phone, email, password, role } = req.body;

        // ✅ Basic Validation
        const missingFields = {};
        if (!name) missingFields.name = "Name is required.";
        if (!phone) missingFields.phone = "Phone number is required.";
        if (!email) missingFields.email = "Email is required.";
        if (!password) missingFields.password = "Password is required.";
        if (!role) missingFields.role = "Role is required.";

        if (Object.keys(missingFields).length > 0) {
            return res.status(400).json(handleValidationError(missingFields));
        }

        let connection;
        try {
            connection = await pool.getConnection();
            await connection.beginTransaction();

            const hashedPassword = await bcrypt.hash(password, 10);

            /**
             * ✅ Registering OWNER
             */
            if (role.toLowerCase() === 'owner') {
                const userCode = `OWNER_${Date.now()}`;

                const ownerResult = await userModel.createUser(
                    connection,
                    name,
                    phone,
                    email,
                    hashedPassword,
                    role,
                    null,
                    userCode
                );

                if (!ownerResult.success) {
                    connection.release();
                    return res.status(400).json(formatResponse("error", ownerResult.message));
                }

                await connection.commit();
                connection.release();

                return res.status(201).json(formatResponse("success", "Owner registered successfully", {
                    userId: ownerResult.userId,
                    userCode
                }));
            }

            /**
             * ✅ Registering NON-OWNER (Admin, Manager, Employee, Customer)
             */
            const storeIdFromToken = req.user?.storeId;
            if (!storeIdFromToken) {
                connection.release();
                return res.status(400).json(formatResponse("error", "Store ID missing in token"));
            }

            // ✅ Validate store existence and get prefix/suffix
            await connection.query(`USE ${process.env.STORE_DB_NAME}`);
            const [storeRows] = await connection.query(
                `SELECT id, store_prefix, store_suffix FROM stores WHERE id = ?`,
                [storeIdFromToken]
            );

            if (!storeRows.length) {
                connection.release();
                return res.status(400).json(formatResponse("error", "Invalid store request"));
            }

            const { store_prefix, store_suffix } = storeRows[0];

            // ✅ Validate user access to store (owner/admin creating users)
            await connection.query(`USE ${process.env.AUTH_DB_NAME}`);
            const [storeAccess] = await connection.query(
                `SELECT * FROM user_stores WHERE user_id = ? AND store_id = ?`,
                [req.user.id, storeIdFromToken]
            );

            if (!storeAccess.length) {
                connection.release();
                return res.status(403).json(formatResponse("error", "You do not have permission to create users for this store"));
            }

            // ✅ Validate role creation permissions
            const isValidRole = await userModel.validateUserCreation(req.user.id, role);
            if (!isValidRole) {
                connection.release();
                return res.status(403).json(formatResponse("error", "You don't have permission to create this role"));
            }

            // ✅ Generate user_code using prefix/suffix
            const userCode = await userModel.generateUserCode(store_prefix, store_suffix, storeIdFromToken);

            // ✅ Create user
            const userResult = await userModel.createUser(
                connection,
                name,
                phone,
                email,
                hashedPassword,
                role,
                storeIdFromToken,
                userCode
            );

            if (!userResult.success) {
                connection.release();
                return res.status(400).json(formatResponse("error", userResult.message));
            }

            await connection.commit();
            connection.release();

            return res.status(201).json(formatResponse("success", "User registered successfully", {
                userId: userResult.userId,
                userCode
            }));

        } catch (error) {
            if (connection) await connection.rollback();
            if (connection) connection.release();
            console.error("❌ Registration Error:", error);
            return res.status(500).json(handleDatabaseError(error));
        }
    },

    /**
     * ✅ Login (Owner & Non-Owner)
     */
    login: async (req, res) => {
        const { email, password } = req.body;

        let connection;
        try {
            const user = await userModel.findUserByEmail(email);

            if (!user || !(await bcrypt.compare(password, user.password))) {
                return res.status(401).json(formatResponse("error", "Invalid credentials"));
            }

            connection = await pool.getConnection();

            /**
             * ✅ Owner Login
             */
            if (user.role.toLowerCase() === 'owner') {
                const [ownerStores] = await connection.query(
                    `SELECT us.store_id, s.store_name, s.email, s.phone, s.domain_name, s.location, s.address
                     FROM user_stores us
                     JOIN pm2_bubbles_ecomm_store_db.stores s ON us.store_id = s.id
                     WHERE us.user_id = ?`,
                    [user.id]
                );

                let responsePayload = {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role
                };

                // If owner has stores, require domain to pick one store
                if (ownerStores.length > 0) {
                    const domain = req.headers.host;
                    if (!domain) {
                        connection.release();
                        return res.status(400).json(formatResponse("error", "Host header is required to identify the store"));
                    }

                    const store = ownerStores.find(s => s.domain_name === domain);
                    if (!store) {
                        connection.release();
                        return res.status(404).json(formatResponse("error", "Store not found for the given host"));
                    }

                    const { accessToken, refreshToken } = await generateTokens(user.id, user.role, store.store_id);

                    connection.release();

                    return res.status(200).json(formatResponse("success", "Owner login successful with store", {
                        accessToken,
                        refreshToken,
                        user: responsePayload,
                        store: {
                            id: store.store_id,
                            store_name: store.store_name,
                            email: store.email,
                            phone: store.phone,
                            domain_name: store.domain_name,
                            location: store.location,
                            address: store.address
                        }
                    }));
                }

                // Owner without store
                const { accessToken, refreshToken } = await generateTokens(user.id, user.role);

                connection.release();

                return res.status(200).json(formatResponse("success", "Owner login successful", {
                    accessToken,
                    refreshToken,
                    user: responsePayload
                }));
            }

            /**
             * ✅ Non-Owner Login
             */
            const [userStores] = await connection.query(
                `SELECT us.store_id, s.store_name, s.email, s.phone, s.domain_name, s.location, s.address
                 FROM user_stores us
                 JOIN pm2_bubbles_ecomm_store_db.stores s ON us.store_id = s.id
                 WHERE us.user_id = ?`,
                [user.id]
            );

            if (!userStores.length) {
                connection.release();
                return res.status(403).json(formatResponse("error", "User is not assigned to any store"));
            }

            const domain = req.headers.host;
            let store = userStores[0];

            if (domain) {
                const matchedStore = userStores.find(s => s.domain_name === domain);
                if (!matchedStore) {
                    connection.release();
                    return res.status(404).json(formatResponse("error", "Store not found for the given host"));
                }
                store = matchedStore;
            }

            const { accessToken, refreshToken } = await generateTokens(user.id, user.role, store.store_id);

            connection.release();

            return res.status(200).json(formatResponse("success", "Login successful", {
                accessToken,
                refreshToken,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role
                },
                store: {
                    id: store.store_id,
                    store_name: store.store_name,
                    email: store.email,
                    phone: store.phone,
                    domain_name: store.domain_name,
                    location: store.location,
                    address: store.address
                }
            }));

        } catch (error) {
            if (connection) connection.release();
            console.error("❌ Login Error:", error);
            return res.status(500).json(handleDatabaseError(error));
        }
    },

    /**
     * ✅ Logout a user
     */
    logout: async (req, res) => {
        try {
            const userId = req.user.id;
            await redis.del(`refreshToken:${userId}`);
            return res.status(200).json(formatResponse("success", "User logged out successfully"));
        } catch (error) {
            console.error("❌ Logout Error:", error);
            return res.status(500).json(handleDatabaseError(error));
        }
    },

    /**
     * ✅ Get user details
     */
    getUser: async (req, res) => {
        try {
            const userId = req.user.id;
            const user = await userModel.findUserById(userId);

            if (!user) {
                return res.status(404).json(formatResponse("error", "User not found"));
            }

            return res.status(200).json(formatResponse("success", "User retrieved successfully", user));
        } catch (error) {
            console.error("❌ Get User Error:", error);
            return res.status(500).json(handleDatabaseError(error));
        }
    }
};

module.exports = authController;
