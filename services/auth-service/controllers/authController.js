const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const redis = require("../../../shared/config/redisClient");
const pool = require("../../../database/db-config");
const formatResponse = require("../../../shared/middlewares/responseFormatter");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

const userModel = require("../models/userModel"); // Importing the model

const privateKey = fs.readFileSync("./keys/private.pem", "utf8");

const authController = {
    register: async (req, res) => {
        const { name, phone, email, password, role } = req.body;

        if (!name || !email || !password || !role) {
            return res.status(400).json(formatResponse("error", "All fields are required"));
        }

        try {
            const connection = await pool.getConnection();
            await connection.beginTransaction();

            // 🔒 Hash the password before inserting
            const hashedPassword = await bcrypt.hash(password, 10);

            // ✅ Owner Registration (Bypass Store Check)
            if (role === 'owner') {
                const ownerId = await userModel.createUser(
                    connection, name, phone, email, hashedPassword, 1, null
                ); // Owner role ID = 1
                await connection.commit();
                connection.release();
                return res.status(201).json(formatResponse("success", "Owner registered successfully", { ownerId }));
            }

            // 🔹 Non-Owner Roles - Validate Store from Host
            const storeId = req.storeId;
            if (!storeId) {
                connection.release();
                return res.status(400).json(formatResponse("error", "Invalid store request"));
            }

            const storeExists = await userModel.checkStoreExists(storeId);
            if (!storeExists) {
                connection.release();
                return res.status(400).json(formatResponse("error", "Store does not exist"));
            }

            // Role Creation Permission Check
            const isValidRole = await userModel.validateUserCreation(req.user?.id, role);
            if (!isValidRole) {
                connection.release();
                return res.status(403).json(formatResponse("error", "You don't have permission to create this role"));
            }

            // Check if the email is already registered
            const existingUser = await userModel.findUserByEmailAndStore(email, storeId);
            if (existingUser) {
                connection.release();
                return res.status(400).json(formatResponse("error", "User with this email already exists"));
            }

            // 🔹 Create User for Non-Owner Roles
            const userId = await userModel.createUser(
                connection, name, phone, email, hashedPassword, role, storeId
            );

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
        const storeId = req.storeId;

        try {
            const [users] = await pool.query(
                "SELECT * FROM users WHERE email = ? AND store_id = ?",
                [email, storeId]
            );
            const user = users[0];

            if (!user || !(await bcrypt.compare(password, user.password))) {
                return res.status(401).json(formatResponse("error", "Invalid credentials or incorrect store domain"));
            }

            const accessToken = jwt.sign({ id: user.id, role: user.role, storeId }, privateKey, {
                algorithm: "RS256",
                expiresIn: "15m",
            });

            const refreshToken = jwt.sign({ id: user.id }, privateKey, {
                algorithm: "RS256",
                expiresIn: "7d",
            });

            await redis.set(`refreshToken:${user.id}`, refreshToken, "EX", 604800);

            res.status(200).json(formatResponse("success", "Login successful", { accessToken, refreshToken }));
        } catch (error) {
            return res.status(500).json(formatResponse("error", "Login failed"));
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

    refreshToken: async (req, res) => {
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
    }
};

module.exports = authController;
