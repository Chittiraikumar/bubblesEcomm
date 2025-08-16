const { streamOrderPDF } = require("../services/pdfService");
const checkoutModel = require("../models/checkoutModel");
const path = require("path");
const fs = require("fs");

const pdfServiceController = {
  viewSaleOrderPDF: async (req, res) => {
    const { orderId } = req.params;
    const order = await checkoutModel.getOrderById(orderId);
    if (!order) return res.status(404).send("Order not found");

    streamOrderPDF(order, res);
  },

  viewInvoicePDF: async (req, res) => {
    const { invoiceId } = req.params;
    const invoice = await checkoutModel.getInvoiceById(invoiceId);
    if (!invoice) return res.status(404).send("Invoice not found");

    if (!invoice.pdf_path) return res.status(404).send("Invoice PDF not found");

    const filePath = path.join(__dirname, "../../", invoice.pdf_path);
    if (!fs.existsSync(filePath)) {
      return res.status(404).send("Invoice PDF file missing");
    }

    res.download(filePath, `Invoice-${invoice.invoice_number}.pdf`);
  },
};

module.exports = pdfServiceController;
