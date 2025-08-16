// controllers/pdfServiceController.js
const { streamOrderPDF, streamInvoicePDF } = require("../services/pdfService");
const checkoutModel = require("../models/checkoutModel");

const pdfServiceController = {
  // Sale Order PDF (stream)
  viewSaleOrderPDF: async (req, res) => {
    console.log("Streaming Sale Order PDF");
    const { orderId } = req.params;
    const order = await checkoutModel.getOrderById(orderId);
    if (!order) return res.status(404).send("Order not found");
    streamOrderPDF(order, res); // ✅ correct function
  },

  // Invoice PDF (stream)
  viewInvoicePDF: async (req, res) => {
    console.log("Streaming Invoice PDF");
    const { invoiceId } = req.params;
    const invoice = await checkoutModel.getInvoiceById(invoiceId);
    if (!invoice) return res.status(404).send("Invoice not found");
    streamInvoicePDF(invoice, res); // ✅ correct function
  },
};

module.exports = pdfServiceController;
