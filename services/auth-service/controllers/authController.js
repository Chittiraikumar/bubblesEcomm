const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const formatResponse = require("../../../shared/middlewares/responseFormatter");
const userModel = require("../models/userModel");
const permissionModel = require("../models/permissionModel");
const pool = require("../../../database/db-config");

exports.register = async (req, res, next) => {
    const connection = await pool.getConnection(); // Start transaction
    try {
        const { name, phone, email, password, role } = req.body;
        let storeId = req.storeId; // ✅ Store ID (if applicable)

        // ✅ If registering an Owner, storeId should be NULL
        if (role === "owner") {
            storeId = null; 
        } else if (!storeId) {
            return res.status(400).json(formatResponse("error", "Store not found for this domain"));
        }

        // ✅ Only check permissions if NOT an owner
        if (role !== "owner") {
            const creatorRole = req.user.role; // Who is creating this user?
            const hasPermission = await permissionModel.checkRolePermission(creatorRole, role);

            if (!hasPermission) {
                return res.status(403).json(formatResponse("error", "Permission denied"));
            }
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Use transaction to prevent auto-increment issues
        await connection.beginTransaction();
        const userId = await userModel.createUser(connection, name, phone, email, hashedPassword, role, storeId);
        await connection.commit();

        return res.status(201).json(formatResponse("success", "User registered successfully", null, { userId }));
    } catch (error) {
        await connection.rollback(); // Rollback on failure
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
