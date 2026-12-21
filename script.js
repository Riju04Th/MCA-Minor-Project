const API = 'http://localhost:3000/api';

function showToast(message, isError = false) {
    let toast = document.getElementById('toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast';
        document.body.appendChild(toast);
    }
    toast.style.background = isError ? '#dc2626' : '#0f294a';
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3500);
}

function switchSubTab(tabId, btn) {
    document.querySelectorAll('.sub-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    if (btn) btn.classList.add('active');
}

// Auto-initialize page data based on DOM elements present
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('dashTotalStudents')) loadDashboardStats();
    if (document.getElementById('studentTable')) loadStudents();
    if (document.getElementById('attendanceLog')) loadAttendance();
    if (document.getElementById('labsContainer')) loadLabs();
    if (document.getElementById('equipmentTable')) {
        loadEquipment();
        loadIssueLogs();
    }
    if (document.getElementById('maintenanceList')) loadMaintenance();
});

// --- DASHBOARD ---
async function loadDashboardStats() {
    try {
        const res = await fetch(`${API}/stats`);
        const data = await res.json();
        document.getElementById('dashTotalStudents').textContent = data.students;
        document.getElementById('dashTotalLabs').textContent = data.labs;
        document.getElementById('dashTotalEquip').textContent = data.equipment;
        document.getElementById('dashPendingMaint').textContent = data.maintenance;
    } catch (e) { console.error(e); }
}

// --- STUDENTS & ATTENDANCE ---
async function loadStudents() {
    const res = await fetch(`${API}/students`);
    const students = await res.json();
    const tbody = document.querySelector('#studentTable tbody');
    if (!tbody) return;
    tbody.innerHTML = students.length ? '' : '<tr><td colspan="5" style="text-align:center;">No students registered yet.</td></tr>';
    students.forEach(s => {
        tbody.innerHTML += `<tr>
            <td><strong>${s.id}</strong></td>
            <td>${s.name}</td>
            <td>${s.course}</td>
            <td>${s.semester}</td>
            <td><button class="btn-sm btn-danger" onclick="deleteStudent('${s.id}')">Delete</button></td>
        </tr>`;
    });
}

async function addStudent(e) {
    e.preventDefault();
    const payload = {
        id: document.getElementById('studentId').value,
        name: document.getElementById('studentName').value,
        course: document.getElementById('studentCourse').value,
        semester: document.getElementById('studentSem').value
    };
    const res = await fetch(`${API}/students`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
        showToast('Student saved to SQLite database!');
        e.target.reset();
        loadStudents();
    } else {
        showToast(data.error, true);
    }
}

async function deleteStudent(id) {
    await fetch(`${API}/students/${id}`, { method: 'DELETE' });
    showToast('Student record deleted.');
    loadStudents();
}

async function loadAttendance() {
    const res = await fetch(`${API}/attendance`);
    const rows = await res.json();
    const log = document.getElementById('attendanceLog');
    if (!log) return;
    log.innerHTML = rows.length ? '' : '<li>No attendance records yet.</li>';
    rows.forEach(r => {
        log.innerHTML += `<li><strong>${r.student_id}</strong> — ${r.lab_name} <span class="badge ${r.status === 'Present' ? 'available' : 'busy'}">${r.status}</span> (${r.date})</li>`;
    });
}

