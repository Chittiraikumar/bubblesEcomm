const authPool = require("../../../shared/database/auth-db-config");
const storePool = require("../../../shared/database/store-db-config");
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

/** ✅ Register User (Owner or Non-Owner) - SECURE VERSION */
const registerUser = async ({
  name,
  phone,
  email,
  hashedPassword,
  role,
  requesterId,
  storeId,
}) => {
  const authConnection = await authPool.getConnection();
  let storeConnection = null;

  try {
    await authConnection.beginTransaction();

    if (role.toLowerCase() === "owner") {
      if (!storeId) {
        const userCode = `OWNER_${Math.floor(1000 + Math.random() * 9000)}`;
        const user = await createUser(authConnection, {
          name,
          phone,
          email,
          hashedPassword,
          role,
          userCode,
        });
        await authConnection.commit();
        return { success: true, message: "Owner registered", data: user };
      } else {
        storeConnection = await storePool.getConnection();
        const store = await getStoreById(storeConnection, storeId);
        if (!store) throw new Error("Invalid store");

        const userCode = await generateUserCode(
          authConnection,
          store.store_prefix,
          store.store_suffix,
          storeId
        );
        const user = await createUser(authConnection, {
          name,
          phone,
          email,
          hashedPassword,
          role,
          storeId,
          userCode,
        });
        await authConnection.commit();
        return { success: true, message: "Owner registered", data: user };
      }
    }

    // Non-owner registration
    storeConnection = await storePool.getConnection();
    const store = await getStoreById(storeConnection, storeId);
    if (!store) throw new Error("Invalid store");

    const isAllowed = await validateUserCreation(
      authConnection,
      requesterId,
      role
    );
    if (!isAllowed) throw new Error("Role assignment not allowed");

    const userCode = await generateUserCode(
      authConnection,
      store.store_prefix,
      store.store_suffix,
      storeId
    );
    const user = await createUser(authConnection, {
      name,
      phone,
      email,
      hashedPassword,
      role,
      storeId,
      userCode,
    });

    await authConnection.commit();
    return { success: true, message: "User registered", data: user };
  } catch (error) {
    await authConnection.rollback();
    return { success: false, message: error.message };
  } finally {
    authConnection.release();
    if (storeConnection) storeConnection.release();
  }
};

/** ✅ Register Customer by Domain - SECURE VERSION */
const registerCustomer = async ({ name, email, phone, password, domain }) => {
  const authConnection = await authPool.getConnection();
  const storeConnection = await storePool.getConnection();

  try {
    await authConnection.beginTransaction();

    const store = await getStoreByDomain(storeConnection, domain);
    if (!store) throw new Error("Store not found");

    const existing = await findExistingByEmailOrPhone(
      authConnection,
      email,
      phone
    );
    if (existing.length)
      throw new Error("User with same email/phone already exists");

    const hashedPassword = await bcrypt.hash(password, 10);
    const userCode = await generateUserCode(
      authConnection,
      store.store_prefix,
      store.store_suffix,
      store.id
    );

    const user = await createUser(authConnection, {
      name,
      phone,
      email,
      hashedPassword,
      role: "customer",
      storeId: store.id,
      userCode,
    });

    await authConnection.commit();
    return {
      success: true,
      message: "Customer registered successfully",
      data: user,
    };
  } catch (error) {
    await authConnection.rollback();
    return { success: false, message: error.message };
  } finally {
    authConnection.release();
    storeConnection.release();
  }
};
const loginCustomerByDomain = async ({ email, password, domain }) => {
  const authConnection = await authPool.getConnection();
  const storeConnection = await storePool.getConnection();

  try {
    const trimmedDomain = domain?.toLowerCase().trim();
    if (!trimmedDomain) {
      return { success: false, status: 400, message: "Domain is required" };
    }

    // 1. Get store by domain from store database
    const [storeRows] = await storeConnection.query(
      `SELECT id, store_name, domain_name
       FROM stores 
       WHERE LOWER(domain_name) = LOWER(?) AND is_deleted = FALSE`,
      [trimmedDomain]
    );

    if (!storeRows.length) {
      return {
        success: false,
        status: 404,
        message: "Store not found for this domain",
      };
    }

    const store = storeRows[0];
    const storeId = store.id;

    // 2. Find user in auth database
    const [userRows] = await authConnection.query(
      `SELECT u.id, u.name, u.email, u.password, r.name AS role
       FROM users u
       JOIN user_roles ur ON u.id = ur.user_id  
       JOIN roles r ON ur.role_id = r.id
       WHERE u.email = ?`,
      [email]
    );

    if (!userRows.length) {
      return {
        success: false,
        status: 404,
        message: "Invalid email or password",
      };
    }

    const user = userRows[0];

    // 3. Validate customer role
    if (user.role.toLowerCase() !== "customer") {
      return {
        success: false,
        status: 403,
        message: "Only customers can login from this route",
      };
    }

    // 4. Validate password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return {
        success: false,
        status: 401,
        message: "Invalid email or password",
      };
    }

    // 5. Check user-store association
    const [userStoreRows] = await authConnection.query(
      `SELECT * FROM user_stores WHERE user_id = ? AND store_id = ?`,
      [user.id, storeId]
    );

    if (!userStoreRows.length) {
      return {
        success: false,
        status: 403,
        message: "Customer not associated with this store",
      };
    }

    // 6. Return success with user and store data
    return {
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        store: {
          id: store.id,
          store_name: store.store_name,
          domain_name: store.domain_name,
        },
      },
    };
  } catch (error) {
    console.error("❌ loginCustomerByDomain error:", error);
    return { success: false, status: 500, message: "Internal server error" };
  } finally {
    authConnection.release();
    storeConnection.release();
  }
};

