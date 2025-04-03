const mysql = require("mysql2/promise");
const dotenv = require("dotenv");

dotenv.config({ path: require("path").resolve(__dirname, "../.env") });

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// Test the database connection at startup
async function testDatabaseConnection() {
  try {
    const connection = await pool.getConnection();
    console.log("Database connected successfully-Product Service!");
    connection.release();
  } catch (error) {
    console.error("Failed to connect to the database!!!", error.message);
    process.exit(1); // Exit the process with an error code if the connection fails
  }
}

testDatabaseConnection();

// Handle pool errors
pool.on("error", (err) => {
  console.error("Unexpected error on idle MySQL client", err);
  process.exit(-1);
});

module.exports = pool;
