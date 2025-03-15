const formatResponse = require("../../../shared/middlewares/responseFormatter");
const permissionModel = require("../models/permissionModel");
const pool = require("../../../database/db-config");

const assignPermission = async (req, res) => {
    try {
        const { creatorRole, targetRole, feature, action } = req.body;

        // ✅ Validation for Required Fields
        const missingFields = {};
        if (!creatorRole) missingFields.creatorRole = "Creator role is required.";
        if (!targetRole) missingFields.targetRole = "Target role is required.";
        if (!feature) missingFields.feature = "Feature is required.";
        if (!action) missingFields.action = "Action is required.";

        if (Object.keys(missingFields).length > 0) {
            return res.status(400).json(formatResponse("error", "Validation failed", missingFields));
        }

        // ✅ Role Existence Check
        const creatorExists = await permissionModel.getUserRoles(creatorRole);
        const targetExists = await permissionModel.getUserRoles(targetRole);

        if (!creatorExists.length || !targetExists.length) {
            return res.status(404).json(formatResponse("error", "Invalid role(s) provided"));
        }

        console.log(`🔍 Assigning ${feature}:${action} from ${creatorRole} to ${targetRole}`);

        // ✅ Permission Check
        const hasPermission = await permissionModel.validateRoleAssignment(creatorRole, targetRole);
        if (!hasPermission) {
            return res.status(403).json(formatResponse("error", "Permission denied! You cannot assign this role."));
        }

        const permissionId = await permissionModel.createPermission(feature, action);
        return res.status(201).json(formatResponse("success", "Permission assigned successfully", { permissionId }));
    } catch (error) {
        console.error("❌ Assign Permission Error:", error);
        return res.status(500).json(formatResponse("error", "Error assigning permission"));
    }
};

const createPermission = async (req, res) => {
    try {
        const { feature, action } = req.body;

        // ✅ Input Validation
        const missingFields = {};
        if (!feature) missingFields.feature = "Feature is required.";
        if (!action) missingFields.action = "Action is required.";

        if (Object.keys(missingFields).length > 0) {
            return res.status(400).json(formatResponse("error", "Validation failed", missingFields));
        }

        const permissionId = await permissionModel.createPermission(feature, action);

        return res.status(201).json(formatResponse("success", "Permission created successfully", { permissionId }));
    } catch (error) {
        console.error("❌ Create Permission Error:", error);
        return res.status(500).json(formatResponse("error", "Error creating permission"));
    }
};

const getAllPermissions = async (req, res) => {
    try {
        const permissions = await permissionModel.getPermissions();

        if (!permissions.length) {
            return res.status(404).json(formatResponse("error", "No permissions found"));
        }

        return res.status(200).json(formatResponse("success", "Permissions retrieved successfully", permissions));
    } catch (error) {
        console.error("❌ Get All Permissions Error:", error);
        return res.status(500).json(formatResponse("error", "Error fetching permissions"));
    }
};

module.exports = { assignPermission, createPermission, getAllPermissions };
