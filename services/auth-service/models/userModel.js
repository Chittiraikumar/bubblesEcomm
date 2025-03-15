const pool = require("../../../database/db-config");

// Create a new user and assign a role
const createUser = async (connection, name, phone, email, hashedPassword, roleId, storeId) => {
    try {
        // ✅ Start Transaction
        await connection.beginTransaction();

        // ✅ Enhanced Duplicate Check for Both Email & Phone
        const [existingUser] = await connection.query(
            "SELECT email, phone FROM users WHERE email = ? OR phone = ?",
            [email, phone]
        );

        if (existingUser.length) {
            await connection.rollback();  // Rollback on duplicate entry

            // Dynamic duplicate error message
            const duplicateFields = [];
            if (existingUser[0].email === email) duplicateFields.push("email");
            if (existingUser[0].phone === phone) duplicateFields.push("phone");

            const errorMessage = `User with this ${duplicateFields.join(" and ")} already exists.`;
            return { success: false, message: errorMessage };
        }

        // ✅ Insert New User
        const [result] = await connection.query(
            "INSERT INTO users (uuid, name, phone, email, password, store_id) VALUES (UUID(), ?, ?, ?, ?, ?)",
            [name, phone, email, hashedPassword, storeId || null]
        );

        const userId = result.insertId;

        // ✅ Assign Role in `user_roles` Table
        await connection.query(
            "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
            [userId, roleId]
        );

        // ✅ Auto-Increment Reset Logic for MySQL (Optional but safer)
        const [maxIdResult] = await connection.query(`SELECT MAX(id) AS maxId FROM users`);
        const maxId = maxIdResult[0]?.maxId || 0;
        await connection.query(`ALTER TABLE users AUTO_INCREMENT = ?`, [maxId + 1]);

        await connection.commit();
        return { success: true, userId };
    } catch (error) {
        await connection.rollback();

        console.error("❌ Error creating user:", error);
        throw error;
    } finally {
        connection.release();
    }
};

// Check if Store Exists
const checkStoreExists = async (storeId) => {
    console.log("🔍 Checking Store ID:", storeId);  // ✅ Add this for debugging

    const connection = await pool.getConnection();
    try {
        await connection.query(`USE ${process.env.STORE_DB_NAME}`);
        const [store] = await connection.query("SELECT id FROM stores WHERE id = ?", [storeId]);

        console.log("🟢 Store Check Result:", store);  // ✅ Add this for debugging

        return store.length > 0;
    } finally {
        connection.release();
    }
};



// Validate Role Creation
const validateUserCreation = async (requestingUserId, newRoleId) => {
    await pool.query(`USE ${process.env.AUTH_DB_NAME}`);

    if (!requestingUserId) return newRoleId === 1; // Only Owner can self-register

    const [permissions] = await pool.query(
        "SELECT role_id FROM user_permissions WHERE user_id = ? AND can_create = ?",
        [requestingUserId, newRoleId]
    );

    return permissions.length > 0;
};

// Find User by Email
const findUserByEmail = async (email) => {
    await pool.query(`USE ${process.env.AUTH_DB_NAME}`);
    const [users] = await pool.query(`
        SELECT u.id, u.name, u.email, u.password, u.store_id, r.name AS role 
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        WHERE u.email = ?
    `, [email]);

    return users[0]; // Ensure the result includes 'role'
};


// Find User by ID
const findUserById = async (userId) => {
    await pool.query(`USE ${process.env.AUTH_DB_NAME}`);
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

// Check if the user is an Owner
const isOwner = async (email) => {
    const [users] = await pool.query(
        `SELECT u.id, r.name AS role 
         FROM users u
         LEFT JOIN user_roles ur ON u.id = ur.user_id
         LEFT JOIN roles r ON ur.role_id = r.id
         WHERE u.email = ?`,
        [email]
    );

    return users[0] && users[0].role.toLowerCase() === 'owner';
};

// Retrieve store details by ID
const getStoreById = async (storeId) => {
    const connection = await pool.getConnection();
    try {
        await connection.query(`USE ${process.env.STORE_DB_NAME}`);
        const [stores] = await connection.query("SELECT * FROM stores WHERE id = ?", [storeId]);
        return stores.length ? stores[0] : null;
    } finally {
        connection.release();
    }
};

module.exports = { createUser, checkStoreExists, validateUserCreation, findUserByEmail, findUserById, isOwner, getStoreById };