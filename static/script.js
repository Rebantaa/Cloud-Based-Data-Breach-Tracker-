const menuItems = document.querySelectorAll(".menu-item[data-page]");
const pages = document.querySelectorAll(".page");
const pageTitle = document.getElementById("pageTitle");
const topActionBtn = document.getElementById("topActionBtn");
const breachTableBody = document.getElementById("breachTableBody");
const statsGrid = document.getElementById("statsGrid");
const regulationOptions = document.getElementById("regulationOptions");
const regGrid = document.getElementById("regGrid");
const filterButtons = document.querySelectorAll(".tab-btn");
const breachForm = document.getElementById("breachForm");
const cancelBtn = document.getElementById("cancelBtn");
const backToDashboardBtn = document.getElementById("backToDashboardBtn");
const uploadEvidenceBtn = document.getElementById("uploadEvidenceBtn");

let currentFilter = "all";
let breaches = [];
let regulations = {};
let activeDetailBreachId = null;

function showPage(pageName) {
  menuItems.forEach(item => {
    item.classList.toggle("active", item.dataset.page === pageName);
  });

  pages.forEach(page => page.classList.remove("active"));
  document.getElementById(`${pageName}Page`).classList.add("active");

  const titleMap = {
    dashboard: "Dashboard",
    newbreach: "Log Breach",
    regulations: "Regulations",
    detail: "Breach Details"
  };

  pageTitle.textContent = titleMap[pageName];
  topActionBtn.style.display = pageName === "dashboard" ? "inline-block" : "none";
}

menuItems.forEach(item => {
  item.addEventListener("click", () => showPage(item.dataset.page));
});

topActionBtn.addEventListener("click", () => showPage("newbreach"));
cancelBtn.addEventListener("click", () => showPage("dashboard"));
backToDashboardBtn.addEventListener("click", () => showPage("dashboard"));

function getSeverityClass(severity) {
  return `severity-${severity}`;
}

function getStatusClass(status) {
  return status === "active" ? "status-active" : "status-resolved";
}

function getInitials(name) {
  return name
    .split(" ")
    .slice(0, 2)
    .map(word => word[0])
    .join("")
    .toUpperCase();
}

function formatDateUS(dateString) {
  const date = new Date(dateString);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();
  return `${month}/${day}/${year}`;
}

function formatDateTimeUS(dateString) {
  const date = new Date(dateString);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";

  hours = hours % 12;
  hours = hours ? hours : 12;

  return `${month}/${day}/${year}, ${hours}:${minutes} ${ampm}`;
}

async function fetchBreaches() {
  const response = await fetch("/api/breaches");
  breaches = await response.json();
  renderBreaches();
}

async function fetchStats() {
  const response = await fetch("/api/stats");
  const stats = await response.json();

  statsGrid.innerHTML = `
    <div class="stat-card">
      <div class="stat-top blue">Total Breaches</div>
      <div class="stat-body">
        <div>
          <div class="stat-main">${stats.total}</div>
          <div class="stat-sub">Registered incidents</div>
        </div>
        <div class="stat-change positive">Live</div>
      </div>
    </div>

    <div class="stat-card">
      <div class="stat-top purple">Active Cases</div>
      <div class="stat-body">
        <div>
          <div class="stat-main">${stats.active}</div>
          <div class="stat-sub">Under review</div>
        </div>
        <div class="stat-change negative">Live</div>
      </div>
    </div>

    <div class="stat-card">
      <div class="stat-top red">Pending Actions</div>
      <div class="stat-body">
        <div>
          <div class="stat-main">${stats.pending}</div>
          <div class="stat-sub">Need attention</div>
        </div>
        <div class="stat-change positive">Live</div>
      </div>
    </div>

    <div class="stat-card">
      <div class="stat-top green">Resolved</div>
      <div class="stat-body">
        <div>
          <div class="stat-main">${stats.resolved}</div>
          <div class="stat-sub">Closed cases</div>
        </div>
        <div class="stat-change positive">Live</div>
      </div>
    </div>
  `;
}

