const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const redis = require("../../../shared/config/redisClient");
const pool = require("../../../database/db-config");
const formatResponse = require("../../../shared/middlewares/responseFormatter");

const userModel = require("../models/userModel");

// ✅ Correct Path to RSA Keys in `/shared/keys/`
const privateKeyPath = path.resolve(__dirname, "../../../shared/keys/private.pem");
const publicKeyPath = path.resolve(__dirname, "../../../shared/keys/public.pem");

if (!fs.existsSync(privateKeyPath) || !fs.existsSync(publicKeyPath)) {
    throw new Error("❌ RSA keys are missing in /shared/keys/");
}

// ✅ Load RSA Keys
const privateKey = fs.readFileSync(privateKeyPath, "utf8");
const publicKey = fs.readFileSync(publicKeyPath, "utf8");


const authController = {
    register: async (req, res) => {
        const { name, phone, email, password, role } = req.body;
    
        if (!name || !email || !password || !role) {
            return res.status(400).json(formatResponse("error", "All fields are required"));
        }
    
        try {
            const connection = await pool.getConnection();
            await connection.beginTransaction();

            // ✅ Hash password
            const hashedPassword = await bcrypt.hash(password, 10);

            // ✅ Owner Registration (No Store Required)
            if (role === 'owner') {
                const ownerId = await userModel.createUser(connection, name, phone, email, hashedPassword, 1, null);
                await connection.commit();
                connection.release();
                return res.status(201).json(formatResponse("success", "Owner registered successfully", { ownerId }));
            }

            // ✅ Validate Store for Non-Owner Roles
            const storeId = req.storeId;
            if (!storeId) {
                connection.release();
                return res.status(400).json(formatResponse("error", "Invalid store request"));
            }

            await connection.query(`USE ${process.env.STORE_DB_NAME}`);
            const storeExists = await userModel.checkStoreExists(storeId);
            if (!storeExists) {
                connection.release();
                return res.status(400).json(formatResponse("error", "Store does not exist"));
            }

            // ✅ Role Creation Permission Check
            await connection.query(`USE ${process.env.DB_NAME}`);
            const isValidRole = await userModel.validateUserCreation(req.user?.id, role);
            if (!isValidRole) {
                connection.release();
                return res.status(403).json(formatResponse("error", "You don't have permission to create this role"));
            }

            const userId = await userModel.createUser(connection, name, phone, email, hashedPassword, role, storeId);
            await connection.commit();
            connection.release();

            return res.status(201).json(formatResponse("success", "User registered successfully", { userId }));
        } catch (error) {
            console.error("❌ Registration Error:", error);
            return res.status(500).json(formatResponse("error", "Internal server error"));
        }
    },

    login: async (req, res) => {
        const { email, password } = req.body;
    
        try {
            const [users] = await pool.query(
                "SELECT u.*, r.name AS role FROM users u LEFT JOIN user_roles ur ON u.id = ur.user_id LEFT JOIN roles r ON ur.role_id = r.id WHERE u.email = ?",
                [email]
            );
    
            const user = users[0];
    
            if (!user || !(await bcrypt.compare(password, user.password))) {
                return res.status(401).json(formatResponse("error", "Invalid credentials"));
            }
    
            // ✅ Check if User is an Owner (Skip Store Check)
            if (user.role.toLowerCase() === 'owner') {
                const accessToken = jwt.sign({ id: user.id, role: user.role }, privateKey, {
                    algorithm: "RS256",
                    expiresIn: process.env.JWT_EXPIRY,
                });
    
                const refreshToken = jwt.sign({ id: user.id }, privateKey, {
                    algorithm: "RS256",
                    expiresIn: process.env.JWT_REFRESH_EXPIRY,
                });
    
                await redis.set(`refreshToken:${user.id}`, refreshToken, "EX", 604800);
    
                return res.status(200).json(formatResponse("success", "Owner login successful", { accessToken, refreshToken }));
            }
    
            // ✅ Non-Owner Login: Store Check Required
            const storeId = req.storeId;
            if (!storeId) {
                return res.status(400).json(formatResponse("error", "Store ID is required for non-owner roles"));
            }
    
            const [storeCheck] = await pool.query(
                "SELECT * FROM stores WHERE id = ?",
                [storeId]
            );
    
            if (!storeCheck.length) {
                return res.status(404).json(formatResponse("error", "Store not found"));
            }
    
            // Generate Tokens for Non-Owner
            const accessToken = jwt.sign({ id: user.id, role: user.role, storeId }, privateKey, {
                algorithm: "RS256",
                expiresIn: process.env.JWT_EXPIRY,
            });
    
            const refreshToken = jwt.sign({ id: user.id }, privateKey, {
                algorithm: "RS256",
                expiresIn: process.env.JWT_REFRESH_EXPIRY,
            });
    
            await redis.set(`refreshToken:${user.id}`, refreshToken, "EX", 604800);
            res.status(200).json(formatResponse("success", "Login successful", { accessToken, refreshToken }));
        } catch (error) {
            return res.status(500).json(formatResponse("error", "Login failed"));
        }
    },
    
    logout: async (req, res) => {
        try {
            const userId = req.user.id;
            await pool.query("DELETE FROM refresh_tokens WHERE user_id = ?", [userId]);

            res.status(200).json(formatResponse("success", "User logged out successfully"));
        } catch (error) {
            console.error("❌ Logout Error:", error);
            res.status(500).json(formatResponse("error", "Internal server error"));
        }
    },

    getUser: async (req, res) => {
        try {
            const userId = req.user.id;

            // Fetch user data directly using the userModel function
            const user = await userModel.findUserById(userId);
            if (!user) {
                return res.status(404).json(formatResponse("error", "User not found"));
            }

            return res.status(200).json(formatResponse("success", "User retrieved successfully", null, user));
        } catch (error) {
            console.error("❌ Get user error:", error);
            return res.status(500).json(formatResponse("error", "Error retrieving user"));
        }
    },

    refreshToken : async (req, res) => {
        const { refreshToken } = req.body;
        if (!refreshToken) {
            return res.status(401).json(formatResponse("error", "Refresh token required"));
        }
    
        try {
            const [tokens] = await poolAuth.query("SELECT * FROM refresh_tokens WHERE refresh_token = ?", [refreshToken]);
    
            if (tokens.length === 0) {
                return res.status(403).json(formatResponse("error", "Invalid refresh token"));
            }
    
            const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
            const accessToken = jwt.sign(
                { id: decoded.id, role: decoded.role, storeId: decoded.storeId },
                process.env.JWT_SECRET,
                { expiresIn: process.env.JWT_EXPIRY }
            );
    
            return res.status(200).json(formatResponse("success", "Token refreshed", { accessToken }));
        } catch (error) {
            return res.status(403).json(formatResponse("error", "Invalid refresh token"));
        }
    },

};

module.exports = authController;
