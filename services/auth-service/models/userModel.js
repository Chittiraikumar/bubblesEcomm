const pool = require("../database/db-config");
const bcrypt = require("bcryptjs");

/** ✅ Validate required fields */
const validateRequiredFields = (fields) => {
  const missing = {};
  Object.entries(fields).forEach(([key, value]) => {
    if (!value) missing[key] = `${capitalizeFirstLetter(key)} is required.`;
  });
  return missing;
};

/** ✅ Helper to capitalize */
const capitalizeFirstLetter = (string) =>
  string.charAt(0).toUpperCase() + string.slice(1);

/** ✅ Register User (Owner or Non-Owner) */
const registerUser = async ({
  name,
  phone,
  email,
  hashedPassword,
  role,
  requesterId,
  storeId,
}) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    if (role.toLowerCase() === "owner") {
      if (!storeId) {
        // const userCode = `OWNER_${Date.now()}`;
        const userCode = `OWNER_${Math.floor(1000 + Math.random() * 9000)}`;
        const user = await createUser(connection, {
          name,
          phone,
          email,
          hashedPassword,
          role,
          userCode,
        });
        await connection.commit();
        return { success: true, message: "Owner registered", data: user };
      } else {
        const store = await getStoreById(connection, storeId);
        if (!store) throw new Error("Invalid store");

        const userCode = await generateUserCode(
          connection,
          store.store_prefix,
          store.store_suffix,
          storeId
        );
        const user = await createUser(connection, {
          name,
          phone,
          email,
          hashedPassword,
          role,
          storeId,
          userCode,
        });

        await connection.commit();
        return { success: true, message: "Owner registered", data: user };
      }
    }

    const store = await getStoreById(connection, storeId);
    if (!store) throw new Error("Invalid store");

    const isAllowed = await validateUserCreation(requesterId, role);
    if (!isAllowed) throw new Error("Role assignment not allowed");

    const userCode = await generateUserCode(
      connection,
      store.store_prefix,
      store.store_suffix,
      storeId
    );
    const user = await createUser(connection, {
      name,
      phone,
      email,
      hashedPassword,
      role,
      storeId,
      userCode,
    });

    await connection.commit();
    return { success: true, message: "User registered", data: user };
  } catch (error) {
    await connection.rollback();
    return { success: false, message: error.message };
  } finally {
    connection.release();
  }
};

/** ✅ Register Customer by Domain */
const registerCustomer = async ({ name, email, phone, password, domain }) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const store = await getStoreByDomain(connection, domain);
    if (!store) throw new Error("Store not found");

    const existing = await findExistingByEmailOrPhone(connection, email, phone);
    if (existing.length)
      throw new Error("User with same email/phone already exists");

    const hashedPassword = await bcrypt.hash(password, 10);
    const userCode = await generateUserCode(
      connection,
      store.store_prefix,
      store.store_suffix,
      store.id
    );

    const user = await createUser(connection, {
      name,
      phone,
      email,
      hashedPassword,
      role: "customer",
      storeId: store.id,
      userCode,
    });

    await connection.commit();
    return {
      success: true,
      message: "Customer registered successfully",
      data: user,
    };
  } catch (error) {
    await connection.rollback();
    return { success: false, message: error.message };
  } finally {
    connection.release();
  }
};

/** ✅ Login Customer by Domain */
const loginCustomerByDomain = async ({ email, password, domain }) => {
  const connection = await pool.getConnection();
  try {
    const trimmedDomain = domain?.toLowerCase().trim();
    if (!trimmedDomain) {
      return { success: false, status: 400, message: "Domain is required" };
    }

    const store = await getStoreByDomain(connection, trimmedDomain);
    if (!store) {
      return { success: false, status: 404, message: "Store not found" };
    }

    const user = await findUserByEmail(email);
    if (!user || user.role.toLowerCase() !== "customer") {
      return {
        success: false,
        status: 401,
        message: "Invalid customer credentials",
      };
    }

    const assigned = await userStoreAssignment(connection, user.id, store.id);
    if (!assigned) {
      return {
        success: false,
        status: 403,
        message: "Customer not associated with this store",
      };
    }

    const validPass = await bcrypt.compare(password, user.password);
    if (!validPass) {
      return {
        success: false,
        status: 401,
        message: "Invalid email or password",
      };
    }

    return {
      success: true,
      data: {
        userId: user.id,
        role: user.role,
        store: {
          id: store.id,
          store_name: store.store_name,
          domain_name: store.domain_name,
        },
      },
    };
  } catch (error) {
    console.error("❌ loginCustomerByDomain error:", error);
    return { success: false, status: 500, message: error.message };
  } finally {
    connection.release();
  }
};