async function markAttendance(e) {
    e.preventDefault();
    const payload = {
        student_id: document.getElementById('attStudentName').value,
        lab_name: document.getElementById('attLab').value,
        status: document.getElementById('attStatus').value
    };
    await fetch(`${API}/attendance`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    showToast('Attendance logged in database!');
    e.target.reset();
    loadAttendance();
}

// --- LABS ---
async function loadLabs() {
    const res = await fetch(`${API}/labs`);
    const labs = await res.json();
    const container = document.getElementById('labsContainer');
    const select = document.getElementById('allocLabId');
    if (!container) return;
    container.innerHTML = '';
    if (select) select.innerHTML = '<option value="">Select Laboratory</option>';

    labs.forEach(l => {
        const badgeClass = l.status === 'Available' ? 'available' : 'busy';
        container.innerHTML += `
            <div class="card">
                <h4>${l.name} (${l.lab_number})</h4>
                <p><strong>Equipment:</strong> ${l.capacity}</p>
                <p><strong>Instructor:</strong> ${l.instructor}</p>
                <p><strong>Status:</strong> <span class="badge ${badgeClass}">${l.status}</span></p>
                <hr style="border:0; border-top:1px solid #e2e8f0; margin:10px 0;">
                <p style="font-size:0.85rem;"><strong>Current Allocation:</strong> ${l.current_allocation}</p>
            </div>`;
        if (select) select.innerHTML += `<option value="${l.id}">${l.name} (${l.lab_number})</option>`;
    });
}

async function allocateLab(e) {
    e.preventDefault();
    const id = document.getElementById('allocLabId').value;
    const current_allocation = `${document.getElementById('allocBatch').value} (${document.getElementById('allocTime').value})`;
    const status = document.getElementById('allocStatus').value;

    await fetch(`${API}/labs/${id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current_allocation, status })
    });
    showToast('Lab schedule updated in database!');
    e.target.reset();
    loadLabs();
}

// --- EQUIPMENT & ISSUE/RETURN ---
async function loadEquipment() {
    const res = await fetch(`${API}/equipment`);
    const items = await res.json();
    const tbody = document.querySelector('#equipmentTable tbody');
    const select = document.getElementById('itemSelect');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (select) select.innerHTML = '<option value="">Select Equipment</option>';

    items.forEach(item => {
        tbody.innerHTML += `<tr>
            <td><strong>${item.name}</strong></td>
            <td>${item.category}</td>
            <td>${item.quantity}</td>
            <td><span class="${item.available > 0 ? 'text-green' : 'text-orange'}">${item.available} available</span></td>
            <td>${item.condition}</td>
        </tr>`;
        if (select) select.innerHTML += `<option value="${item.id}" data-name="${item.name}">${item.name} (${item.available} left)</option>`;
    });
}

function filterEquipment() {
    const filter = document.getElementById('searchEquipment').value.toLowerCase();
    const trs = document.querySelectorAll('#equipmentTable tbody tr');
    trs.forEach(tr => {
        tr.style.display = tr.textContent.toLowerCase().includes(filter) ? '' : 'none';
    });
}

async function handleIssueReturn(e) {
    e.preventDefault();
    const select = document.getElementById('itemSelect');
    const payload = {
        user_name: document.getElementById('userName').value,
        equipment_id: select.value,
        equipment_name: select.options[select.selectedIndex].getAttribute('data-name'),
        action: document.getElementById('actionType').value
    };
    const res = await fetch(`${API}/issue-return`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
        showToast(data.message);
        e.target.reset();
        loadEquipment();
        loadIssueLogs();
    } else {
        showToast(data.message, true);
    }
}

async function loadIssueLogs() {
    const res = await fetch(`${API}/issue-logs`);
    const logs = await res.json();
    const ul = document.getElementById('activityLog');
    if (!ul) return;
    ul.innerHTML = logs.length ? '' : '<li>No checkout logs recorded yet.</li>';
    logs.forEach(l => {
        ul.innerHTML += `<li><strong>${l.user_name}</strong> — <span class="badge ${l.action === 'Issue' ? 'busy' : 'available'}">${l.action}</span> <strong>${l.equipment_name}</strong> (${l.timestamp})</li>`;
    });
}

// --- MAINTENANCE & ADMIN ---
async function loadMaintenance() {
    const res = await fetch(`${API}/maintenance`);
    const list = await res.json();
    const ul = document.getElementById('maintenanceList');
    if (!ul) return;
    ul.innerHTML = list.length ? '' : '<li>No maintenance tickets reported.</li>';
    list.forEach(m => {
        const actionBtn = m.status === 'Pending' 
            ? `<button class="btn-sm btn-success" style="margin-left:10px;" onclick="resolveMaintenance(${m.id})">Mark Resolved</button>` 
            : `<span class="badge available" style="margin-left:8px;">Resolved</span>`;
        ul.innerHTML += `<li><strong>${m.item_name}</strong>: ${m.issue} <em>(${m.reported_at})</em> ${actionBtn}</li>`;
    });
}

async function handleMaintenanceReport(e) {
    e.preventDefault();
    const payload = {
        item_name: document.getElementById('maintItem').value,
        issue: document.getElementById('maintIssue').value
    };
    await fetch(`${API}/maintenance`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    showToast('Maintenance ticket saved to database!');
    e.target.reset();
    loadMaintenance();
}

async function resolveMaintenance(id) {
    await fetch(`${API}/maintenance/${id}`, { method: 'PUT' });
    showToast('Maintenance issue marked as resolved!');
    loadMaintenance();
}