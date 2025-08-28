const mysql = require("mysql2/promise");
const dotenv = require("dotenv");

// Load environment variables first
dotenv.config({ path: require("path").resolve(__dirname, "../../.env") });

// ✅ STEP 1: Create the pool FIRST - no immediate function calls
const authPool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.AUTH_DB_NAME, // Fixed to Auth DB
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  acquireTimeout: 60000,
  timeout: 60000,
});

console.log("Auth DB Config - dotEnv:", "database:", process.env.AUTH_DB_NAME);

// ✅ STEP 2: Set up error handler AFTER pool is created
authPool.on("error", (err) => {
  console.error("❌ Unexpected error on Auth MySQL client", err);
  process.exit(-1);
});

// ✅ STEP 3: Define test function AFTER pool exists
async function testAuthDatabaseConnection() {
  try {
    const connection = await authPool.getConnection();
    console.log(
      "✅ Auth Database connected successfully!",
      "database:",
      process.env.AUTH_DB_NAME
    );
    connection.release();
  } catch (error) {
    console.error("❌ Failed to connect to Auth database:", error.message);
    process.exit(1);
  }
}

// ✅ STEP 4: Test connection AFTER everything is set up
testAuthDatabaseConnection();

// ✅ STEP 5: Export the pool

module.exports = authPool;
