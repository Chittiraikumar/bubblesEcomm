const checkoutPool = require("../../../shared/database/checkout-db-config");

console.log("Checkout Database configurations loaded successfully.");

// ✅ Export the pool directly
module.exports = checkoutPool;
