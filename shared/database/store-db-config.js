const mysql = require("mysql2/promise");
const dotenv = require("dotenv");

// Load environment variables first
dotenv.config({ path: require("path").resolve(__dirname, "../../.env") });

// ✅ STEP 1: Create the pool FIRST - no immediate function calls
const storePool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.STORE_DB_NAME, // Fixed to Store DB
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  acquireTimeout: 60000,
  timeout: 60000,
});

// ✅ STEP 2: Set up error handler AFTER pool is created
storePool.on("error", (err) => {
  console.error("❌ Unexpected error on Store MySQL client", err);
  process.exit(-1);
});

// ✅ STEP 3: Define test function AFTER pool exists
async function testStoreDatabaseConnection() {
  try {
    const connection = await storePool.getConnection();
    console.log(
      "✅ Store Database connected successfully!",
      "database:",
      process.env.STORE_DB_NAME
    );
    connection.release();
  } catch (error) {
    console.error("❌ Failed to connect to Store database:", error.message);
    process.exit(1);
  }
}

// ✅ STEP 4: Test connection AFTER everything is set up
testStoreDatabaseConnection();

// ✅ STEP 5: Export the pool

module.exports = storePool;