/** ✅ Create User */
const createUser = async (
  connection,
  { name, phone, email, hashedPassword, role, storeId = null, userCode }
) => {
  await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [existing] = await connection.query(
    `SELECT id FROM users WHERE email = ? OR phone = ?`,
    [email, phone]
  );
  if (existing.length) {
    throw new Error("User with this email or phone already exists");
  }

  const [result] = await connection.query(
    `INSERT INTO users (uuid, user_code, name, phone, email, password)
         VALUES (UUID(), ?, ?, ?, ?, ?)`,
    [userCode, name, phone, email, hashedPassword]
  );

  const userId = result.insertId;

  const [roleRows] = await connection.query(
    `SELECT id FROM roles WHERE name = ?`,
    [role]
  );
  if (!roleRows.length) throw new Error(`Role not found: ${role}`);

  const roleId = roleRows[0].id;

  await connection.query(
    `INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)`,
    [userId, roleId]
  );

  if (storeId) {
    await connection.query(
      `INSERT INTO user_stores (user_id, store_id, role_id) VALUES (?, ?, ?)`,
      [userId, storeId, roleId]
    );
  }

  return { userId, userCode };
};

/** ✅ Get Store by ID */
const getStoreById = async (connection, storeId) => {
  await connection.query(`USE ${process.env.STORE_DB_NAME}`);

  const [rows] = await connection.query(
    `SELECT id, store_prefix, store_suffix FROM stores WHERE id = ? AND is_deleted = FALSE`,
    [storeId]
  );
  return rows.length ? rows[0] : null;
};

/** ✅ Get Store by Domain */
const getStoreByDomain = async (connection, domain) => {
  await connection.query(`USE ${process.env.STORE_DB_NAME}`);

  const [rows] = await connection.query(
    `SELECT id, store_name, store_prefix, store_suffix, domain_name
     FROM stores
     WHERE LOWER(domain_name) = LOWER(?) AND is_deleted = FALSE`,
    [domain]
  );

  return rows.length ? rows[0] : null;
};

/** ✅ Validate User Creation Permission */
const validateUserCreation = async (requestingUserId, targetRole) => {
  await pool.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [rows] = await pool.query(
    `SELECT r.name AS role
         FROM user_roles ur
         JOIN roles r ON ur.role_id = r.id
         WHERE ur.user_id = ?`,
    [requestingUserId]
  );
  if (!rows.length) return false;

  const requesterRole = rows[0].role.toLowerCase();

  const rules = {
    owner: ["admin", "manager", "employee", "customer"],
    admin: ["manager", "employee", "customer"],
    manager: ["employee", "customer"],
    employee: ["customer"],
    customer: [],
  };

  return rules[requesterRole]?.includes(targetRole.toLowerCase()) || false;
};

/** ✅ Generate User Code */
const generateUserCode = async (connection, prefix, suffix, storeId) => {
  await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [countResult] = await connection.query(
    `SELECT COUNT(*) AS count FROM user_stores WHERE store_id = ?`,
    [storeId]
  );

  const count = countResult[0].count + 1;
  const paddedCount = count.toString().padStart(4, "0");
  return `${prefix}_${paddedCount}${suffix ? `_${suffix}` : ""}`;
};

