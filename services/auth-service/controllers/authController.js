const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const redis = require("../../../shared/config/redisClient");
const pool = require("../../../database/db-config");
const { formatResponse, handleDatabaseError, handleValidationError } = require("../../../shared/middlewares/responseFormatter");

const userModel = require("../models/userModel");

const privateKeyPath = path.resolve(__dirname, "../../../shared/keys/private.pem");
const publicKeyPath = path.resolve(__dirname, "../../../shared/keys/public.pem");

if (!fs.existsSync(privateKeyPath) || !fs.existsSync(publicKeyPath)) {
    throw new Error("❌ RSA keys are missing in /shared/keys/");
}

const privateKey = fs.readFileSync(privateKeyPath, "utf8");
const publicKey = fs.readFileSync(publicKeyPath, "utf8");

const authController = {
   
    register: async (req, res) => {
        const { name, phone, email, password, role } = req.body;

        // ✅ Input Validation
        const missingFields = {};
        if (!name) missingFields.name = "Name is required.";
        if (!phone) missingFields.phone = "Phone number is required.";
        if (!email) missingFields.email = "Email is required.";
        if (!password) missingFields.password = "Password is required.";
        if (!role) missingFields.role = "Role is required.";

        if (Object.keys(missingFields).length > 0) {
            return res.status(400).json(handleValidationError(missingFields));
        }

        try {
            const connection = await pool.getConnection();
            await connection.beginTransaction();

            const hashedPassword = await bcrypt.hash(password, 10);

            if (role === 'owner') {
                const ownerId = await userModel.createUser(connection, name, phone, email, hashedPassword, 1, null);
                await connection.commit();
                connection.release();
                return res.status(201).json(formatResponse("success", "Owner registered successfully", { ownerId }));
            }

            const storeId = req.storeId;
            if (!storeId) {
                connection.release();
                return res.status(400).json(formatResponse("error", "Invalid store request"));
            }

            await connection.query(`USE ${process.env.STORE_DB_NAME}`);
            const storeExists = await userModel.checkStoreExists(storeId);
            if (req.body.role !== "owner") {
                const storeExists = await userModel.checkStoreExists(req.body.storeId);
                if (!storeExists) {
                    return res.status(400).json(formatResponse("error", "Invalid store request"));
                }
            }
            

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
            return res.status(500).json(handleDatabaseError(error));
        }
    },

    login: async (req, res) => {
        const { email, password } = req.body;
    
        try {
            const user = await userModel.findUserByEmail(email);
    
            if (!user || !(await bcrypt.compare(password, user.password))) {
                return res.status(401).json(formatResponse("error", "Invalid credentials"));
            }
    
            let storeDetails = null;
    
            // ✅ Owner Login (No Store Check)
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
    
                return res.status(200).json(formatResponse("success", "Owner login successful", {
                    accessToken,
                    refreshToken,
                    user: {
                        name: user.name,
                        email: user.email,
                        phone: user.phone,
                        role: user.role,
                    }
                }));
            }
    
            // ✅ Non-Owner Login (Store Check Required)
            const storeId = req.storeId;
            if (!storeId) {
                return res.status(400).json(formatResponse("error", "Store ID is required for non-owner roles"));
            }
    
            storeDetails = await storeModel.getStoreById(storeId);
    
            if (!storeDetails) {
                return res.status(404).json(formatResponse("error", "Store not found"));
            }
    
            // ✅ Generate Tokens for Non-Owner
            const accessToken = jwt.sign({ id: user.id, role: user.role, storeId }, privateKey, {
                algorithm: "RS256",
                expiresIn: process.env.JWT_EXPIRY,
            });
    
            const refreshToken = jwt.sign({ id: user.id }, privateKey, {
                algorithm: "RS256",
                expiresIn: process.env.JWT_REFRESH_EXPIRY,
            });
    
            await redis.set(`refreshToken:${user.id}`, refreshToken, "EX", 604800);
    
            return res.status(200).json(formatResponse("success", "Login successful", {
                accessToken,
                refreshToken,
                user: {
                    name: user.name,
                    email: user.email,
                    phone: user.phone,
                    role: user.role,
                },
                store: storeDetails
            }));
        } catch (error) {
            console.error("❌ Login Error:", error);
            return res.status(500).json(formatResponse("error", "Login failed", null, { error: error.message }));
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
            const user = await userModel.findUserById(userId);
            if (!user) {
                return res.status(404).json(formatResponse("error", "User not found"));
            }

            return res.status(200).json(formatResponse("success", "User retrieved successfully", user));
        } catch (error) {
            console.error("❌ Get user error:", error);
            return res.status(500).json(formatResponse("error", "Error retrieving user"));
        }
    },
};

module.exports = authController;