async function updateDeadlineStatus(deadlineId, newStatus) {
  const response = await fetch(`/api/deadlines/${deadlineId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: newStatus })
  });

  if (response.ok) {
    await fetchBreaches();
    await fetchStats();
    if (activeDetailBreachId) {
      await showDetails(activeDetailBreachId);
    }
  } else {
    alert("Failed to update deadline status.");
  }
}

async function uploadEvidence(breachId) {
  const input = document.createElement("input");
  input.type = "file";

  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`/api/breaches/${breachId}/upload`, {
      method: "POST",
      body: formData
    });

    if (response.ok) {
      await fetchBreaches();
      if (activeDetailBreachId) {
        await showDetails(activeDetailBreachId);
      }
    } else {
      const err = await response.json();
      alert(err.error || "Upload failed.");
    }
  };

  input.click();
}

async function showDetails(breachId) {
  activeDetailBreachId = breachId;
  const breach = breaches.find(b => b.id === breachId);
  if (!breach) return;

  const auditResponse = await fetch(`/api/breaches/${breachId}/audit`);
  const auditLogs = await auditResponse.json();

  document.getElementById("detailOrgName").textContent = breach.org;
  document.getElementById("detailMeta").textContent = `Discovered ${formatDateTimeUS(breach.discovered)} • ${breach.id}`;
  document.getElementById("detailSeverity").textContent = breach.severity;
  document.getElementById("detailAffected").textContent = breach.affected.toLocaleString();
  document.getElementById("detailStatus").textContent = breach.status;
  document.getElementById("detailDataTypes").textContent = breach.dataTypes.join(", ") || "None";
  document.getElementById("detailDescription").textContent = breach.desc || "No description";

  const deadlinesContainer = document.getElementById("detailDeadlines");
  if (!breach.deadlines || !breach.deadlines.length) {
    deadlinesContainer.innerHTML = `<div class="empty-state-sm">No deadlines generated.</div>`;
  } else {
    deadlinesContainer.innerHTML = breach.deadlines.map(d => `
      <div class="deadline-card">
        <div class="deadline-title">${d.name}</div>
        <div class="deadline-meta">
          Due: ${formatDateTimeUS(d.deadline)}<br>
          Notify: ${d.notify_to}
        </div>
        <div class="deadline-actions">
          <label>Status:</label>
          <select onchange="handleDeadlineChange('${d.id}', this.value)">
            <option value="Not Started" ${d.status === "Not Started" ? "selected" : ""}>Not Started</option>
            <option value="In Progress" ${d.status === "In Progress" ? "selected" : ""}>In Progress</option>
            <option value="Completed" ${d.status === "Completed" ? "selected" : ""}>Completed</option>
          </select>
        </div>
      </div>
    `).join("");
  }

  const evidenceContainer = document.getElementById("detailEvidence");
  if (!breach.evidence || !breach.evidence.length) {
    evidenceContainer.innerHTML = `<div class="empty-state-sm">No evidence files uploaded.</div>`;
  } else {
    evidenceContainer.innerHTML = breach.evidence.map(file => `
      <div class="file-item">
        <div class="file-name">${file.file_name}</div>
        <div class="file-meta">Uploaded: ${formatDateTimeUS(file.uploaded_at)}</div>
      </div>
    `).join("");
  }

  const auditContainer = document.getElementById("detailAudit");
  if (!auditLogs.length) {
    auditContainer.innerHTML = `<div class="empty-state-sm">No audit logs available.</div>`;
  } else {
    auditContainer.innerHTML = auditLogs.map(log => `
      <div class="audit-item">
        <div class="audit-action">${log.action}</div>
        <div class="audit-time">${formatDateTimeUS(log.timestamp)}</div>
      </div>
    `).join("");
  }

  uploadEvidenceBtn.onclick = () => uploadEvidence(breachId);

  showPage("detail");
}

window.handleDeadlineChange = async function(deadlineId, newStatus) {
  await updateDeadlineStatus(deadlineId, newStatus);
};

function renderBreaches() {
  let filtered = breaches;

  if (currentFilter !== "all") {
    filtered = breaches.filter(b => b.status === currentFilter);
  }

  breachTableBody.innerHTML = filtered.map(breach => `
    <tr>
      <td>
        <div class="org-cell">
          <div class="org-avatar">${getInitials(breach.org)}</div>
          <div>
            <div style="font-weight: 600;">${breach.org}</div>
            <div style="font-size:13px;color:#8b95a7;">${breach.dataTypes.join(", ")}</div>
          </div>
        </div>
      </td>
      <td>
        <span class="severity-pill ${getSeverityClass(breach.severity)}">
          ${breach.severity.charAt(0).toUpperCase() + breach.severity.slice(1)}
        </span>
      </td>
      <td>${breach.affected.toLocaleString()}</td>
      <td>${formatDateUS(breach.discovered)}</td>
      <td>
        <div class="progress-wrap">
          <div class="progress-label">${breach.progress}% complete</div>
          <div class="progress-bar">
            <div class="progress-fill" style="width:${breach.progress}%"></div>
          </div>
        </div>
      </td>
      <td>
        <span class="status-pill ${getStatusClass(breach.status)}">
          ${breach.status.charAt(0).toUpperCase() + breach.status.slice(1)}
        </span>
      </td>
      <td>
        <button class="view-btn" type="button" onclick="showDetails('${breach.id}')">VIEW DETAILS</button>
      </td>
    </tr>
  `).join("");
}

filterButtons.forEach(button => {
  button.addEventListener("click", () => {
    filterButtons.forEach(btn => btn.classList.remove("active"));
    button.classList.add("active");
    currentFilter = button.dataset.filter;
    renderBreaches();
  });
});

async function fetchRegulations() {
  const response = await fetch("/api/regulations");
  regulations = await response.json();
}

function renderRegulationOptions() {
  regulationOptions.innerHTML = Object.entries(regulations).map(([key, reg]) => `
    <label class="check-card">
      <input type="checkbox" name="regulations" value="${key}" />
      <span>${reg.name}</span>
    </label>
  `).join("");
}

function renderRegulations() {
  regGrid.innerHTML = Object.values(regulations).map(r => `
    <div class="reg-card">
      <div class="reg-card-top">
        <h4>${r.name}</h4>
        <span class="reg-window">${r.hours < 168 ? r.hours + 'h' : Math.round(r.hours / 24) + 'd'}</span>
      </div>
      <p class="reg-full-title">${r.full}</p>
      <p>${r.desc}</p>
      <div class="reg-meta">
        <div><strong>Window:</strong> ${r.hours < 168 ? r.hours + ' hours' : Math.round(r.hours / 24) + ' days'}</div>
        <div><strong>Notify:</strong> ${r.to}</div>
      </div>
    </div>
  `).join("");
}

breachForm.addEventListener("submit", async event => {
  event.preventDefault();

  const dataTypes = Array.from(document.querySelectorAll('input[name="dataTypes"]:checked')).map(i => i.value);
  const regs = Array.from(document.querySelectorAll('input[name="regulations"]:checked')).map(i => i.value);

  const payload = {
    org_name: document.getElementById("orgName").value,
    discovered: document.getElementById("discoveredDate").value,
    affected: Number(document.getElementById("affectedCount").value),
    severity: document.getElementById("severity").value,
    desc: document.getElementById("description").value,
    dataTypes,
    regs
  };

  const response = await fetch("/api/breaches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (response.ok) {
    breachForm.reset();

    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    document.getElementById("discoveredDate").value = now.toISOString().slice(0, 16);

    await fetchBreaches();
    await fetchStats();
    showPage("dashboard");
  }
});

async function init() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  document.getElementById("discoveredDate").value = now.toISOString().slice(0, 16);

  await fetchRegulations();
  renderRegulationOptions();
  renderRegulations();

  await fetchBreaches();
  await fetchStats();

  showPage("dashboard");
}

window.showDetails = showDetails;
init();