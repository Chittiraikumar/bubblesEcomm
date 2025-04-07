const pool = require("../database/db-config");

const getAllRoles = async () => {
  const [rows] = await pool.query("SELECT * FROM roles");
  return rows;
};

const getRoleById = async (id) => {
  const [rows] = await pool.query("SELECT * FROM roles WHERE id = ?", [id]);
  return rows[0];
};

const createRole = async (name) => {
  const [result] = await pool.query("INSERT INTO roles (name) VALUES (?)", [
    name,
  ]);
  return { id: result.insertId, name };
};

const updateRole = async (id, name) => {
  await pool.query("UPDATE roles SET name = ? WHERE id = ?", [name, id]);
  return getRoleById(id);
};

const deleteRole = async (id) => {
  const [result] = await pool.query("DELETE FROM roles WHERE id = ?", [id]);
  return result.affectedRows > 0;
};

module.exports = {
  getAllRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};
