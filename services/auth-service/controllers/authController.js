const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const redis = require("../../../shared/config/redisClient");
const pool = require("../../../database/db-config");
const formatResponse = require("../../../shared/middlewares/responseFormatter");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

const privateKey = fs.readFileSync("./keys/private.pem", "utf8");

const authController = {
    register: async (req, res) => {
        const { name, email, password, role, store_id } = req.body;
        if (!name || !email || !password || !role) {
            return res.status(400).json(formatResponse("error", "All fields are required"));
        }

        try {
            const connection = await pool.getConnection();
            await connection.beginTransaction();

            const [roleCheck] = await connection.query("SELECT id FROM roles WHERE name = ?", [role]);
            if (roleCheck.length === 0) {
                connection.release();
                return res.status(400).json(formatResponse("error", "Invalid role"));
            }
            const roleId = roleCheck[0].id;

            let assignedStoreId = store_id;
            if (role === "owner") {
                const [store] = await connection.query(
                    "INSERT INTO stores (uuid, domain_name) VALUES (UUID(), ?)",
                    [`owner-${Date.now()}.mystore.com`]
                );
                assignedStoreId = store.insertId;
            }

            const hashedPassword = await bcrypt.hash(password, 10);
            const [result] = await connection.query(
                "INSERT INTO users (uuid, name, email, password, role_id, store_id) VALUES (UUID(), ?, ?, ?, ?, ?)",
                [name, email, hashedPassword, roleId, assignedStoreId]
            );
            const userId = result.insertId;

            await connection.commit();
            connection.release();

            res.status(201).json(formatResponse("success", "User registered successfully", { userId, storeId: assignedStoreId }));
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

module.exports = authController;


