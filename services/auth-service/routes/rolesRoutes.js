const express = require("express");
const router = express.Router();
const rolesController = require("../controllers/rolesController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");

router.get("/", verifyToken, rolesController.getAllRoles);
router.get("/:id", verifyToken, rolesController.getRoleById);
router.post("/", verifyToken, rolesController.createRole);
router.put("/:id", verifyToken, rolesController.updateRole);
router.delete("/:id", verifyToken, rolesController.deleteRole);

module.exports = router;
