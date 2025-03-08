const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const formatResponse = require("../../../shared/middlewares/responseFormatter");
const userModel = require("../models/userModel");
const permissionModel = require("../models/permissionModel");
const pool = require("../../../database/db-config");
const validator = require("validator");

exports.register = async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
        const { name, phone, email, password, role } = req.body;
        let storeId = req.storeId;

        // ✅ Check if role exists in DB
        const [roleCheck] = await connection.query("SELECT id FROM roles WHERE name = ?", [role]);
        if (roleCheck.length === 0) {
            return res.status(400).json(formatResponse("error", "Invalid role provided"));
        }
        const roleId = Number(roleCheck[0].id);
        console.log("🟢 Role ID Retrieved:", roleId);

        // ✅ Special Handling for Owner
        if (role === "owner") {
            const [existingOwners] = await connection.query(`
                SELECT u.id FROM users u 
                JOIN user_roles ur ON u.id = ur.user_id
                JOIN roles r ON ur.role_id = r.id
                WHERE r.name = 'owner'
            `);

            if (existingOwners.length > 0) {
                return res.status(403).json(formatResponse("error", "Only one owner can exist."));
            }
            storeId = null; // Owner doesn't need a store
        } else if (!storeId) {
            return res.status(400).json(formatResponse("error", "Store not found for this domain"));
        }

        // ✅ Enforce Role-Based Creation for Non-Owner Users
        if (req.user && req.user.role !== "owner") {
            const creatorRole = req.user.role;
            const hasPermission = await permissionModel.validateRoleAssignment(creatorRole, role);
            if (!hasPermission) {
                return res.status(403).json(formatResponse("error", `You are not allowed to create a ${role}`));
            }
        }

        // ✅ Prevent Duplicate Email or Phone
        const [existingUsers] = await connection.query("SELECT id FROM users WHERE phone = ? OR email = ?", [phone, email]);
        if (existingUsers.length > 0) {
            return res.status(400).json(formatResponse("error", "User with this phone or email already exists."));
        }

        // ✅ Hash Password & Insert into DB
        const hashedPassword = await bcrypt.hash(password, 10);

        await connection.beginTransaction();
        const userId = await userModel.createUser(connection, name, phone, email, hashedPassword, roleId, storeId);
        await connection.commit();

        return res.status(201).json(formatResponse("success", "User registered successfully", null, { userId }));
    } catch (error) {
        await connection.rollback();
        console.error("❌ Registration error:", error);
        return res.status(500).json(formatResponse("error", "Internal server error"));
    } finally {
        connection.release();
    }
};


exports.login = async (req, res, next) => {
    try {
        const { email, password } = req.body;
        const storeId = req.storeId;

        const user = await userModel.findUserByEmailAndStore(email, storeId);
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json(formatResponse("error", "Invalid credentials"));
        }

        // Generate Access & Refresh Tokens
        const accessToken = jwt.sign(
            { id: user.id, role: user.role, storeId: user.store_id },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRY}
        );

        const refreshToken = jwt.sign(
            { id: user.id },
            process.env.JWT_REFRESH_SECRET,
            { expiresIn: process.env.JWT_REFRESH_EXPIRY}
        );

        return res.status(200).json(
            formatResponse("success", "Login successful", null, {
                accessToken,
                refreshToken,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    storeId: user.store_id
                }
            })
        );
    } catch (error) {
        console.error("❌ Login error:", error);
        return res.status(500).json(formatResponse("error", "Internal server error"));
    }
};

exports.getUser = async (req, res, next) => {
    try {
        const userId = req.user.id;

        const user = await userModel.findUserById(userId);
        if (!user) {
            return res.status(404).json(formatResponse("error", "User not found"));
        }

        return res.status(200).json(formatResponse("success", "User retrieved successfully", null, user));
    } catch (error) {
        console.error("❌ Get user error:", error);
        return res.status(500).json(formatResponse("error", "Error retrieving user"));
    }
};


exports.refreshToken = async (req, res) => {
    const { refreshToken } = req.body;
    if (!refreshToken) {
        return res.status(401).json(formatResponse("error", "Refresh token required"));
    }

    try {
        const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
        const accessToken = jwt.sign(
            { id: decoded.id, role: decoded.role, storeId: decoded.storeId },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRY }
        );

        return res.status(200).json(formatResponse("success", "Token refreshed", null, { accessToken }));
    } catch (error) {
        return res.status(403).json(formatResponse("error", "Invalid refresh token"));
    }
};
