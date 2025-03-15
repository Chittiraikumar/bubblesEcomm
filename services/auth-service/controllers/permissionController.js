const formatResponse = require("../../../shared/middlewares/responseFormatter");
const permissionModel = require("../models/permissionModel");
const pool = require("../../../database/db-config");


const assignPermission = async (req, res) => {
    try {
        const { creatorRole, targetRole, feature, action } = req.body;

        // ✅ Role Existence Check
        const creatorExists = await permissionModel.getUserRoles(creatorRole);
        const targetExists = await permissionModel.getUserRoles(targetRole);

        if (!creatorExists.length || !targetExists.length) {
            return res.status(404).json({ status: "error", message: "Invalid role(s) provided" });
        }

        console.log(`🔍 Assigning ${feature}:${action} from ${creatorRole} to ${targetRole}`);

        const hasPermission = await permissionModel.validateRoleAssignment(creatorRole, targetRole);

        if (!hasPermission) {
            return res.status(403).json({ status: "error", message: "Permission denied! You cannot assign this role." });
        }

        const permissionId = await permissionModel.createPermission(feature, action);
        return res.status(201).json({
            status: "success",
            message: "Permission assigned successfully",
            permission_id: permissionId
        });
    } catch (error) {
        return res.status(500).json({ status: "error", message: "Error assigning permission" });
    }
};




const createPermission = async (req, res) => {
    try {
        const { feature, action } = req.body;

        if (!feature || !action) {
            return res.status(400).json(formatResponse("error", "Feature and action are required"));
        }

        const permissionId = await permissionModel.createPermission(feature, action);

        return res.status(201).json(formatResponse("success", "Permission created successfully", null, {
            permission_id: permissionId
        }));
    } catch (error) {
        return res.status(500).json(formatResponse("error", "Error creating permission"));
    }
};

// ✅ FIX: Ensure `getAllPermissions` is exported
const getAllPermissions = async (req, res) => {
    try {
        const permissions = await permissionModel.getPermissions();
        return res.status(200).json(formatResponse("success", "Permissions retrieved", null, permissions));
    } catch (error) {
        return res.status(500).json(formatResponse("error", "Error fetching permissions"));
    }
};


module.exports = { assignPermission, createPermission, getAllPermissions}; 
