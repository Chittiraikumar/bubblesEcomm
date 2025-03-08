const pool = require("../../../database/db-config");

// Create User and Assign Role
exports.createUser = async (name, phone, email, hashedPassword, roleId, storeId) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // Insert into users table
        const [result] = await connection.query(
            "INSERT INTO users (uuid, name, phone, email, password, store_id) VALUES (UUID(), ?, ?, ?, ?, ?)",
            [name, phone, email, hashedPassword, storeId || null]
        );

        const userId = result.insertId;

        // Assign Role in user_roles table
        await connection.query(
            "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
            [userId, roleId]
        );

        await connection.commit();
        return userId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

// Check if Store Exists (For Admin, Manager, Employee, Customer)
exports.checkStoreExists = async (storeId) => {
    const [store] = await pool.query("SELECT id FROM stores WHERE id = ?", [storeId]);
    return store.length > 0;
};

// Validate User Role Creation Based on Permissions
exports.validateUserCreation = async (requestingUserId, newRoleId) => {
    if (!requestingUserId) return newRoleId === 1; // Only Owner can self-register

    const [permissions] = await pool.query(
        "SELECT role_id FROM user_permissions WHERE user_id = ? AND can_create = ?",
        [requestingUserId, newRoleId]
    );

    return permissions.length > 0;
};

// Find User by Email and Store (With Role)
exports.findUserByEmailAndStore = async (email, storeId) => {
    const [users] = await pool.query(
        `SELECT u.id, u.name, u.email, u.password, r.name AS role, u.store_id
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        WHERE u.email = ? AND u.store_id = ? AND u.is_deleted = FALSE`,
        [email, storeId]
    );
    return users[0];
};

// Find User by ID (With Role)
exports.findUserById = async (userId) => {
    const [users] = await pool.query(
        `SELECT u.id, u.uuid, u.name, u.email, r.name AS role, u.store_id
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        WHERE u.id = ?`,
        [userId]
    );
    return users[0];
};