/** ✅ Create User - SECURE VERSION */
const createUser = async (
  authConnection,
  { name, phone, email, hashedPassword, role, storeId = null, userCode }
) => {
  // Check existing users in auth database
  const [existing] = await authConnection.query(
    `SELECT id FROM users WHERE email = ? OR phone = ?`,
    [email, phone]
  );

  if (existing.length) {
    throw new Error("User with this email or phone already exists");
  }

  // Insert new user
  const [result] = await authConnection.query(
    `INSERT INTO users (uuid, user_code, name, phone, email, password)
     VALUES (UUID(), ?, ?, ?, ?, ?)`,
    [userCode, name, phone, email, hashedPassword]
  );

  const userId = result.insertId;

  // Get role ID
  const [roleRows] = await authConnection.query(
    `SELECT id FROM roles WHERE name = ?`,
    [role]
  );

  if (!roleRows.length) throw new Error(`Role not found: ${role}`);
  const roleId = roleRows[0].id;

  // Assign role to user
  await authConnection.query(
    `INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)`,
    [userId, roleId]
  );

  // Assign user to store if provided
  if (storeId) {
    await authConnection.query(
      `INSERT INTO user_stores (user_id, store_id, role_id) VALUES (?, ?, ?)`,
      [userId, storeId, roleId]
    );
  }

  return { userId, userCode };
};

/** ✅ Get Store by ID - SECURE VERSION */
const getStoreById = async (storeConnection, storeId) => {
  const [rows] = await storeConnection.query(
    `SELECT id, store_prefix, store_suffix FROM stores WHERE id = ? AND is_deleted = FALSE`,
    [storeId]
  );
  return rows.length ? rows[0] : null;
};

/** ✅ Get Store by Domain - SECURE VERSION */
const getStoreByDomain = async (storeConnection, domain) => {
  const [rows] = await storeConnection.query(
    `SELECT id, store_name, store_prefix, store_suffix, domain_name
     FROM stores
     WHERE LOWER(domain_name) = LOWER(?) AND is_deleted = FALSE`,
    [domain]
  );
  return rows.length ? rows[0] : null;
};

