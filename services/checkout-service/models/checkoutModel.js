const pool = require("../database/db-config");
const { v4: uuidv4 } = require("uuid");
const { createInvoiceFromOrder } = require("./checkoutModel");

const CURRENCY = process.env.CURRENCY_CODE || "INR";

/* ---- Allowed Status Maps ---- */
const ORDER_STATUS_FLOW = {
  pending_payment: ["paid", "cancelled"],
  paid: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

const SHIPMENT_FLOW = {
  ordered: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

/* Utility: safe numeric */
const num = (v) => Number(v || 0);

/* Utility: build order_number */
function buildOrderNumber({ storePrefix = "SO", orderId }) {
  return `${storePrefix}-${String(orderId).padStart(6, "0")}`;
}

/* Utility: build invoice number */
function buildInvoiceNumber({ storePrefix, invoiceId, store_suffix }) {
  const pad = parseInt(process.env.INVOICE_SEQ_PAD || "6", 10);
  return `${storePrefix}-${String(invoiceId).padStart(pad, "0")}-${
    store_suffix || ""
  }`;
}

/* Utility: compute totals from cart items */
function computeTotalsFromCart(cart) {
  let subtotal = 0;
  for (const it of cart.items || []) {
    subtotal += num(it.price) * num(it.quantity);
  }
  return {
    subtotal,
    tax_total: 0,
    shipping_total: 0,
    discount_total: 0,
    grand_total: subtotal,
  };
}

/* Utility: revalidate stock using PRODUCT_DB */
async function checkStockForVariants(items, storeType) {
  if (!items?.length) return { ok: true, stockMap: {} };

  const variantIds = [...new Set(items.map((i) => i.product_variant_id))];
  if (!variantIds.length) return { ok: true, stockMap: {} };

  const connection = await pool.getConnection();

  try {
    await connection.query(`USE ${process.env.PRODUCT_DB_NAME}`);

    const [rows] = await connection.query(
      `
      SELECT variant_id, store_type,
             (SUM(stock_in) - SUM(stock_out)) AS available_stock
        FROM product_inventory
       WHERE variant_id IN (?)
       GROUP BY variant_id, store_type
    `,
      [variantIds]
    );

    const stockMap = {};
    for (const r of rows) {
      if (!stockMap[r.variant_id])
        stockMap[r.variant_id] = { online: 0, offline: 0 };
      stockMap[r.variant_id][r.store_type] = num(r.available_stock);
    }

    // validate
    for (const it of items) {
      const stock = stockMap[it.product_variant_id]?.[storeType] ?? 0;
      if (num(it.quantity) > stock) {
        return {
          ok: false,
          error: `Insufficient stock for variant ${it.product_variant_id}. Requested ${it.quantity}, available ${stock} in ${storeType}.`,
        };
      }
    }

    return { ok: true, stockMap };
  } finally {
    connection.release();
  }
}

async function softDeleteCart(cartId) {
  const connection = await pool.getConnection();

  try {
    await connection.query(`USE ${process.env.CART_DB_NAME}`);
    await connection.query(
      `UPDATE carts SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL`,
      [cartId]
    );
    await connection.query(
      `UPDATE cart_items SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL`,
      [cartId]
    );
    await connection.query(
      `UPDATE cart_products SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL`,
      [cartId]
    );
  } finally {
    connection.release();
  }
}

/* Utility: reduce stock */
async function consumeStock(items, storeType) {
  if (!items?.length) return;

  const rows = items.map((it) => [
    it.product_id,
    it.product_variant_id,
    storeType,
    0, // stock_in
    it.quantity, // stock_out
    "sale",
  ]);

  const connection = await pool.getConnection();

  try {
    await connection.query(`USE ${process.env.PRODUCT_DB_NAME}`);
    await connection.query(
      `
      INSERT INTO product_inventory
        (product_id, variant_id, store_type, stock_in, stock_out, transaction_type)
      VALUES ?
    `,
      [rows]
    );
  } finally {
    connection.release();
  }
}

const checkoutModel = {
  /* Create Order from Cart */
  createOrderFromCart: async ({
    userId,
    placedBy = null,
    storeId = null,
    items = [],
    shippingAddress,
    billingAddress,
    cartId = null,
    cartLabel = null,
    storeType = "online",
    channel = "web",
  }) => {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();
      await connection.query(`USE ${process.env.DB_NAME}`);

      // 1. Revalidate stock
      const { ok, error } = await checkStockForVariants(items, storeType);
      if (!ok) {
        await connection.rollback();
        return { error };
      }

      // 2. Compute totals
      const totals = computeTotalsFromCart({ items });

      // 3. Insert order
      const orderUUID = uuidv4();
      const [orderRes] = await connection.query(
        `
      INSERT INTO orders
        (uuid, user_id, placed_by, store_id,
         cart_id, cart_label, store_type, channel,
         status, payment_status, currency,
         subtotal, tax_total, shipping_total, discount_total, grand_total)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', 'unpaid', ?, ?, ?, ?, ?, ?)
    `,
        [
          orderUUID,
          userId,
          placedBy,
          storeId,
          cartId,
          cartLabel || null,
          storeType || "online",
          storeType === "offline" ? "pos" : "web",
          CURRENCY,
          totals.subtotal,
          totals.tax_total,
          totals.shipping_total,
          totals.discount_total,
          totals.grand_total,
        ]
      );
      const orderId = orderRes.insertId;

      // 4. Update order_number
      const orderNumber = buildOrderNumber({ storePrefix: "SO", orderId });
      await connection.query(
        `UPDATE orders SET order_number = ? WHERE id = ?`,
        [orderNumber, orderId]
      );

      // 5. Address snapshots
      let shippingAddressId = null;
      let billingAddressId = null;

      if (storeType === "offline") {
        // Offline checkout — addresses optional
        if (shippingAddress) {
          const [sRes] = await connection.query(
            `
            INSERT INTO order_addresses
              (order_id, user_id, address_type, contact_name, phone, email,
               addr_line1, addr_line2, addr_line3, city, state, postal_code, country,
               latitude, longitude, source_customer_address_id, source_store_id)
            VALUES (?, ?, 'shipping', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
            [
              orderId,
              userId,
              shippingAddress.contact_name,
              shippingAddress.phone,
              shippingAddress.email || null,
              shippingAddress.addr_line1,
              shippingAddress.addr_line2 || null,
              shippingAddress.addr_line3 || null,
              shippingAddress.city,
              shippingAddress.state,
              shippingAddress.postal_code,
              shippingAddress.country || "India",
              shippingAddress.latitude || null,
              shippingAddress.longitude || null,
              shippingAddress.source_customer_address_id || null,
              shippingAddress.source_store_id || null,
            ]
          );
          shippingAddressId = sRes.insertId;
        }
        if (billingAddress) {
          const [bRes] = await connection.query(
            `
            INSERT INTO order_addresses
              (order_id, user_id, address_type, contact_name, phone, email,
               addr_line1, addr_line2, addr_line3, city, state, postal_code, country,
               latitude, longitude, source_customer_address_id, source_store_id)
            VALUES (?, ?, 'billing', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
            [
              orderId,
              userId,
              billingAddress.contact_name,
              billingAddress.phone,
              billingAddress.email || null,
              billingAddress.addr_line1,
              billingAddress.addr_line2 || null,
              billingAddress.addr_line3 || null,
              billingAddress.city,
              billingAddress.state,
              billingAddress.postal_code,
              billingAddress.country || "India",
              billingAddress.latitude || null,
              billingAddress.longitude || null,
              billingAddress.source_customer_address_id || null,
              billingAddress.source_store_id || null,
            ]
          );
          billingAddressId = bRes.insertId;
        }
      } else {
        // Online checkout — must have addresses, reuse if ID provided
        if (shippingAddress?.source_customer_address_id) {
          shippingAddressId = shippingAddress.source_customer_address_id;
        } else if (shippingAddress) {
          const [sRes] = await connection.query(
            `
            INSERT INTO order_addresses
              (order_id, user_id, address_type, contact_name, phone, email,
               addr_line1, addr_line2, addr_line3, city, state, postal_code, country,
               latitude, longitude, source_customer_address_id, source_store_id)
            VALUES (?, ?, 'shipping', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
            [
              orderId,
              userId,
              shippingAddress.contact_name,
              shippingAddress.phone,
              shippingAddress.email || null,
              shippingAddress.addr_line1,
              shippingAddress.addr_line2 || null,
              shippingAddress.addr_line3 || null,
              shippingAddress.city,
              shippingAddress.state,
              shippingAddress.postal_code,
              shippingAddress.country || "India",
              shippingAddress.latitude || null,
              shippingAddress.longitude || null,
              null, // no source_customer_address_id if creating fresh
              shippingAddress.source_store_id || null,
            ]
          );
          shippingAddressId = sRes.insertId;
        } else {
          throw new Error("Shipping address is required for online checkout.");
        }

        if (billingAddress?.source_customer_address_id) {
          billingAddressId = billingAddress.source_customer_address_id;
        } else if (billingAddress) {
          const [bRes] = await connection.query(
            `
            INSERT INTO order_addresses
              (order_id, user_id, address_type, contact_name, phone, email,
               addr_line1, addr_line2, addr_line3, city, state, postal_code, country,
               latitude, longitude, source_customer_address_id, source_store_id)
            VALUES (?, ?, 'billing', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
            [
              orderId,
              userId,
              billingAddress.contact_name,
              billingAddress.phone,
              billingAddress.email || null,
              billingAddress.addr_line1,
              billingAddress.addr_line2 || null,
              billingAddress.addr_line3 || null,
              billingAddress.city,
              billingAddress.state,
              billingAddress.postal_code,
              billingAddress.country || "India",
              billingAddress.latitude || null,
              billingAddress.longitude || null,
              null, // no source_customer_address_id if creating fresh
              billingAddress.source_store_id || null,
            ]
          );
          billingAddressId = bRes.insertId;
        } else {
          throw new Error("Billing address is required for online checkout.");
        }
      }

      if (shippingAddressId || billingAddressId) {
        await connection.query(
          `UPDATE orders SET shipping_address_id=?, billing_address_id=? WHERE id=?`,
          [shippingAddressId, billingAddressId, orderId]
        );
      }

      // 6. Insert order_items
      for (const item of items || []) {
        const lineSubtotal = num(item.price) * num(item.quantity);
        const lineTotal = lineSubtotal;

        await connection.query(
          `
        INSERT INTO order_items
          (order_id, user_id, cart_item_id, product_id, product_uuid, product_variant_id,
           sku, product_name, category_name, attribute_name, attribute_value,
           attribute_unit, image_url, quantity, price, line_subtotal, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
          [
            orderId,
            userId,
            item.cart_item_id,
            item.product_id,
            item.product_uuid,
            item.product_variant_id,
            item.sku || "",
            item.product_name,
            item.category_name || null,
            item.attribute_name || null,
            item.attribute_value || null,
            item.attribute_unit || null,
            item.image_url || null,
            item.quantity,
            item.price,
            lineSubtotal,
            lineTotal,
          ]
        );
      }

      // 7. History
      await connection.query(
        `
      INSERT INTO order_history
        (order_id, user_id, action, from_status, to_status, note, changed_by)
      VALUES (?, ?, 'created', NULL, 'pending_payment', 'Order created from cart', ?)
    `,
        [orderId, userId, placedBy]
      );

      // 8. Reduce stock
      await consumeStock(items, storeType || "online");

      await softDeleteCart(cartId);

      await connection.commit();
      return {
        id: orderId,
        uuid: orderUUID,
        order_number: orderNumber,
        status: "pending_payment",
        payment_status: "unpaid",
        totals,
      };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /* Record Payment */
  recordPayment: async ({
    orderId,
    userId,
    amount,
    paymentMethodCode,
    paymentRef,
  }) => {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();
      await connection.query(`USE ${process.env.DB_NAME}`);

      const [orders] = await connection.query(
        `SELECT * FROM orders WHERE id =? AND deleted_at IS NULL AND NOT (payment_status <=> 'paid') FOR UPDATE`,
        [orderId]
      );

      if (!orders.length) {
        await connection.rollback();
        return { error: "Order not found." };
      }
      const order = orders[0];
      await connection.query(`USE ${process.env.DB_NAME}`);

      const [payRes] = await connection.query(
        `
        INSERT INTO order_payments
          (order_id, user_id, payment_method_code, payment_ref, amount, currency, status, captured_at)
        VALUES (?, ?, ?, ?, ?, ?, 'captured', NOW())
      `,
        [
          orderId,
          userId,
          paymentMethodCode,
          paymentRef,
          amount,
          order.currency || CURRENCY,
        ]
      );

      const orderPaymentId = payRes.insertId;

      const newPaid = num(order.total_paid) + num(amount);
      let paymentStatus = "partial";
      if (newPaid >= num(order.grand_total)) paymentStatus = "paid";

      let newStatus = order.status;
      if (paymentStatus === "paid" && order.status === "pending_payment") {
        newStatus = "paid";
      }

      await connection.query(
        `UPDATE orders SET total_paid=?, payment_status=?, status=? WHERE id=?`,
        [newPaid, paymentStatus, newStatus, orderId]
      );

      await connection.query(
        `
        INSERT INTO order_history
          (order_id, user_id, action, from_status, to_status, note, changed_by)
        VALUES (?, ?, 'payment', ?, ?, 'Order created from cart', ?)
      `,
        [
          orderId,
          userId,
          order.status,
          newStatus,
          `Payment captured ${amount}`,
          userId,
        ]
      );

      // Auto-create invoice if newly paid
      let invoice = null;
      if (paymentStatus === "paid") {
        invoice = await checkoutModel.createInvoiceFromOrder({
          connection,
          userId,
          orderId,
        });
      }

      await connection.commit();

      return {
        order_payment_id: orderPaymentId,
        payment_status: paymentStatus,
        order_status: newStatus,
        total_paid: newPaid,
      };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /* ---------------------------------------------------
   * Create Invoice From Order (can be called independently)
   * Pass open transaction connection optionally
   * --------------------------------------------------- */
  createInvoiceFromOrder: async ({ orderId, userId, connection }) => {
    let ownConn = false;

    if (!connection) {
      connection = await pool.getConnection();
      ownConn = true;
      await connection.query(`USE ${process.env.DB_NAME}`);
    }
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      // read order
      const [orders] = await connection.query(
        `SELECT * FROM orders WHERE id=? LIMIT 1`,
        [orderId]
      );
      if (!orders.length) throw new Error("Order not found for invoice.");
      const order = orders[0];
      await connection.query(`USE ${process.env.DB_NAME}`);
      // read order_items
      const [items] = await connection.query(
        `SELECT * FROM order_items WHERE order_id=?`,
        [orderId]
      );

      // insert invoice
      const invUUID = uuidv4();
      await connection.query(`USE ${process.env.DB_NAME}`);
      const [invRes] = await connection.query(
        `
        INSERT INTO invoices
          (uuid, order_id, user_id, store_id, status, currency,
           subtotal, tax_total, discount_total, grand_total, amount_paid, amount_due, issued_at)
        VALUES (?, ?, ?, ?, 'issued', ?, ?, ?, ?, ?, ?, ?, NOW())
      `,
        [
          invUUID,
          orderId,
          userId,
          order.store_id,
          order.currency || CURRENCY,
          order.subtotal,
          order.tax_total,
          order.discount_total,
          order.grand_total,
          order.total_paid,
          Math.max(0, num(order.grand_total) - num(order.total_paid)),
        ]
      );
      const invoiceId = invRes.insertId;
      await connection.query(`USE ${process.env.STORE_DB_NAME}`);
      const storeId = order.store_id;
      const [stores] = await connection.query(
        `
                SELECT id, uuid, store_name, domain_name, store_prefix, store_suffix, location, address
                FROM stores
                WHERE id = ? AND is_deleted = FALSE
            `,
        [storeId]
      );

      // generate invoice number
      const invoiceNumber = buildInvoiceNumber({
        storePrefix: stores[0]?.store_prefix,
        invoiceId,
        store_suffix: stores[0]?.store_suffix,
      });
      await connection.query(`USE ${process.env.DB_NAME}`);
      await connection.query(
        `UPDATE invoices SET invoice_number=? WHERE id=?`,
        [invoiceNumber, invoiceId]
      );

      // insert invoice_items
      for (const it of items) {
        await connection.query(`USE ${process.env.DB_NAME}`);
        await connection.query(
          `
          INSERT INTO invoice_items
            (invoice_id, user_id, order_item_id, description, quantity, price, line_subtotal, line_total)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
          [
            invoiceId,
            userId,
            it.id,
            it.product_name,
            it.quantity,
            it.price,
            it.line_subtotal,
            it.line_total,
          ]
        );
      }

      // Mark invoice status -> paid if order already paid
      if (order.payment_status === "paid") {
        await connection.query(`USE ${process.env.DB_NAME}`);
        await connection.query(
          `UPDATE invoices SET status='paid', paid_at=NOW(), amount_due=0 WHERE id=?`,
          [invoiceId]
        );
      }

      // History
      await connection.query(`USE ${process.env.DB_NAME}`);

      await connection.query(
        `
        INSERT INTO order_history
          (order_id, user_id, action, from_status, to_status, note, changed_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
        [
          orderId,
          userId,
          `Invoice ${invoiceNumber} created.`,
          `paid`,
          `paid`,
          `Invoice Created for the user ${userId} and the Invoice # is ${invoiceNumber}`,
          userId,
        ]
      );

      if (ownConn) {
        await connection.commit();
        connection.release();
      }

      return { id: invoiceId, uuid: invUUID, invoice_number: invoiceNumber };
    } catch (err) {
      if (ownConn) {
        await connection.rollback();
        connection.release();
      }
      throw err;
    }
  },

  /* ---------------------------------------------------
   * Create Shipment (ordered/packed)
   * --------------------------------------------------- */
  createShipment: async ({ orderId, userId, shipmentData }) => {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();
      await connection.query(`USE ${process.env.DB_NAME}`);

      // Validate order
      const [orders] = await connection.query(
        `SELECT * FROM orders WHERE id = ? AND deleted_at IS NULL FOR UPDATE`,
        [orderId]
      );

      if (!orders.length) {
        await connection.rollback();
        return { error: "Order not found." };
      }

      const order = orders[0];

      if (order.status_code === "cancelled") {
        await connection.rollback();
        return { error: "Cannot create shipment for a cancelled order." };
      }

      // Generate shipment ID
      const shipmentId = uuidv4();

      // Insert shipment record
      await connection.query(
        `INSERT INTO shipments 
        (id, order_id, status_code, tracking_number, carrier, created_by, created_at) 
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
        [
          shipmentId,
          orderId,
          shipmentData.status_code || "ordered",
          shipmentData.tracking_number || null,
          shipmentData.carrier || null,
          userId,
        ]
      );

      // Insert shipment items
      if (shipmentData.items && shipmentData.items.length) {
        const shipmentItemsValues = shipmentData.items.map((item) => [
          uuidv4(),
          shipmentId,
          item.order_product_id,
          item.quantity,
        ]);

        await connection.query(
          `INSERT INTO shipment_items 
          (id, shipment_id, order_product_id, quantity) 
         VALUES ?`,
          [shipmentItemsValues]
        );
      }

      // Add order history entry
      await connection.query(
        `INSERT INTO order_histories 
        (id, order_id, action, notes, created_by, created_at) 
       VALUES (?, ?, ?, ?, ?, NOW())`,
        [
          uuidv4(),
          orderId,
          "shipment_created",
          `Shipment ${shipmentId} created with status ${
            shipmentData.status_code || "ordered"
          }`,
          userId,
        ]
      );

      await connection.commit();

      // Fetch and return shipment details
      const [shipmentDetails] = await connection.query(
        `SELECT s.*, si.order_product_id, si.quantity
       FROM shipments s
       LEFT JOIN shipment_items si ON s.id = si.shipment_id
       WHERE s.id = ?`,
        [shipmentId]
      );

      return { shipment: shipmentDetails };
    } catch (error) {
      await connection.rollback();
      console.error("Error creating shipment:", error);
      return { error: "Failed to create shipment" };
    } finally {
      connection.release();
    }
  },

  /* ---------------------------------------------------
   * Update Shipment Status (and reflect in Order)
   * --------------------------------------------------- */
  updateShipmentStatus: async ({ shipmentId, toStatus, message = null }) => {
    if (!SHIPMENT_FLOW[toStatus]) {
      return { error: `Invalid shipment status: ${toStatus}` };
    }

    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      const [ships] = await connection.query(
        `SELECT * FROM shipments WHERE id=? FOR UPDATE`,
        [shipmentId]
      );
      if (!ships.length) {
        await connection.rollback();
        return { error: "Shipment not found." };
      }
      const ship = ships[0];
      const fromStatus = ship.status;

      // validate transition
      if (!SHIPMENT_FLOW[fromStatus].includes(toStatus)) {
        await connection.rollback();
        return {
          error: `Cannot change shipment from ${fromStatus} to ${toStatus}.`,
        };
      }

      // update
      let deliveryDate = null;
      if (toStatus === "delivered") deliveryDate = new Date();

      await connection.query(
        `UPDATE shipments SET status=?, actual_delivery_date=? WHERE id=?`,
        [toStatus, deliveryDate, shipmentId]
      );

      await connection.query(
        `
        INSERT INTO shipment_events
          (shipment_id, event_status, message)
        VALUES (?, ?, ?)
      `,
        [shipmentId, toStatus, message || null]
      );

      // reflect on order
      const orderStatusMap = {
        ordered: "processing",
        packed: "processing",
        shipped: "shipped",
        out_for_delivery: "out_for_delivery",
        delivered: "delivered",
        cancelled: "cancelled",
      };
      const newOrderStatus = orderStatusMap[toStatus];

      if (newOrderStatus) {
        const [ordRows] = await connection.query(
          `SELECT id, status FROM orders WHERE id=?`,
          [ship.order_id]
        );
        if (ordRows.length) {
          const ord = ordRows[0];
          if (ord.status !== newOrderStatus) {
            await connection.query(`UPDATE orders SET status=? WHERE id=?`, [
              newOrderStatus,
              ord.id,
            ]);
            await connection.query(
              `
              INSERT INTO order_history
                (order_id, action, from_status, to_status, note)
              VALUES (?, 'status', ?, ?, ?)
            `,
              [ord.id, ord.status, newOrderStatus, `Shipment ${toStatus}`]
            );
          }
        }
      }

      await connection.commit();
      return { id: shipmentId, status: toStatus };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /* ---------------------------------------------------
   * Get Order by ID (with addresses, items, payments, invoices, shipments)
   * --------------------------------------------------- */
  getOrderById: async (orderId) => {
    const connection = await pool.getConnection();
    try {
      // order
      const [orders] = await connection.query(
        `SELECT * FROM orders WHERE id=? AND deleted_at IS NULL`,
        [orderId]
      );
      if (!orders.length) return null;
      const order = orders[0];

      const [addresses] = await connection.query(
        `SELECT * FROM order_addresses WHERE order_id=?`,
        [orderId]
      );

      const [items] = await connection.query(
        `SELECT * FROM order_items WHERE order_id=?`,
        [orderId]
      );

      const [payments] = await connection.query(
        `SELECT * FROM order_payments WHERE order_id=?`,
        [orderId]
      );

      // invoices
      const [invoices] = await connection.query(
        `SELECT * FROM invoices WHERE order_id=?`,
        [orderId]
      );

      // shipments
      const [shipments] = await connection.query(
        `SELECT * FROM shipments WHERE order_id=?`,
        [orderId]
      );

      return { ...order, addresses, items, payments, invoices, shipments };
    } finally {
      connection.release();
    }
  },

  /* Cancel Order */
  cancelOrder: async ({ orderId, note = null, changedBy = null }) => {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();
      await connection.query(`USE ${process.env.DB_NAME}`);

      const [orders] = await connection.query(
        `SELECT status FROM orders WHERE id=? FOR UPDATE`,
        [orderId]
      );
      if (!orders.length) {
        await connection.rollback();
        return { error: "Order not found." };
      }

      const fromStatus = orders[0].status;
      if (fromStatus === "cancelled" || fromStatus === "delivered") {
        await connection.rollback();
        return { error: `Cannot cancel order in status ${fromStatus}.` };
      }

      await connection.query(
        `UPDATE orders SET status='cancelled' WHERE id=?`,
        [orderId]
      );

      await connection.query(
        `
        INSERT INTO order_history
          (order_id, action, from_status, to_status, note, changed_by)
        VALUES (?, 'status', ?, 'cancelled', ?, ?)
      `,
        [orderId, fromStatus, note, changedBy]
      );

      await connection.commit();
      return { status: "cancelled" };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /* List Orders */
  listOrders: async ({ userId, storeType, status, limit = 20, offset = 0 }) => {
    const connection = await pool.getConnection();

    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      const where = ["user_id = ?", "deleted_at IS NULL"];
      const params = [userId];

      if (storeType) {
        where.push("store_type = ?");
        params.push(storeType);
      }
      if (status) {
        where.push("status = ?");
        params.push(status);
      }

      const sql = `
        SELECT * FROM orders
         WHERE ${where.join(" AND ")}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?
      `;
      params.push(Number(limit), Number(offset));

      const [rows] = await connection.query(sql, params);
      return rows;
    } catch (err) {
      throw err;
    } finally {
      connection.release();
    }
  },

  getCartById: async (cartId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.CART_DB_NAME}`);

      const [carts] = await connection.query(
        `SELECT * FROM carts WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
        [cartId]
      );
      if (!carts.length) return null;

      const cart = carts[0];
      const [items] = await connection.query(
        `SELECT
           ci.id AS cart_item_id,
           ci.cart_id,
           ci.product_id,
           ci.product_uuid,
           ci.product_variant_id,
           ci.quantity,
           ci.created_at AS item_created_at,
           ci.updated_at AS item_updated_at,
           cp.id AS cart_product_id,
           cp.image_url,
           cp.product_name,
           cp.category_name,
           cp.sku,
           cp.attribute_name,
           cp.attribute_value,
           cp.attribute_unit,
           cp.price,
           cp.created_at AS product_created_at,
           cp.updated_at AS product_updated_at
         FROM cart_items ci
         LEFT JOIN cart_products cp ON cp.cart_item_id = ci.id
         WHERE ci.cart_id = ?`,
        [cart.id]
      );

      return { ...cart, items };
    } catch (err) {
      throw err;
    } finally {
      connection.release();
    }
  },

  getInvoiceById: async (invoiceId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      // Fetch invoice
      const [invoiceRows] = await connection.query(
        `SELECT * FROM invoices WHERE id = ? AND cancelled_at IS NULL LIMIT 1`,
        [invoiceId]
      );
      if (!invoiceRows.length) return null;
      const invoice = invoiceRows[0];

      // Fetch invoice items
      const [items] = await connection.query(
        `SELECT * FROM invoice_items WHERE invoice_id = ?`,
        [invoiceId]
      );

      // Fetch related order addresses
      const [addresses] = await connection.query(
        `SELECT * FROM order_addresses WHERE order_id = ?`,
        [invoice.order_id]
      );

      invoice.invoice_items = items;
      invoice.addresses = addresses;

      return invoice;
    } finally {
      connection.release();
    }
  },
};

module.exports = checkoutModel;
