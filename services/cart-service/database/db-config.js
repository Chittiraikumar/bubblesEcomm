const cartPool = require("../../../shared/database/cart-db-config");
const prodPool = require("../../../shared/database/prod-db-config");

console.log("Cart Database configurations loaded successfully.");

// ✅ Export both pools like auth service
module.exports = {
  cartPool,
  prodPool,
};
