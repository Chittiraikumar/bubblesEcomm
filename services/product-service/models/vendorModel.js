const pool = require("../database/db-config");

const vendorModel = {
  createVendor: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO vendors (name, contact_info, status) VALUES (?, ?, ?)`,
      [data.name, data.contact_info, 'pending']
    );
    return { vendorId: result.insertId };
  },

  getAllVendors: async () => {
    const [vendors] = await pool.query(`SELECT * FROM vendors WHERE status != 'deleted'`);
    return vendors;
  },

  getVendorById: async (id) => {
    const [vendors] = await pool.query(`SELECT * FROM vendors WHERE id = ?`, [id]);
    return vendors[0] || null;
  },

  updateVendor: async (id, data) => {
    const [result] = await pool.query(
      `UPDATE vendors SET name = ?, contact_info = ? WHERE id = ?`,
      [data.name, data.contact_info, id]
    );
    return result.affectedRows > 0;
  },

  deleteVendor: async (id, deletedBy) => {
    const [result] = await pool.query(
      `UPDATE vendors SET status = 'deleted', deleted_by = ?, deleted_at = NOW() WHERE id = ?`,
      [deletedBy, id]
    );
    return result.affectedRows > 0;
  },

  approveVendor: async (id, approvedBy) => {
    const [result] = await pool.query(
      `UPDATE vendors SET status = 'approved' WHERE id = ? AND status = 'pending'`,
      [id]
    );

    if (result.affectedRows === 0) return false;

    await pool.query(
      `INSERT INTO vendor_approvals (vendor_id, action, action_by) VALUES (?, ?, ?)`,
      [id, 'approved', approvedBy]
    );

    return true;
  },

  rejectVendor: async (id, rejectedBy, reason = "") => {
    const [result] = await pool.query(
      `UPDATE vendors SET status = 'rejected' WHERE id = ? AND status = 'pending'`,
      [id]
    );

    if (result.affectedRows === 0) return false;

    await pool.query(
      `INSERT INTO vendor_approvals (vendor_id, action, action_by, reason) VALUES (?, ?, ?, ?)`,
      [id, 'rejected', rejectedBy, reason]
    );

    return true;
  },

  getVendorApprovalHistory: async (vendorId) => {
    const [history] = await pool.query(
      `SELECT va.*, u.name AS action_by_user
       FROM vendor_approvals va
       LEFT JOIN users u ON va.action_by = u.id
       WHERE va.vendor_id = ?
       ORDER BY va.action_at DESC`,
      [vendorId]
    );
  
    return history;
  },
  

};

module.exports = vendorModel;
