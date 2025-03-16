const pool = require("../../../database/db-config");

/**
 * ✅ Create a new user and assign a role in user_stores
 * Generates user_code and links user to a store and role.
 */
const createUser = async (connection, name, phone, email, hashedPassword, roleName, storeId = null, userCode = null) => {
    try {
        await connection.beginTransaction();

        // ✅ Check for existing email and/or phone
        const [existingUser] = await connection.query(
            "SELECT email, phone FROM users WHERE email = ? OR phone = ?",
            [email, phone]
        );

        if (existingUser.length) {
            await connection.rollback();

            // 🛑 Identify which fields are duplicates
            const duplicateFields = [];
            if (existingUser[0].email === email) duplicateFields.push("email");
            if (existingUser[0].phone === phone) duplicateFields.push("phone");

            const errorMessage = `User with this ${duplicateFields.join(" and ")} already exists.`;

            console.warn(`❌ Duplicate User Found: ${errorMessage}`);

            // Return a clean error to the controller
            return { success: false, message: errorMessage };
        }

        // ✅ Insert into users table
        const [userResult] = await connection.query(
            "INSERT INTO users (uuid, user_code, name, phone, email, password) VALUES (UUID(), ?, ?, ?, ?, ?)",
            [userCode, name, phone, email, hashedPassword]
        );

        const userId = userResult.insertId;

        // ✅ Get role_id from roles table
        const [roleRows] = await connection.query(
            "SELECT id FROM roles WHERE name = ?",
            [roleName]
        );

        if (!roleRows.length) {
            throw new Error(`Role not found: ${roleName}`);
        }

        const roleId = roleRows[0].id;

        // ✅ Insert into user_roles table
        await connection.query(
            "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
            [userId, roleId]
        );

        // ✅ If storeId provided, link user to user_stores
        if (storeId) {
            await connection.query(
                "INSERT INTO user_stores (user_id, store_id, role_id) VALUES (?, ?, ?)",
                [userId, storeId, roleId]
            );
        }

        await connection.commit();

        console.log(`✅ User created: ID=${userId}, role=${roleName}`);
        if (storeId) {
            console.log(`✅ user_stores linked: storeId=${storeId}`);
        }

        return { success: true, userId };

    } catch (error) {
        await connection.rollback();
        console.error("❌ Error creating user:", error);
        throw error;
    }
};




/**
 * ✅ Generate user_code based on store prefix, suffix and count of users in the store
 */
const generateUserCode = async (prefix, suffix, storeId) => {
    const connection = await pool.getConnection();
    try {
        await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

        const [countResult] = await connection.query(
            `SELECT COUNT(*) AS count FROM user_stores WHERE store_id = ?`,
            [storeId]
        );

        const count = countResult[0].count + 1;
        const paddedCount = count.toString().padStart(4, '0');

        return `${prefix}_${paddedCount}${suffix ? `_${suffix}` : ''}`;
    } catch (error) {
        console.error("❌ Error generating user code:", error);
        throw error;
    } finally {
        connection.release();
    }
};

/**
 * ✅ Check if a store exists in the store DB by its ID
 */
const checkStoreExists = async (storeId) => {
    const connection = await pool.getConnection();
    try {
        await connection.query(`USE ${process.env.STORE_DB_NAME}`);
        const [store] = await connection.query("SELECT id FROM stores WHERE id = ?", [storeId]);
        return store.length > 0;
    } catch (error) {
        console.error("❌ Error checking store existence:", error);
        throw error;
    } finally {
        connection.release();
    }
};

/**
 * ✅ Validate if a requesting user can create another user with a certain role
 */
const validateUserCreation = async (requestingUserId, newRoleName) => {
    await pool.query(`USE ${process.env.AUTH_DB_NAME}`);

    if (!requestingUserId) {
        return newRoleName === 'owner';
    }

    const [rows] = await pool.query(
        `SELECT r.name AS role
         FROM user_roles ur
         JOIN roles r ON ur.role_id = r.id
         WHERE ur.user_id = ?`,
        [requestingUserId]
    );

    if (!rows.length) {
        console.log("❌ Requesting user not found or no role assigned");
        return false;
    }

    const requesterRole = rows[0].role.toLowerCase();

    const roleCreationRules = {
        owner: ['admin', 'manager', 'employee', 'customer'],
        admin: ['manager', 'employee', 'customer'],
        manager: ['employee', 'customer'],
        employee: [],
        customer: [],
    };

    const canCreate = roleCreationRules[requesterRole]?.includes(newRoleName.toLowerCase()) || false;

    console.log(`🔍 Role Creation Validation: Requester (${requesterRole}) ➡️ New Role (${newRoleName}): ${canCreate}`);

    return canCreate;
};

/**
 * ✅ Find user by email (includes role from user_roles/roles)
 */
const findUserByEmail = async (email) => {
    await pool.query(`USE ${process.env.AUTH_DB_NAME}`);

    const [users] = await pool.query(`
        SELECT u.id, u.name, u.email, u.password, r.name AS role
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        WHERE u.email = ?
    `, [email]);

    if (!users.length) {
        console.warn(`❌ User not found for email: ${email}`);
        return null;  // Explicitly return null
    }

    const user = users[0];

    if (!user.role) {
        console.warn(`❌ No role assigned to user with email: ${email}`);
        return { ...user, role: null };
    }

    return user;
};


/**
 * ✅ Find user by ID (includes role and user_code)
 */
const findUserById = async (userId) => {
    await pool.query(`USE ${process.env.AUTH_DB_NAME}`);

    const [users] = await pool.query(`
        SELECT u.id, u.uuid, u.user_code, u.name, u.email, r.name AS role
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        WHERE u.id = ?
    `, [userId]);

    return users[0] || null;
};

/**
 * ✅ Check if the user is an owner (global role check)
 */
const isOwner = async (email) => {
    try {
        const [users] = await pool.query(
            `SELECT u.id, r.name AS role 
             FROM users u
             LEFT JOIN user_roles ur ON u.id = ur.user_id
             LEFT JOIN roles r ON ur.role_id = r.id
             WHERE u.email = ?`,
            [email]
        );

        // ✅ Handle missing user
        if (!users.length) {
            console.warn(`❌ User not found for email: ${email}`);
            return { success: false, message: "User not found" };
        }

        const role = users[0].role;

        // ✅ Handle missing role assignment
        if (!role) {
            console.warn(`❌ No role assigned to user with email: ${email}`);
            return { success: false, message: "No role assigned to this user" };
        }

        // ✅ Check for owner role
        const isOwner = role.toLowerCase() === 'owner';
        console.log(`🔍 Role found: ${role} ➡️ isOwner: ${isOwner}`);

        return { success: true, isOwner };

    } catch (error) {
        console.error("❌ isOwner Error:", error);
        return { success: false, message: "Internal server error", error: error.message };
    }
};


/**
 * ✅ Retrieve store details by ID (prefix/suffix) from store DB
 */
const getStoreById = async (storeId) => {
    const connection = await pool.getConnection();
    try {
        await connection.query(`USE ${process.env.STORE_DB_NAME}`);

        const [stores] = await connection.query(`
            SELECT id, store_name, store_prefix, store_suffix
            FROM stores
            WHERE id = ?
        `, [storeId]);

        return stores.length > 0 ? stores[0] : null;
    } catch (error) {
        console.error("❌ Error retrieving store details:", error);
        throw error;
    } finally {
        connection.release();
    }
};

module.exports = {
    createUser,
    generateUserCode,
    checkStoreExists,
    validateUserCreation,
    findUserByEmail,
    findUserById,
    isOwner,
    getStoreById
};
