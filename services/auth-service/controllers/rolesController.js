const rolesModel = require("../models/rolesModel");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

const getAllRoles = async (req, res, next) => {
  try {
    const roles = await rolesModel.getAllRoles();
    res.json(formatResponse("success", "Roles fetched successfully", roles));
  } catch (error) {
    next(error);
  }
};

const getRoleById = async (req, res, next) => {
  try {
    const role = await rolesModel.getRoleById(req.params.id);
    if (!role) {
      return res.status(404).json(formatResponse("error", "Role not found"));
    }
    res.json(formatResponse("success", "Role fetched successfully", role));
  } catch (error) {
    next(error);
  }
};

const createRole = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res
        .status(400)
        .json(formatResponse("error", "Role name is required"));
    }
    const role = await rolesModel.createRole(name);
    res
      .status(201)
      .json(formatResponse("success", "Role created successfully", role));
  } catch (error) {
    next(error);
  }
};

const updateRole = async (req, res, next) => {
  try {
    const { name } = req.body;
    const { id } = req.params;

    const existing = await rolesModel.getRoleById(id);
    if (!existing) {
      return res.status(404).json(formatResponse("error", "Role not found"));
    }

    const updated = await rolesModel.updateRole(id, name);
    res.json(formatResponse("success", "Role updated successfully", updated));
  } catch (error) {
    next(error);
  }
};

const deleteRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await rolesModel.deleteRole(id);
    if (!deleted) {
      return res
        .status(404)
        .json(formatResponse("error", "Role not found or already deleted"));
    }
    res.json(formatResponse("success", "Role deleted successfully"));
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};