/** ✅ Find User by Email */
const findUserByEmail = async (email) => {
  await pool.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [users] = await pool.query(
    `SELECT u.id, u.name, u.email, u.password, r.name AS role
     FROM users u
     LEFT JOIN user_roles ur ON u.id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.id
     WHERE u.email = ?`,
    [email]
  );

  return users.length ? users[0] : null;
};

/** ✅ Find User by ID */
const findUserById = async (userId) => {
  await pool.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [users] = await pool.query(
    `SELECT u.id, u.uuid, u.user_code, u.name, u.email, r.name AS role
         FROM users u
         LEFT JOIN user_roles ur ON u.id = ur.user_id
         LEFT JOIN roles r ON ur.role_id = r.id
         WHERE u.id = ?`,
    [userId]
  );
  return users.length ? users[0] : null;
};

/** ✅ Check if User is Owner */
const isOwner = async (email) => {
  const user = await findUserByEmail(email);
  return user?.role?.toLowerCase() === "owner";
};

const iscust = async (email) => {
  const user = await findUserByEmail(email);
  return user?.role?.toLowerCase() === "customer";
};

/** ✅ Check User Assigned to Store */
const userStoreAssignment = async (connection, userId, storeId) => {
  await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [rows] = await connection.query(
    `SELECT * FROM user_stores WHERE user_id = ? AND store_id = ?`,
    [userId, storeId]
  );

  return rows.length > 0;
};

/** ✅ Find Existing by Email or Phone */
const findExistingByEmailOrPhone = async (connection, email, phone) => {
  await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [existing] = await connection.query(
    `SELECT id FROM users WHERE email = ? OR phone = ?`,
    [email, phone]
  );
  return existing;
};

/** ✅ Resolve User Store (for login) */
const resolveUserStore = async (user, domain) => {
  const connection = await pool.getConnection();
  try {
    // Switch to AUTH DB for user_stores
    await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

    const [userStores] = await connection.query(
      `
            SELECT us.store_id, s.store_name, s.domain_name
            FROM ${process.env.AUTH_DB_NAME}.user_stores us
            JOIN ${process.env.STORE_DB_NAME}.stores s
            ON us.store_id = s.id
            WHERE us.user_id = ? AND s.is_deleted = FALSE
        `,
      [user.id]
    );

    // Handle domain matching if provided
    let store = null;

    if (domain) {
      store = userStores.find(
        (s) => s.domain_name.toLowerCase() === domain.toLowerCase()
      );
    }

    return { store, stores: userStores };
  } catch (error) {
    console.error("❌ resolveUserStore Error:", error);
    throw error;
  } finally {
    connection.release();
  }
};

const getUserByUUIDScopedToStore = async (uuid, storeId) => {
  const connection = await pool.getConnection();
  await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [rows] = await connection.query(
    `
    SELECT u.id, u.uuid, u.name, u.email, u.phone, r.name AS role
    FROM users u
    JOIN user_roles ur ON u.id = ur.user_id
    JOIN roles r ON ur.role_id = r.id
    JOIN user_stores us ON u.id = us.user_id
    WHERE u.uuid = ? AND us.store_id = ?
  `,
    [uuid, storeId]
  );

  connection.release();
  return rows[0] || null;
};

const getUserIdByUUIDScopedToStore = async (uuid, storeId) => {
  const connection = await pool.getConnection();
  await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

  const [rows] = await connection.query(
    `
    SELECT u.id FROM users u
    JOIN user_stores us ON u.id = us.user_id
    WHERE u.uuid = ? AND us.store_id = ?
  `,
    [uuid, storeId]
  );

  connection.release();
  return rows[0]?.id || null;
};

const updateUserById = async (userId, updateFields) => {
  const connection = await pool.getConnection();
  await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

  const updateQuery = `
    UPDATE users
    SET ${Object.keys(updateFields)
      .map((key) => `${key} = ?`)
      .join(", ")}
    WHERE id = ?
  `;

  const result = await connection.query(updateQuery, [
    ...Object.values(updateFields),
    userId,
  ]);

  connection.release();
  return result[0].affectedRows > 0;
};

