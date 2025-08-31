const mysql = require("mysql2/promise");
const dotenv = require("dotenv");

// Load environment variables first
dotenv.config({ path: require("path").resolve(__dirname, "../../.env") });

const checkoutPool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.CHECKOUT_DB_NAME,
  waitForConnections: true,
  connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT) || 10,
  queueLimit: parseInt(process.env.DB_QUEUE_LIMIT) || 0,
  connectTimeout: parseInt(process.env.DB_CONNECT_TIMEOUT) || 10000,
});

checkoutPool.on("error", (err) => {
  console.error("❌ Unexpected error on Checkout MySQL client", err);
  process.exit(-1);
});

async function testProductDatabaseConnection() {
  try {
    const connection = await checkoutPool.getConnection();
    console.log(
      "✅ Checkout database connected successfully. Database:",
      process.env.PRODUCT_DB_NAME
    );
    connection.release();
  } catch (error) {
    console.error("❌ Failed to connect to Checkout database:", error.message);
    process.exit(1);
  }
}

testProductDatabaseConnection();

// ✅ Export the checkoutPool directly
module.exports = checkoutPool;