/** ✅ Validate User Creation Permission - SECURE VERSION */
const validateUserCreation = async (
  authConnection,
  requestingUserId,
  targetRole
) => {
  const [rows] = await authConnection.query(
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

/** ✅ Generate User Code - SECURE VERSION */
const generateUserCode = async (authConnection, prefix, suffix, storeId) => {
  const [countResult] = await authConnection.query(
    `SELECT COUNT(*) AS count FROM user_stores WHERE store_id = ?`,
    [storeId]
  );

  const count = countResult[0].count + 1;
  const paddedCount = count.toString().padStart(4, "0");
  return `${prefix}_00${storeId}_${paddedCount}${suffix ? `_${suffix}` : ""}`;
};

/** ✅ Find User by Email - SECURE VERSION */
const findUserByEmail = async (email) => {
  const authConnection = await authPool.getConnection();
  try {
    const [users] = await authConnection.query(
      `SELECT u.id, u.name, u.email, u.password, r.name AS role
       FROM users u
       LEFT JOIN user_roles ur ON u.id = ur.user_id
       LEFT JOIN roles r ON ur.role_id = r.id
       WHERE u.email = ?`,
      [email]
    );
    return users.length ? users[0] : null;
  } finally {
    authConnection.release();
  }
};

/** ✅ Find User by ID - SECURE VERSION */
const findUserById = async (userId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [users] = await authConnection.query(
      `SELECT u.id, u.uuid, u.user_code, u.name, u.email, r.name AS role
       FROM users u
       LEFT JOIN user_roles ur ON u.id = ur.user_id
       LEFT JOIN roles r ON ur.role_id = r.id
       WHERE u.id = ?`,
      [userId]
    );
    return users.length ? users[0] : null;
  } finally {
    authConnection.release();
  }
};

/** ✅ Check if User is Owner - SECURE VERSION */
const isOwner = async (email) => {
  const user = await findUserByEmail(email);
  return user?.role?.toLowerCase() === "owner";
};

const iscust = async (email) => {
  const user = await findUserByEmail(email);
  return user?.role?.toLowerCase() === "customer";
};

/** ✅ Check User Assigned to Store - SECURE VERSION */
const userStoreAssignment = async (userId, storeId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [rows] = await authConnection.query(
      `SELECT * FROM user_stores WHERE user_id = ? AND store_id = ?`,
      [userId, storeId]
    );
    return rows.length > 0;
  } finally {
    authConnection.release();
  }
};

/** ✅ Find Existing by Email or Phone - SECURE VERSION */
const findExistingByEmailOrPhone = async (authConnection, email, phone) => {
  const [existing] = await authConnection.query(
    `SELECT id FROM users WHERE email = ? OR phone = ?`,
    [email, phone]
  );
  return existing;
};

const resolveUserStore = async (user, domain) => {
  const authConnection = await authPool.getConnection();
  const storeConnection = await storePool.getConnection();

  try {
    // Get user stores from auth database with store details from store database
    const [userStores] = await authConnection.query(
      `SELECT us.store_id, us.role_id
       FROM user_stores us
       WHERE us.user_id = ?`,
      [user.id]
    );

    if (!userStores.length) {
      return { store: null, stores: [] };
    }

    // Get store details for all user's stores
    const storeIds = userStores.map((row) => row.store_id);
    const placeholders = storeIds.map(() => "?").join(",");

    const [storeDetails] = await storeConnection.query(
      `SELECT id, store_name, domain_name, store_prefix, store_suffix
       FROM stores 
       WHERE id IN (${placeholders}) AND is_deleted = FALSE`,
      storeIds
    );

    // Combine user_stores data with store details
    const enrichedStores = storeDetails.map((store) => {
      const userStore = userStores.find((us) => us.store_id === store.id);
      return {
        store_id: store.id,
        store_name: store.store_name,
        domain_name: store.domain_name,
        store_prefix: store.store_prefix,
        store_suffix: store.store_suffix,
        role_id: userStore.role_id,
      };
    });

    // Handle domain matching if provided
    let matchedStore = null;
    if (domain) {
      const trimmedDomain = domain.toLowerCase().trim();
      matchedStore = enrichedStores.find(
        (store) => store.domain_name.toLowerCase() === trimmedDomain
      );
    }

    return {
      store: matchedStore,
      stores: enrichedStores,
    };
  } catch (error) {
    console.error("❌ resolveUserStore Error:", error);
    throw error;
  } finally {
    authConnection.release();
    storeConnection.release();
  }
};

/** ✅ Get User by UUID Scoped to Store - SECURE VERSION */
const getUserByUUIDScopedToStore = async (uuid, storeId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [rows] = await authConnection.query(
      `SELECT u.id, u.uuid, u.name, u.email, u.phone, r.name AS role
       FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN roles r ON ur.role_id = r.id
       JOIN user_stores us ON u.id = us.user_id
       WHERE u.uuid = ? AND us.store_id = ?`,
      [uuid, storeId]
    );
    return rows[0] || null;
  } finally {
    authConnection.release();
  }
};

