const seedData = [
  {
    id: "lc-001",
    project: "Dubai Creek Fit-Out",
    lcNumber: "LC-DXB-2026-001",
    supplier: "Al Noor MEP Supplies LLC",
    bank: "Emirates NBD",
    amount: 1285000,
    paidAmount: 620000,
    paymentStatus: "Partial",
    status: "Issued",
    issueDate: "2026-05-08",
    expiryDate: "2026-09-30",
    pos: [
      { ref: "PO-DCF-1007", description: "HVAC ducting and accessories", amount: 520000, status: "Paid" },
      { ref: "PO-DCF-1014", description: "Electrical containment materials", amount: 765000, status: "Pending" }
    ]
  },
  {
    id: "lc-002",
    project: "Palm District Villas",
    lcNumber: "LC-DXB-2026-002",
    supplier: "Gulf Marble & Stone Trading",
    bank: "Mashreq Bank",
    amount: 910000,
    paidAmount: 0,
    paymentStatus: "Pending",
    status: "Submitted",
    issueDate: "2026-06-01",
    expiryDate: "2026-10-15",
    pos: [
      { ref: "PO-PDV-2201", description: "Premium floor and wall stone", amount: 910000, status: "Pending" }
    ]
  },
  {
    id: "lc-003",
    project: "JAFZA Warehouse Expansion",
    lcNumber: "LC-DXB-2026-003",
    supplier: "Blue Line Steel Fabrication",
    bank: "Dubai Islamic Bank",
    amount: 1735000,
    paidAmount: 350000,
    paymentStatus: "Partial",
    status: "Amended",
    issueDate: "2026-04-17",
    expiryDate: "2026-08-20",
    pos: [
      { ref: "PO-JWE-3302", description: "Structural steel package", amount: 1235000, status: "Partial" },
      { ref: "PO-JWE-3310", description: "Roof truss addendum", amount: 500000, status: "Pending" }
    ]
  },
  {
    id: "lc-004",
    project: "Dubai Creek Fit-Out",
    lcNumber: "LC-DXB-2025-018",
    supplier: "City Glass Aluminium LLC",
    bank: "FAB",
    amount: 445000,
    paidAmount: 445000,
    paymentStatus: "Paid",
    status: "Closed",
    issueDate: "2025-11-22",
    expiryDate: "2026-02-28",
    pos: [
      { ref: "PO-DCF-0944", description: "Internal glazed partitions", amount: 445000, status: "Paid" }
    ]
  }
];

const storageKey = "dubai-local-lc-tracker-v5";
let records = normalizeRecords(JSON.parse(localStorage.getItem(storageKey) || "null") || seedData);
let activeProject = "all";
let activeLcId = records[0]?.id;
let editingLcId = null;
let dialogMode = "add";

const projectList = document.querySelector("#projectList");
const todayAmount = document.querySelector("#todayAmount");
const pageTitle = document.querySelector("#pageTitle");
const headerSummary = document.querySelector("#headerSummary");
const metrics = document.querySelector("#metrics");
const lcList = document.querySelector("#lcList");
const lcCount = document.querySelector("#lcCount");
const detailPanel = document.querySelector("#detailPanel");
const searchInput = document.querySelector("#searchInput");
const statusFilter = document.querySelector("#statusFilter");
const addLcBtn = document.querySelector("#addLcBtn");
const exportBtn = document.querySelector("#exportBtn");
const lcDialog = document.querySelector("#lcDialog");
const lcForm = document.querySelector("#lcForm");
const lcFormTitle = document.querySelector("#lcFormTitle");
const saveLcBtn = document.querySelector("#saveLcBtn");
const lcUpload = document.querySelector("#lcUpload");
const invoiceUpload = document.querySelector("#invoiceUpload");
const aiResult = document.querySelector("#aiResult");
const paymentRuleMessage = document.querySelector("#paymentRuleMessage");

const money = new Intl.NumberFormat("en-AE", {
  style: "currency",
  currency: "AED",
  maximumFractionDigits: 0
});

