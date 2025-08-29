const prodPool = require("../../../shared/database/prod-db-config");

console.log("Product Database configurations loaded successfully.");

// ✅ Export the pool directly
module.exports = prodPool;
