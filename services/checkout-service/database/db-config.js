const checkoutPool = require("../../../shared/database/checkout-db-config");
const cartPool = require("../../../shared/database/cart-db-config");
const prodPool = require("../../../shared/database/prod-db-config");
const storePool = require("../../../shared/database/store-db-config");

console.log("Checkout Database configurations loaded successfully.");

// ✅ Export multiple pools for different database operations
module.exports = {
  checkoutPool, // For orders, payments, invoices, shipments
  cartPool, // For cart operations
  prodPool, // For product inventory
  storePool, // For store information
};