function normalizeRecords(items) {
  return items.map((record) => {
    const amount = Number(record.amount || 0);
    const paidAmount = Number(record.paidAmount || 0);
    const fallbackStatus = paidAmount >= amount && amount > 0 ? "Paid" : paidAmount > 0 ? "Partial" : "Pending";
    return {
      ...record,
      paidAmount,
      paymentStatus: record.paymentStatus || fallbackStatus,
      paymentUploads: (record.paymentUploads || []).map((upload) => ({
        accountsStatus: "Under Review",
        receivedDate: upload.at?.slice(0, 10) || "",
        forwardedDate: "",
        reviewDate: "",
        ...upload
      })),
      lastUpdated: record.lastUpdated || record.issueDate || new Date().toISOString(),
      history: record.history || [
        {
          at: record.issueDate || new Date().toISOString(),
          title: "LC record created",
          detail: `${record.lcNumber} added for ${record.supplier}.`
        }
      ],
      pos: (record.pos || []).map((po) => ({
        description: "Purchase order",
        status: "Pending",
        ...po,
        amount: Number(po.amount || 0)
      }))
    };
  });
}

function saveRecords() {
  localStorage.setItem(storageKey, JSON.stringify(records));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatMoney(value) {
  return money.format(Number(value || 0)).replace("AED", "AED ");
}

function pendingBalance(record) {
  return Math.max(Number(record.amount || 0) - Number(record.paidAmount || 0), 0);
}

function amendmentCount(record) {
  const historyAmendments = (record.history || []).filter((item) => {
    const text = `${item.title || ""} ${item.detail || ""}`.toLowerCase();
    return text.includes("amend") || text.includes("lc amount changed") || text.includes("expiry date changed");
  }).length;
  const statusAmendment = record.status === "Amended" ? 1 : 0;
  return Math.max(historyAmendments, statusAmendment);
}

function expiryAlert(record) {
  if (record.status === "Closed") {
    return { label: "Closed", level: "closed" };
  }

  const days = daysUntil(record.expiryDate);
  if (days === 9999) return { label: "No expiry date", level: "watch" };
  if (days < 0) return { label: `${Math.abs(days)} days overdue`, level: "danger" };
  if (days <= 15) return { label: `${days} days left`, level: "danger" };
  if (days <= 45) return { label: `${days} days left`, level: "watch" };
  return { label: "Healthy", level: "healthy" };
}

function purchaseItems(record) {
  return (record.pos || [])
    .map((po) => po.description || po.ref)
    .filter(Boolean);
}

function invoiceStatusSummary(record) {
  const initial = {
    total: 0,
    underReview: 0,
    forwarded: 0,
    approved: 0,
    returned: 0
  };

  return (record.paymentUploads || []).reduce((summary, upload) => {
    const status = upload.accountsStatus || "Under Review";
    summary.total += 1;
    if (status === "Forwarded to Accounts") summary.forwarded += 1;
    else if (status === "Approved for Payment") summary.approved += 1;
    else if (status === "Returned to Supplier") summary.returned += 1;
    else summary.underReview += 1;
    return summary;
  }, initial);
}

function getProjects() {
  return [...new Set(records.map((record) => record.project))].sort();
}

function filteredRecords() {
  const query = searchInput.value.trim().toLowerCase();
  const status = statusFilter.value;

  return records.filter((record) => {
    const projectMatch = activeProject === "all" || record.project === activeProject;
    const statusMatch = status === "all" || record.status === status;
    const haystack = [
      record.project,
      record.lcNumber,
      record.supplier,
      record.bank,
      record.status,
      record.paymentStatus,
      ...record.pos.flatMap((po) => [po.ref, po.description, po.status])
    ]
      .join(" ")
      .toLowerCase();
    return projectMatch && statusMatch && (!query || haystack.includes(query));
  });
}

function renderProjects() {
  const projects = getProjects();
  const openAmount = records
    .filter((record) => record.status !== "Closed")
    .reduce((sum, record) => sum + pendingBalance(record), 0);

  todayAmount.textContent = formatMoney(openAmount);
  projectList.innerHTML = [
    projectButton("all", "All projects", records.length),
    ...projects.map((project) => {
      const count = records.filter((record) => record.project === project).length;
      return projectButton(project, project, count);
    })
  ].join("");

  document.querySelectorAll(".project-tab").forEach((button) => {
    button.addEventListener("click", () => {
      activeProject = button.dataset.project;
      activeLcId = filteredRecords()[0]?.id;
      render();
    });
  });
}

function projectButton(project, label, count) {
  const activeClass = activeProject === project ? " active" : "";
  return `
    <button class="project-tab${activeClass}" type="button" data-project="${escapeHtml(project)}">
      <span>${escapeHtml(label)}</span>
      <small>${count}</small>
    </button>
  `;
}

function renderMetrics(currentRecords) {
  const totalValue = currentRecords.reduce((sum, record) => sum + Number(record.amount), 0);
  const paidValue = currentRecords.reduce((sum, record) => sum + Number(record.paidAmount || 0), 0);
  const pendingValue = currentRecords.reduce((sum, record) => sum + pendingBalance(record), 0);
  const expiringSoon = currentRecords.filter((record) => daysUntil(record.expiryDate) <= 45 && record.status !== "Closed").length;

  metrics.innerHTML = [
    metricCard("LC value", formatMoney(totalValue), "Total selected project value"),
    metricCard("Paid", formatMoney(paidValue), "Supplier payments completed"),
    metricCard("Pending", formatMoney(pendingValue), "Balance still payable"),
    metricCard("Due soon", expiringSoon, "Expiring within 45 days")
  ].join("");
}

function renderHeaderSummary(currentRecords) {
  const totalLc = currentRecords.length;
  const amendmentTotal = currentRecords.reduce((sum, record) => sum + amendmentCount(record), 0);
  const alertCount = currentRecords.filter((record) => {
    const alert = expiryAlert(record);
    return alert.level === "danger" || alert.level === "watch";
  }).length;
  const poItems = currentRecords.reduce((sum, record) => sum + purchaseItems(record).length, 0);

  headerSummary.innerHTML = [
    summaryPill("Total LC", totalLc),
    summaryPill("Amendments", amendmentTotal),
    summaryPill("Expiry alerts", alertCount),
    summaryPill("PO items", poItems)
  ].join("");
}

function summaryPill(label, value) {
  return `
    <div class="summary-pill">
      <small>${escapeHtml(label)}</small>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function metricCard(label, value, caption) {
  return `
    <article class="metric">
      <p class="eyebrow">${escapeHtml(label)}</p>
      <strong>${escapeHtml(value)}</strong>
      <span>${escapeHtml(caption)}</span>
    </article>
  `;
}

function renderLcList(currentRecords) {
  lcCount.textContent = `${currentRecords.length} ${currentRecords.length === 1 ? "record" : "records"}`;

  if (!currentRecords.length) {
    lcList.innerHTML = `<div class="empty-state">No LC records match the current filters.</div>`;
    detailPanel.innerHTML = `<div class="empty-state">Select another project or add a new LC.</div>`;
    return;
  }

  if (!currentRecords.some((record) => record.id === activeLcId)) {
    activeLcId = currentRecords[0].id;
  }

  lcList.innerHTML = currentRecords.map(renderLcCard).join("");
  document.querySelectorAll(".lc-card").forEach((button) => {
    button.addEventListener("click", () => {
      activeLcId = button.dataset.id;
      render();
    });
  });
}

function renderLcCard(record) {
  const activeClass = record.id === activeLcId ? " active" : "";
  const alert = expiryAlert(record);
  const items = purchaseItems(record);
  return `
    <button class="lc-card${activeClass}" type="button" data-id="${escapeHtml(record.id)}">
      <div class="lc-row">
        <div>
          <strong>${escapeHtml(record.lcNumber)}</strong>
          <p>${escapeHtml(record.supplier)}</p>
        </div>
        ${statusPill(record.status)}
      </div>
      <div class="meta-grid">
        <span><small>Project</small>${escapeHtml(record.project)}</span>
        <span><small>LC amount</small>${escapeHtml(formatMoney(record.amount))}</span>
        <span><small>Pending</small>${escapeHtml(formatMoney(pendingBalance(record)))}</span>
        <span><small>Amendments</small>${escapeHtml(amendmentCount(record))}</span>
        <span><small>Expiry alert</small>${alertPill(alert)}</span>
        <span><small>PO items</small>${escapeHtml(items.length)}</span>
      </div>
      <div class="purchase-preview">
        <small>Purchase items</small>
        <span>${escapeHtml(items.slice(0, 3).join(" | ") || "No PO items linked")}</span>
      </div>
    </button>
  `;
}

function renderDetails(currentRecords) {
  const record = currentRecords.find((item) => item.id === activeLcId);

  if (!record) {
    detailPanel.innerHTML = `<div class="empty-state">Choose an LC to see supplier, bank, expiry, payment, and PO details.</div>`;
    return;
  }

  const poTotal = record.pos.reduce((sum, po) => sum + Number(po.amount), 0);
  detailPanel.innerHTML = `
    <div class="section-heading">
      <div>
        <p class="eyebrow">LC detail</p>
        <h3>${escapeHtml(record.lcNumber)}</h3>
      </div>
      <div class="detail-actions">
        ${statusPill(record.status)}
        <button class="ghost-button edit-lc-btn" type="button" data-id="${escapeHtml(record.id)}">Edit LC</button>
        <button class="ghost-button amendment-lc-btn" type="button" data-id="${escapeHtml(record.id)}">Make Amendment</button>
        <button class="primary-action payment-lc-btn" type="button" data-id="${escapeHtml(record.id)}">Update Payment</button>
      </div>
    </div>
    <p>${escapeHtml(record.supplier)} backed by ${escapeHtml(record.bank)}</p>

    <div class="payment-strip">
      <div>
        <p class="eyebrow">Payment status</p>
        ${paymentPill(record.paymentStatus)}
      </div>
      <div>
        <small>Paid</small>
        <strong>${escapeHtml(formatMoney(record.paidAmount))}</strong>
      </div>
      <div>
        <small>Pending balance</small>
        <strong>${escapeHtml(formatMoney(pendingBalance(record)))}</strong>
      </div>
    </div>

    <div class="section-heading invoice-heading">
      <div>
        <p class="eyebrow">Payment upload log</p>
        <h3>LC invoice history</h3>
      </div>
    </div>
    <div class="invoice-list">
      ${renderInvoiceSummary(record)}
      ${renderPaymentUploads(record)}
    </div>

    <div class="detail-fields">
      ${detailField("Project", record.project)}
      ${detailField("LC amount", formatMoney(record.amount))}
      ${detailField("Issue date", readableDate(record.issueDate))}
      ${detailField("Expiry date", readableDate(record.expiryDate))}
      ${detailField("Expiry alert", expiryAlert(record).label)}
      ${detailField("Amendments", amendmentCount(record))}
      ${detailField("PO total", formatMoney(poTotal))}
    </div>

    <div class="section-heading">
      <div>
        <p class="eyebrow">PO tracker</p>
        <h3>Linked purchase orders</h3>
      </div>
    </div>
    <div class="purchase-items">
      ${renderPurchaseItems(record)}
    </div>
    <div class="po-list">
      ${record.pos.map(renderPo).join("")}
    </div>

    <div class="section-heading history-heading">
      <div>
        <p class="eyebrow">Log history</p>
        <h3>Recent activity</h3>
      </div>
    </div>
    <div class="history-list">
      ${renderHistory(record)}
    </div>
  `;

  const editButton = detailPanel.querySelector(".edit-lc-btn");
  const amendmentButton = detailPanel.querySelector(".amendment-lc-btn");
  const paymentButton = detailPanel.querySelector(".payment-lc-btn");
  editButton?.addEventListener("click", () => openEditDialog(record.id));
  amendmentButton?.addEventListener("click", () => openAmendmentDialog(record.id));
  paymentButton?.addEventListener("click", () => openPaymentDialog(record.id));
}

function detailField(label, value) {
  return `<div class="detail-field"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div>`;
}

function renderPo(po) {
  return `
    <div class="po-item">
      <div>
        <strong>${escapeHtml(po.ref)}</strong>
        <span>${escapeHtml(po.description)}</span>
      </div>
      <div>
        <strong>${escapeHtml(formatMoney(po.amount))}</strong>
        <div>${poStatus(po.status)}</div>
      </div>
    </div>
  `;
}

function renderPurchaseItems(record) {
  const items = purchaseItems(record);
  if (!items.length) return `<span class="item-chip">No purchase items linked</span>`;
  return items.map((item) => `<span class="item-chip">${escapeHtml(item)}</span>`).join("");
}

function renderPaymentUploads(record) {
  const uploads = [...(record.paymentUploads || [])].sort((a, b) => new Date(b.at) - new Date(a.at));
  if (!uploads.length) {
    return `<div class="empty-state">No payment invoices uploaded yet.</div>`;
  }

  return uploads
    .map((upload) => `
      <article class="invoice-item">
        <div>
          <strong>${escapeHtml(upload.fileName)}</strong>
          <span>${escapeHtml(upload.paymentStatus)} payment, ${escapeHtml(formatMoney(upload.paidAmount))} paid</span>
          <span>${escapeHtml(upload.accountsStatus || "Under Review")}</span>
          <span>Received: ${escapeHtml(readableDate(upload.receivedDate))}</span>
          <span>Forwarded: ${escapeHtml(readableDate(upload.forwardedDate))}</span>
          <span>Review: ${escapeHtml(readableDate(upload.reviewDate))}</span>
          <time>${escapeHtml(readableDateTime(upload.at))}</time>
        </div>
        <a class="invoice-link" href="${escapeHtml(upload.dataUrl)}" target="_blank" rel="noopener" download="${escapeHtml(upload.fileName)}">View invoice</a>
      </article>
    `)
    .join("");
}

function renderInvoiceSummary(record) {
  const summary = invoiceStatusSummary(record);
  return `
    <div class="invoice-summary">
      <div><small>Total invoices</small><strong>${summary.total}</strong></div>
      <div><small>Under review</small><strong>${summary.underReview}</strong></div>
      <div><small>Forwarded</small><strong>${summary.forwarded}</strong></div>
      <div><small>Approved</small><strong>${summary.approved}</strong></div>
    </div>
  `;
}

function renderHistory(record) {
  const history = [...(record.history || [])].sort((a, b) => new Date(b.at) - new Date(a.at));
  if (!history.length) {
    return `<div class="empty-state">No changes logged yet.</div>`;
  }

  return history
    .slice(0, 8)
    .map((item) => `
      <article class="history-item">
        <div>
          <strong>${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.detail)}</span>
        </div>
        <time>${escapeHtml(readableDateTime(item.at))}</time>
      </article>
    `)
    .join("");
}

function statusPill(status) {
  return `<span class="status-pill ${escapeHtml(status).toLowerCase()}">${escapeHtml(status)}</span>`;
}

function paymentPill(status) {
  return `<span class="payment-pill ${escapeHtml(status).toLowerCase()}">${escapeHtml(status)}</span>`;
}

function poStatus(status) {
  return `<span class="po-status ${escapeHtml(status).toLowerCase()}">${escapeHtml(status)}</span>`;
}

function alertPill(alert) {
  return `<span class="alert-pill ${escapeHtml(alert.level)}">${escapeHtml(alert.label)}</span>`;
}

function daysUntil(dateString) {
  if (!dateString) return 9999;
  const oneDay = 1000 * 60 * 60 * 24;
  return Math.ceil((new Date(dateString) - new Date()) / oneDay);
}

function expiryText(record) {
  if (record.status === "Closed") return "Closed";
  const days = daysUntil(record.expiryDate);
  if (days === 9999) return "Not set";
  if (days < 0) return `${Math.abs(days)} days overdue`;
  return `${days} days`;
}

function readableDate(dateString) {
  if (!dateString) return "Not set";
  return new Intl.DateTimeFormat("en-AE", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(dateString));
}

function readableDateTime(dateString) {
  if (!dateString) return "Not set";
  return new Intl.DateTimeFormat("en-AE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(dateString));
}

function setFormValue(name, value) {
  if (value === undefined || value === null || value === "") return false;
  const field = lcForm.elements[name];
  if (!field) return false;
  field.value = value;
  return true;
}

function setPaymentRuleMessage(message, tone = "info") {
  paymentRuleMessage.textContent = message;
  paymentRuleMessage.dataset.tone = tone;
}

function paymentChanged(existingRecord, nextRecord) {
  if (dialogMode === "payment") return true;
  if (!existingRecord) return Number(nextRecord.paidAmount || 0) > 0 || nextRecord.paymentStatus !== "Pending";
  return (
    Number(existingRecord.paidAmount || 0) !== Number(nextRecord.paidAmount || 0) ||
    existingRecord.paymentStatus !== nextRecord.paymentStatus
  );
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(file);
  });
}

function openAddDialog() {
  editingLcId = null;
  dialogMode = "add";
  lcForm.reset();
  lcFormTitle.textContent = "Add local LC";
  saveLcBtn.textContent = "Save LC";
  aiResult.textContent = "No document uploaded yet.";
  setPaymentRuleMessage("Upload an LC invoice whenever paid amount or payment status is updated. Add invoice dates and accounts status for the transaction log.");
  lcUpload.value = "";
  invoiceUpload.value = "";
  lcDialog.showModal();
}

function fillDialogFromRecord(record) {
  const firstPo = record.pos[0] || {};
  setFormValue("project", record.project);
  setFormValue("lcNumber", record.lcNumber);
  setFormValue("supplier", record.supplier);
  setFormValue("bank", record.bank);
  setFormValue("amount", record.amount);
  setFormValue("status", record.status);
  setFormValue("paymentStatus", record.paymentStatus);
  setFormValue("paidAmount", record.paidAmount);
  setFormValue("issueDate", record.issueDate);
  setFormValue("expiryDate", record.expiryDate);
  setFormValue("poRef", firstPo.ref);
  setFormValue("poAmount", firstPo.amount);
  setFormValue("invoiceReceivedDate", new Date().toISOString().slice(0, 10));
  setFormValue("invoiceAccountsStatus", "Under Review");
  setFormValue("invoiceForwardedDate", "");
  setFormValue("invoiceReviewDate", new Date().toISOString().slice(0, 10));
}

function openEditDialog(id, mode = "edit") {
  const record = records.find((item) => item.id === id);
  if (!record) return;

  editingLcId = id;
  dialogMode = mode;
  lcForm.reset();
  lcFormTitle.textContent = mode === "payment" ? `Update payment - ${record.lcNumber}` : mode === "amendment" ? `Make amendment - ${record.lcNumber}` : `Edit ${record.lcNumber}`;
  saveLcBtn.textContent = mode === "payment" ? "Save Payment" : mode === "amendment" ? "Save Amendment" : "Update LC";
  aiResult.textContent = mode === "amendment" ? "Upload amended LC document to refresh fields, or edit manually." : "Upload a revised LC document to refresh the fields, or edit manually.";
  setPaymentRuleMessage(mode === "payment" ? "Payment updates require an LC invoice, received date, and accounts status." : "If you update the payment, attach the LC invoice before saving.");
  lcUpload.value = "";
  invoiceUpload.value = "";
  fillDialogFromRecord(record);

  if (mode === "amendment") {
    setFormValue("status", "Amended");
  }

  lcDialog.showModal();
}

function openAmendmentDialog(id) {
  openEditDialog(id, "amendment");
}

function openPaymentDialog(id) {
  openEditDialog(id, "payment");
}

function buildRecordFromForm(existingRecord) {
  const data = new FormData(lcForm);
  const amount = Number(data.get("amount"));
  const paidAmount = Number(data.get("paidAmount") || 0);
  const firstPo = existingRecord?.pos?.[0] || {};
  return {
    id: existingRecord?.id || `lc-${Date.now()}`,
    project: data.get("project").trim(),
    lcNumber: data.get("lcNumber").trim(),
    supplier: data.get("supplier").trim(),
    bank: data.get("bank").trim(),
    amount,
    paidAmount,
    paymentStatus: data.get("paymentStatus") || inferPaymentStatus(paidAmount, amount),
    status: data.get("status"),
    issueDate: data.get("issueDate"),
    expiryDate: data.get("expiryDate"),
    lastUpdated: new Date().toISOString(),
    history: existingRecord?.history || [],
    paymentUploads: existingRecord?.paymentUploads || [],
    pos: [
      {
        ...firstPo,
        ref: data.get("poRef").trim(),
        description: firstPo.description || "Initial purchase order",
        amount: Number(data.get("poAmount")),
        status: paidAmount >= amount && amount > 0 ? "Paid" : paidAmount > 0 ? "Partial" : "Pending"
      },
      ...(existingRecord?.pos || []).slice(1)
    ]
  };
}

function describeChanges(before, after) {
  if (!before) {
    return [`Created LC ${after.lcNumber} with pending balance ${formatMoney(pendingBalance(after))}.`];
  }

  const changes = [];
  const watchedFields = [
    ["project", "Project"],
    ["lcNumber", "LC number"],
    ["supplier", "Supplier"],
    ["bank", "Bank"],
    ["amount", "LC amount"],
    ["status", "LC status"],
    ["paymentStatus", "Payment status"],
    ["paidAmount", "Paid amount"],
    ["issueDate", "Issue date"],
    ["expiryDate", "Expiry date"]
  ];

  watchedFields.forEach(([key, label]) => {
    if (String(before[key] ?? "") !== String(after[key] ?? "")) {
      const beforeValue = key.toLowerCase().includes("amount") ? formatMoney(before[key]) : before[key] || "blank";
      const afterValue = key.toLowerCase().includes("amount") ? formatMoney(after[key]) : after[key] || "blank";
      changes.push(`${label} changed from ${beforeValue} to ${afterValue}.`);
    }
  });

  const beforePo = before.pos?.[0] || {};
  const afterPo = after.pos?.[0] || {};
  if (String(beforePo.ref || "") !== String(afterPo.ref || "")) {
    changes.push(`PO reference changed from ${beforePo.ref || "blank"} to ${afterPo.ref || "blank"}.`);
  }
  if (Number(beforePo.amount || 0) !== Number(afterPo.amount || 0)) {
    changes.push(`PO amount changed from ${formatMoney(beforePo.amount)} to ${formatMoney(afterPo.amount)}.`);
  }

  if (Number(before.paidAmount || 0) !== Number(after.paidAmount || 0) || before.paymentStatus !== after.paymentStatus) {
    changes.unshift(
      `Payment updated: ${formatMoney(before.paidAmount)} paid / ${formatMoney(pendingBalance(before))} pending to ${formatMoney(after.paidAmount)} paid / ${formatMoney(pendingBalance(after))} pending.`
    );
  }

  return [...new Set(changes)];
}

function addHistory(record, title, detail) {
  return {
    ...record,
    history: [
      {
        at: new Date().toISOString(),
        title,
        detail
      },
      ...(record.history || [])
    ]
  };
}

function extractField(text, labels) {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = text.match(new RegExp(`${escaped}\\s*[:#-]?\\s*([^\\n\\r,;|]+)`, "i"));
    if (match?.[1]) return match[1].trim();
  }
  return "";
}

