// services/pdfService.js
const PDFDocument = require("pdfkit");

// Helper to format currency
function formatCurrency(amount, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(
    amount
  );
}

// Draw table row helper
function tableRow(doc, y, c1, c2, c3, c4, c5) {
  doc
    .fontSize(10)
    .text(c1, 50, y, { width: 150 })
    .text(c2, 200, y, { width: 60, align: "right" })
    .text(c3, 270, y, { width: 60, align: "right" })
    .text(c4, 340, y, { width: 60, align: "right" })
    .text(c5, 410, y, { width: 80, align: "right" });
}

// Header branding
function addBrandHeader(doc, title, storeName) {
  doc
    .fillColor("#333")
    .fontSize(22)
    .text(storeName || "Your Store Name", { align: "center" })
    .moveDown(0.2)
    .fontSize(14)
    .text(title, { align: "center", underline: true })
    .moveDown(1);
}

// Footer
function addFooter(doc) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .fontSize(8)
      .fillColor("#999")
      .text(`Generated on: ${new Date().toLocaleString()}`, 50, 750, {
        align: "left",
      })
      .text(`Page ${i + 1} of ${range.count}`, 0, 750, { align: "right" });
  }
}

// Generate and stream PDF
function streamPDF(data, res, type = "order") {
  const doc = new PDFDocument({ margin: 50 });

  // Set response headers for PDF download
  const fileName =
    type === "order"
      ? `SaleOrder-${data.order_number}.pdf`
      : `Invoice-${data.invoice_number}.pdf`;

  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.setHeader("Content-Type", "application/pdf");

  // Pipe PDF directly to the response
  doc.pipe(res);

  // Store details
  const storeName = data.store?.store_name || "Your Store";

  addBrandHeader(
    doc,
    type === "order"
      ? `Sale Order #${data.order_number}`
      : `Invoice #${data.invoice_number}`,
    storeName
  );

  // Customer details
  const shipping =
    data.addresses?.find((a) => a.address_type === "shipping") || {};
  const billing =
    data.addresses?.find((a) => a.address_type === "billing") || {};

  doc
    .fontSize(12)
    .fillColor("#000")
    .text("Customer Details:", 50)
    .fontSize(10)
    .text(`Name: ${shipping.contact_name || ""}`)
    .text(`Phone: ${shipping.phone || ""}`)
    .text(`Email: ${shipping.email || ""}`)
    .text(
      `Address: ${shipping.addr_line1 || ""}, ${shipping.city || ""}, ${
        shipping.state || ""
      } - ${shipping.postal_code || ""}`
    )
    .moveDown(0.5)
    .text("Billing Address:", 300)
    .fontSize(10)
    .text(`Name: ${billing.contact_name || ""}`, 300)
    .text(`Phone: ${billing.phone || ""}`, 300)
    .text(`Email: ${billing.email || ""}`, 300)
    .text(
      `Address: ${billing.addr_line1 || ""}, ${billing.city || ""}, ${
        billing.state || ""
      } - ${billing.postal_code || ""}`,
      300
    )
    .moveDown(1);

  // Table Header
  let tableTop = doc.y + 20;
  doc
    .fontSize(10)
    .fillColor("#000")
    .text("Item", 50, tableTop, { bold: true })
    .text("Qty", 200, tableTop, { align: "right" })
    .text("Price", 270, tableTop, { align: "right" })
    .text("Subtotal", 340, tableTop, { align: "right" })
    .text("Total", 410, tableTop, { align: "right" });

  doc
    .moveTo(50, tableTop + 15)
    .lineTo(500, tableTop + 15)
    .stroke();

  // Table Rows
  let y = tableTop + 25;
  const items = type === "order" ? data.items : data.invoice_items;
  items.forEach((item) => {
    tableRow(
      doc,
      y,
      item.product_name || item.description,
      item.quantity,
      formatCurrency(item.price),
      formatCurrency(item.line_subtotal),
      formatCurrency(item.line_total)
    );
    y += 20;
  });

  // Totals
  doc.moveDown(2);
  doc
    .fontSize(12)
    .text(`Subtotal: ${formatCurrency(data.subtotal)}`, { align: "right" })
    .text(`Tax: ${formatCurrency(data.tax_total)}`, { align: "right" })
    .text(`Discount: ${formatCurrency(data.discount_total)}`, {
      align: "right",
    })
    .moveDown(0.5)
    .fontSize(14)
    .fillColor("#d9534f")
    .text(`Grand Total: ${formatCurrency(data.grand_total)}`, {
      align: "right",
      bold: true,
    })
    .fillColor("#000");

  // Footer
  addFooter(doc);

  // Finalize PDF
  doc.end();
}

// Public functions for controller
function streamOrderPDF(orderData, res) {
  return streamPDF(orderData, res, "order");
}

function streamInvoicePDF(invoiceData, res) {
  return streamPDF(invoiceData, res, "invoice");
}

module.exports = {
  streamOrderPDF,
  streamInvoicePDF,
};