/** ✅ Get User ID by UUID Scoped to Store - SECURE VERSION */
const getUserIdByUUIDScopedToStore = async (uuid, storeId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [rows] = await authConnection.query(
      `SELECT u.id FROM users u
       JOIN user_stores us ON u.id = us.user_id
       WHERE u.uuid = ? AND us.store_id = ?`,
      [uuid, storeId]
    );
    return rows[0]?.id || null;
  } finally {
    authConnection.release();
  }
};

/** ✅ Update User by ID - SECURE VERSION */
const updateUserById = async (userId, updateFields) => {
  const authConnection = await authPool.getConnection();
  try {
    const updateQuery = `
      UPDATE users
      SET ${Object.keys(updateFields)
        .map((key) => `${key} = ?`)
        .join(", ")}
      WHERE id = ?
    `;

    const result = await authConnection.query(updateQuery, [
      ...Object.values(updateFields),
      userId,
    ]);
    return result[0].affectedRows > 0;
  } finally {
    authConnection.release();
  }
};

/** ✅ Soft Delete User by ID - SECURE VERSION */
const softDeleteUserById = async (userId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [result] = await authConnection.query(
      `UPDATE users SET is_deleted = TRUE WHERE id = ?`,
      [userId]
    );
    return result.affectedRows > 0;
  } catch (error) {
    console.error("❌ softDeleteUserById Error:", error);
    return false;
  } finally {
    authConnection.release();
  }
};

/** ✅ Restore User by ID - SECURE VERSION */
const restoreUserById = async (userId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [result] = await authConnection.query(
      `UPDATE users SET is_deleted = FALSE WHERE id = ?`,
      [userId]
    );
    return result.affectedRows > 0;
  } catch (error) {
    console.error("❌ restoreUserById Error:", error);
    return false;
  } finally {
    authConnection.release();
  }
};

/** ✅ Get Users by Store - SECURE VERSION */
const getUsersByStore = async (storeId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [users] = await authConnection.query(
      `SELECT u.id, u.uuid, u.name, u.email, u.phone, r.name AS role
       FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN roles r ON ur.role_id = r.id
       JOIN user_stores us ON u.id = us.user_id
       WHERE us.store_id = ? AND u.is_deleted = FALSE AND ur.role_id = 5`,
      [storeId]
    );
    return users;
  } catch (error) {
    console.error("❌ UserModel.getUsersByStore Error:", error);
    throw error;
  } finally {
    authConnection.release();
  }
};

/** ✅ Get Employees by Store - SECURE VERSION */
const getempByStore = async (storeId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [users] = await authConnection.query(
      `SELECT u.id, u.uuid, u.name, u.email, u.phone, r.name AS role
       FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN roles r ON ur.role_id = r.id
       JOIN user_stores us ON u.id = us.user_id
       WHERE us.store_id = ? AND u.is_deleted = FALSE AND ur.role_id != 5`,
      [storeId]
    );
    return users;
  } catch (error) {
    console.error("❌ UserModel.getempByStore Error:", error);
    throw error;
  } finally {
    authConnection.release();
  }
};

/** ✅ Get Soft Deleted Users by Store - SECURE VERSION */
const getSoftDeletedUsersByStore = async (storeId) => {
  const authConnection = await authPool.getConnection();
  try {
    const [rows] = await authConnection.query(
      `SELECT u.uuid, u.name, u.email, u.phone, u.user_code, u.created_at, u.updated_at
       FROM users u
       INNER JOIN user_stores us ON us.user_id = u.id
       WHERE u.is_deleted = TRUE AND us.store_id = ?`,
      [storeId]
    );
    return rows;
  } catch (error) {
    console.error("❌ getSoftDeletedUsersByStore Error:", error);
    throw error;
  } finally {
    authConnection.release();
  }
};

/** ✅ Delete User by ID - SECURE VERSION */
const deleteUserById = async (userId) => {
  const authConnection = await authPool.getConnection();
  try {
    await authConnection.beginTransaction();

    await authConnection.query(`DELETE FROM user_roles WHERE user_id = ?`, [
      userId,
    ]);
    await authConnection.query(`DELETE FROM user_stores WHERE user_id = ?`, [
      userId,
    ]);
    const [result] = await authConnection.query(
      `DELETE FROM users WHERE id = ?`,
      [userId]
    );

    await authConnection.commit();
    return result.affectedRows > 0;
  } catch (error) {
    await authConnection.rollback();
    throw error;
  } finally {
    authConnection.release();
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
  userStoreAssignment,
};