function extractAmount(text) {
  const direct = extractField(text, ["LC Amount", "Amount", "Value", "Credit Amount"]);
  const source = direct || text;
  const match = source.match(/(?:AED|Dhs\.?|Dirhams)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  return match ? match[1].replaceAll(",", "") : "";
}

function extractDate(text, labels) {
  const raw = extractField(text, labels);
  const match = raw.match(/\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/);
  if (!match) return "";
  const value = match[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts = value.split(/[/-]/).map(Number);
  const year = parts[2] < 100 ? 2000 + parts[2] : parts[2];
  const month = String(parts[1]).padStart(2, "0");
  const day = String(parts[0]).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function inferPaymentStatus(paidAmount, amount) {
  if (paidAmount >= amount && amount > 0) return "Paid";
  if (paidAmount > 0) return "Partial";
  return "Pending";
}

async function handleUpload(file) {
  aiResult.textContent = "Reading document and extracting LC fields...";
  const text = await file.text();
  const normalized = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const lcText = text.includes("\n") ? text : normalized;
  const amount = Number(extractAmount(lcText) || 0);
  const paidAmount = Number(extractField(lcText, ["Paid Amount", "Paid", "Payment Made"])?.replace(/[^0-9.]/g, "") || 0);
  const extracted = {
    project: extractField(lcText, ["Project", "Project Name", "Job"]),
    lcNumber: extractField(lcText, ["LC Number", "LC No", "Letter of Credit", "Credit No"]),
    supplier: extractField(lcText, ["Supplier", "Beneficiary", "Vendor"]),
    bank: extractField(lcText, ["Bank", "Issuing Bank", "Opening Bank"]),
    amount: amount || "",
    status: extractField(lcText, ["Status", "LC Status"]) || "Draft",
    paymentStatus: extractField(lcText, ["Payment Status"]) || inferPaymentStatus(paidAmount, amount),
    paidAmount: paidAmount || 0,
    issueDate: extractDate(lcText, ["Issue Date", "Opening Date", "Date of Issue"]),
    expiryDate: extractDate(lcText, ["Expiry Date", "Expiry", "Valid Until"]),
    poRef: extractField(lcText, ["PO", "PO Number", "Purchase Order", "PO Ref"]),
    poAmount: Number(extractField(lcText, ["PO Amount", "Purchase Order Amount"])?.replace(/[^0-9.]/g, "") || amount || 0)
  };

  let filled = 0;
  Object.entries(extracted).forEach(([name, value]) => {
    if (setFormValue(name, value)) filled += 1;
  });

  const found = Object.entries(extracted)
    .filter(([, value]) => value !== "" && value !== 0)
    .map(([key, value]) => `${key}: ${value}`);

  aiResult.innerHTML = filled
    ? `<strong>Filled ${filled} fields.</strong><span>${escapeHtml(found.slice(0, 6).join(" | "))}</span>`
    : `<strong>No clear fields found.</strong><span>Try a text, CSV, JSON, or HTML LC document with labels like LC Number, Supplier, Bank, Amount, PO Number.</span>`;
}

function buildExportRows(currentRecords) {
  const rows = [[
    "Project",
    "LC Number",
    "Supplier",
    "Bank",
    "LC Status",
    "Payment Status",
    "Amendment Count",
    "Expiry Alert",
    "LC Amount AED",
    "Paid Amount AED",
    "Pending Balance AED",
    "Invoice Uploads",
    "Latest Invoice",
    "Latest Invoice Accounts Status",
    "Latest Invoice Received Date",
    "Latest Invoice Forwarded Date",
    "Latest Invoice Review Date",
    "Last Updated",
    "Issue Date",
    "Expiry Date",
    "PO Reference",
    "PO Description",
    "PO Amount AED",
    "PO Status"
  ]];

  currentRecords.forEach((record) => {
    const poRows = record.pos.length ? record.pos : [{ ref: "", description: "", amount: "", status: "" }];
    poRows.forEach((po) => {
      rows.push([
        record.project,
        record.lcNumber,
        record.supplier,
        record.bank,
        record.status,
        record.paymentStatus,
        amendmentCount(record),
        expiryAlert(record).label,
        record.amount,
        record.paidAmount,
        pendingBalance(record),
        (record.paymentUploads || []).length,
        record.paymentUploads?.[0]?.fileName || "",
        record.paymentUploads?.[0]?.accountsStatus || "",
        record.paymentUploads?.[0]?.receivedDate || "",
        record.paymentUploads?.[0]?.forwardedDate || "",
        record.paymentUploads?.[0]?.reviewDate || "",
        record.lastUpdated,
        record.issueDate,
        record.expiryDate,
        po.ref,
        po.description,
        po.amount,
        po.status
      ]);
    });
  });

  return rows;
}

function exportExcel() {
  const rows = buildExportRows(filteredRecords());
  const table = rows
    .map((row, index) => {
      const tag = index === 0 ? "th" : "td";
      return `<tr>${row.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join("")}</tr>`;
    })
    .join("");
  const html = `<!doctype html><html><head><meta charset="UTF-8"></head><body><table>${table}</table></body></html>`;
  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `dubai-lc-tracker-${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function render() {
  renderProjects();
  const currentRecords = filteredRecords();
  pageTitle.textContent = activeProject === "all" ? "All projects" : activeProject;
  renderHeaderSummary(currentRecords);
  renderMetrics(currentRecords);
  renderLcList(currentRecords);
  renderDetails(currentRecords);
}

addLcBtn.addEventListener("click", openAddDialog);

lcForm.addEventListener("submit", async (event) => {
  if (event.submitter?.value === "cancel") {
    editingLcId = null;
    return;
  }
  event.preventDefault();

  const existingRecord = records.find((item) => item.id === editingLcId);
  const nextRecord = buildRecordFromForm(existingRecord);
  const data = new FormData(lcForm);
  const invoiceFile = invoiceUpload.files?.[0];
  const needsInvoice = paymentChanged(existingRecord, nextRecord);

  if (needsInvoice && !invoiceFile) {
    setPaymentRuleMessage("LC invoice is required before saving a payment update.", "error");
    return;
  }

  let recordForSave = nextRecord;
  if (invoiceFile) {
    const dataUrl = await readFileAsDataUrl(invoiceFile);
    const uploadedInvoice = {
      at: new Date().toISOString(),
      fileName: invoiceFile.name,
      mimeType: invoiceFile.type || "application/octet-stream",
      size: invoiceFile.size,
      dataUrl,
      paidAmount: nextRecord.paidAmount,
      paymentStatus: nextRecord.paymentStatus,
      accountsStatus: data.get("invoiceAccountsStatus") || "Under Review",
      receivedDate: data.get("invoiceReceivedDate") || new Date().toISOString().slice(0, 10),
      forwardedDate: data.get("invoiceForwardedDate") || "",
      reviewDate: data.get("invoiceReviewDate") || ""
    };

    recordForSave = {
      ...nextRecord,
      paymentUploads: [uploadedInvoice, ...(nextRecord.paymentUploads || [])]
    };
  }

  const changes = describeChanges(existingRecord, recordForSave);
  if (invoiceFile) {
    changes.unshift(`LC invoice uploaded: ${invoiceFile.name}.`);
  }
  const title = existingRecord
    ? dialogMode === "payment"
      ? "Payment transaction updated"
      : dialogMode === "amendment"
        ? "LC amendment recorded"
        : "LC record updated"
    : "LC record created";
  const detail = changes.length ? changes.join(" ") : "Saved without field changes.";
  const recordWithHistory = addHistory(recordForSave, title, detail);

  if (existingRecord) {
    records = records.map((record) => (record.id === editingLcId ? recordWithHistory : record));
  } else {
    records = [recordWithHistory, ...records];
  }

  activeProject = recordWithHistory.project;
  activeLcId = recordWithHistory.id;
  editingLcId = null;
  saveRecords();
  lcDialog.close();
  render();
});

lcUpload.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    await handleUpload(file);
  } catch (error) {
    aiResult.innerHTML = `<strong>Could not read the document.</strong><span>${escapeHtml(error.message)}</span>`;
  }
});

exportBtn.addEventListener("click", exportExcel);
searchInput.addEventListener("input", render);
statusFilter.addEventListener("change", render);

render();
