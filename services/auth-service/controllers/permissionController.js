const formatResponse = require("../../../shared/middlewares/responseFormatter");
const permissionModel = require("../models/permissionModel");

/**
 *  API to manually assign permissions.
 */
const assignPermission = async (req, res) => {  
    try {
        const { creatorRole, targetRole } = req.body;

        if (!creatorRole || !targetRole) {
            return res.status(400).json(formatResponse("error", "Missing required fields"));
        }

        await permissionModel.assignUserPermission(creatorRole, targetRole);

        return res.status(201).json(formatResponse("success", "Permission assigned successfully"));
    } catch (error) {
        console.error("Error assigning permission:", error);
        return res.status(500).json(formatResponse("error", "Internal server error"));
    }
};


module.exports = { assignPermission }; 
