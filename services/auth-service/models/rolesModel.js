const authPool = require("../../../shared/database/auth-db-config");

const getAllRoles = async () => {
  const connection = await authPool.getConnection();
  try {
    const [rows] = await connection.query("SELECT * FROM roles");
    return rows;
  } finally {
    connection.release();
  }
};

const getRoleById = async (id) => {
  const connection = await authPool.getConnection();
  try {
    const [rows] = await connection.query("SELECT * FROM roles WHERE id = ?", [
      id,
    ]);
    return rows[0];
  } finally {
    connection.release();
  }
};

const createRole = async (name) => {
  const connection = await authPool.getConnection();
  try {
    const [result] = await connection.query(
      "INSERT INTO roles (name) VALUES (?)",
      [name]
    );
    return { id: result.insertId, name };
  } finally {
    connection.release();
  }
};

const updateRole = async (id, name) => {
  const connection = await authPool.getConnection();
  try {
    await connection.query("UPDATE roles SET name = ? WHERE id = ?", [
      name,
      id,
    ]);
    return getRoleById(id);
  } finally {
    connection.release();
  }
};

const deleteRole = async (id) => {
  const connection = await authPool.getConnection();
  try {
    const [result] = await connection.query("DELETE FROM roles WHERE id = ?", [
      id,
    ]);
    return result.affectedRows > 0;
  } finally {
    connection.release();
  }
};

module.exports = {
  getAllRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};