const deleteUserById = async (userId) => {
  const connection = await pool.getConnection();
  await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

  await connection.query(`DELETE FROM user_roles WHERE user_id = ?`, [userId]);
  await connection.query(`DELETE FROM user_stores WHERE user_id = ?`, [userId]);
  const [result] = await connection.query(`DELETE FROM users WHERE id = ?`, [
    userId,
  ]);

  connection.release();
  return result.affectedRows > 0;
};

const softDeleteUserById = async (userId) => {
  const connection = await pool.getConnection();
  try {
    await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

    const [result] = await connection.query(
      `UPDATE users SET is_deleted = TRUE WHERE id = ?`,
      [userId]
    );

    return result.affectedRows > 0;
  } catch (error) {
    console.error("❌ softDeleteUserById Error:", error);
    return false;
  } finally {
    connection.release();
  }
};

const restoreUserById = async (userId) => {
  const connection = await pool.getConnection();
  try {
    await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

    const [result] = await connection.query(
      `UPDATE users SET is_deleted = FALSE WHERE id = ?`,
      [userId]
    );

    return result.affectedRows > 0;
  } catch (error) {
    console.error("❌ restoreUserById Error:", error);
    return false;
  } finally {
    connection.release();
  }
};

const getSoftDeletedUsersByStore = async (storeId) => {
  const connection = await pool.getConnection();
  try {
    await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

    const [rows] = await connection.query(
      `
      SELECT u.uuid, u.name, u.email, u.phone, u.user_code, u.created_at, u.updated_at
      FROM users u
      INNER JOIN user_stores us ON us.user_id = u.id
      WHERE u.is_deleted = TRUE AND us.store_id = ?
      `,
      [storeId]
    );

    return rows;
  } catch (error) {
    console.error("❌ getSoftDeletedUsersByStore Error:", error);
    throw error;
  } finally {
    connection.release();
  }
};

const getUsersByStore = async (storeId) => {
  try {
    connection = await pool.getConnection();

    await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

    const [users] = await connection.query(
      `
        SELECT u.id, u.uuid, u.name, u.email, u.phone, r.name AS role
        FROM users u
        JOIN user_roles ur ON u.id = ur.user_id
        JOIN roles r ON ur.role_id = r.id
        JOIN user_stores us ON u.id = us.user_id
        WHERE us.store_id = ? AND u.is_deleted = FALSE AND ur.role_id = 5;
        `,
      [storeId]
    );

    return users;
  } catch (error) {
    console.error("❌ UserModel.getUsersByStore Error:", error);
    throw error;
  } finally {
    if (connection) connection.release();
  }
};

const getempByStore = async (storeId) => {
  try {
    connection = await pool.getConnection();

    await connection.query(`USE ${process.env.AUTH_DB_NAME}`);

    const [users] = await connection.query(
      `
        SELECT u.id, u.uuid, u.name, u.email, u.phone, r.name AS role
        FROM users u
        JOIN user_roles ur ON u.id = ur.user_id
        JOIN roles r ON ur.role_id = r.id
        JOIN user_stores us ON u.id = us.user_id
        WHERE us.store_id = ? AND u.is_deleted = FALSE AND ur.role_id != 5;
        `,
      [storeId]
    );

    return users;
  } catch (error) {
    console.error("❌ UserModel.getUsersByStore Error:", error);
    throw error;
  } finally {
    if (connection) connection.release();
  }
};

module.exports = {
  validateRequiredFields,
  registerUser,
  registerCustomer,
  loginCustomerByDomain,
  findUserByEmail,
  findUserById,
  isOwner,
  iscust,
  resolveUserStore,
  getUserByUUIDScopedToStore,
  getUserIdByUUIDScopedToStore,
  updateUserById,
  deleteUserById,
  softDeleteUserById,
  restoreUserById,
  getSoftDeletedUsersByStore,
  getUsersByStore,
  getempByStore,
};
