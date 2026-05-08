// admin.js — Admin Dashboard Logic
const session = SLEMS.requireAuth('admin');
if (!session) throw new Error('Unauthorized');

document.getElementById('adminName').textContent   = session.name;
document.getElementById('adminAvatar').textContent = session.avatar;

// ── Clock ──────────────────────────────────────────────────────
setInterval(() => {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString('en-PH', {hour:'2-digit',minute:'2-digit',second:'2-digit'});
}, 1000);

// ── Navigation ─────────────────────────────────────────────────
const SECTIONS = ['dashboard','requests','equipment','analytics','sensors','logs','users'];
const TITLES   = { dashboard:'Dashboard Overview', requests:'Borrow Requests', equipment:'Equipment Management', analytics:'Analytics & Predictive Maintenance', sensors:'Sensor Monitoring', logs:'Activity Log', users:'User Management' };
const SUBS     = { dashboard:'Real-time laboratory monitoring', requests:'Approve or reject student borrow requests', equipment:'Assign, release, and manage equipment', analytics:'Anomaly detection and maintenance forecasting', sensors:'Live temperature and access sensor data', logs:'Full event history', users:'Registered RFID accounts' };

function showSection(id) {
  SECTIONS.forEach(s => document.getElementById('sec-'+s).classList.toggle('hidden', s !== id));
  document.querySelectorAll('.nav-item').forEach((el,i) => el.classList.toggle('active', i === SECTIONS.indexOf(id)));
  document.getElementById('pageTitle').textContent = TITLES[id];
  document.getElementById('pageSub').textContent   = SUBS[id];
  renderAll();
}

// ── Helpers ────────────────────────────────────────────────────
function tempColor(t) { return t >= 45 ? '#ef4444' : t >= 35 ? 'var(--amber)' : 'var(--green)'; }
function tempPct(t)   { return Math.min(100, ((t - 20) / 40) * 100); }
function tempClass(t) { return t >= 45 ? 'hot' : t >= 35 ? 'warm' : 'normal'; }

function logActionLabel(a) {
  const m = {
    'session-start':'Session Start','session-end':'Session End','door-opened':'Door Opened',
    'door-closed':'Door Closed','maintenance-set':'Maintenance Set','maintenance-clear':'Maintenance Clear',
    'temp-alert':'Temp Alert','anomaly-detected':'Anomaly','access-granted':'Access Granted',
    'equipment-added':'Equipment Added',
  };
  return `<span class="log-action ${a}">${m[a]||a}</span>`;
}

function doorHTML(sfx) {
  const d = SLEMS.door; const open = d.status === 'open';
  return `
    <div style="display:flex;align-items:center;gap:16px;padding:16px 0">
      <div style="width:48px;height:48px;border-radius:10px;background:${open?'rgba(245,158,11,.15)':'rgba(34,197,94,.1)'};display:grid;place-items:center;flex-shrink:0">
        <svg viewBox="0 0 24 24" fill="${open?'var(--amber)':'var(--green)'}" style="width:26px;height:26px">
          ${open
            ? '<path d="M19 19h-1V6.5C18 5.12 16.88 4 15.5 4h-7C7.12 4 6 5.12 6 6.5V19H5v2h14v-2zm-8.5 0V6.5h5V19h-5z"/>'
            : '<path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>'}
        </svg>
      </div>
      <div>
        <div style="font-size:17px;font-weight:700;color:${open?'var(--amber)':'var(--green)'}">${open?'OPEN':'CLOSED'}</div>
        <div class="text-muted">Last changed: ${SLEMS.formatDateTime(d.lastChanged)}</div>
      </div>
    </div>`;
}

function eqCardHTML(eq, withActions) {
  const user = eq.assignedUser ? SLEMS.getUserByRfid(eq.assignedUser) : null;
  const dur  = eq.sessionStart ? SLEMS.formatDuration(Date.now() - eq.sessionStart) : '';
  const pct  = tempPct(eq.temperature);
  const health = SLEMS.getHealthScore(eq);
  const hl   = SLEMS.healthLabel(health);
  return `
  <div class="eq-card ${eq.status}">
    <div class="eq-header">
      <div>
        <div class="eq-name">${eq.name}</div>
        <div class="eq-model mono">${eq.model}</div>
        <div class="eq-loc">${eq.location}</div>
      </div>
      <span class="badge ${eq.status}"><span class="dot"></span>${eq.status.replace('-',' ')}</span>
    </div>
    <div class="temp-row">
      <span style="font-size:11px;color:var(--cream3)">TEMP</span>
      <div class="temp-bar"><div class="temp-fill" style="width:${pct}%;background:${tempColor(eq.temperature)}"></div></div>
      <span class="mono" style="font-size:12px;color:${tempColor(eq.temperature)}">${eq.temperature.toFixed(1)}C</span>
    </div>
    <div style="margin-top:8px">
      <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px">
        <span style="color:var(--cream3)">HEALTH</span>
        <span class="${hl.cls}" style="font-weight:600">${health.toFixed(0)}% — ${hl.label}</span>
      </div>
      <div class="health-bar"><div class="health-fill ${hl.cls}" style="width:${health}%"></div></div>
    </div>
    ${user ? `<div style="margin-top:8px;font-size:12px;color:var(--cream2);border-top:1px solid var(--border);padding-top:8px">User: ${user.name} &nbsp;|&nbsp; <span class="mono" style="color:var(--amber)">${dur}</span></div>` : ''}
    ${withActions ? `<div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
      ${eq.status==='in-use'    ? `<button class="btn btn-danger btn-sm" onclick="doRelease('${eq.id}')">Release</button>` : ''}
      ${eq.status==='available' ? `<button class="btn btn-primary btn-sm" onclick="openAssignModal('${eq.id}')">Assign</button>` : ''}
      ${eq.status!=='maintenance' ? `<button class="btn btn-ghost btn-sm" onclick="doMaintenance('${eq.id}',true)">Maintenance</button>` : `<button class="btn btn-ghost btn-sm" onclick="doMaintenance('${eq.id}',false)">Clear</button>`}
    </div>` : ''}
  </div>`;
}

// ── Render functions ───────────────────────────────────────────
function renderStats() {
  document.getElementById('statTotal').textContent     = SLEMS.equipment.length;
  document.getElementById('statActive').textContent    = SLEMS.equipment.filter(e=>e.status==='in-use').length;
  document.getElementById('statUsers').textContent     = new Set(SLEMS.equipment.filter(e=>e.assignedUser).map(e=>e.assignedUser)).size;
  document.getElementById('statAnomalies').textContent = SLEMS.activeAnomalies().length;
}

function renderDashEq()  { const el=document.getElementById('dashEqGrid'); if(el) el.innerHTML=SLEMS.equipment.map(e=>eqCardHTML(e,false)).join(''); }
function renderEqGrid()  { const el=document.getElementById('eqGrid'); if(!el) return; el.innerHTML=SLEMS.equipment.map(e=>eqCardHTML(e,true)).join('')+`<div class="add-eq-card" onclick="openModal('addEqModal')"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg><span>Add New Equipment</span></div>`; }
function renderDashDoor(){ const el=document.getElementById('doorCardDash'); if(el) el.innerHTML=doorHTML(''); }
function renderSensorDoor(){ const el=document.getElementById('doorCardSensor'); if(el) el.innerHTML=doorHTML('s'); }

function renderTempSensors() {
  const el = document.getElementById('tempSensors'); if(!el) return;
  el.innerHTML = SLEMS.equipment.map(eq=>`
    <div style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px">
        <span>${eq.name} <span class="text-muted">(${eq.location})</span></span>
        <span class="mono" style="color:${tempColor(eq.temperature)}">${eq.temperature.toFixed(1)}C</span>
      </div>
      <div class="temp-bar" style="height:8px"><div class="temp-fill" style="width:${tempPct(eq.temperature)}%;background:${tempColor(eq.temperature)}"></div></div>
      <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--cream3);margin-top:3px"><span>${eq.status}</span><span>${eq.location}</span></div>
    </div>`).join('');
}

function renderPredictiveMaintenance() {
  const el = document.getElementById('pmList'); if(!el) return;
  const sorted = [...SLEMS.equipment].sort((a,b) => SLEMS.getHealthScore(a) - SLEMS.getHealthScore(b));
  el.innerHTML = sorted.map(eq => {
    const health = SLEMS.getHealthScore(eq);
    const hl     = SLEMS.healthLabel(health);
    const hrs    = SLEMS.hoursToMaintenance(eq);
    const date   = SLEMS.predictMaintenanceDate(eq);
    return `
    <div class="pm-card">
      <div class="pm-header">
        <div><div class="pm-name">${eq.name}</div><div class="pm-model">${eq.model}</div></div>
        <span class="sev ${health<15?'critical':health<40?'high':health<70?'warning':'info'}">${hl.label}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px">
        <span style="color:var(--cream3)">HEALTH SCORE</span>
        <span class="${hl.cls}" style="font-weight:600">${health.toFixed(0)}%</span>
      </div>
      <div class="health-bar"><div class="health-fill ${hl.cls}" style="width:${health}%"></div></div>
      <div class="pm-stats">
        <div class="pm-stat"><div class="pm-stat-label">Total Usage</div><div class="pm-stat-val">${eq.totalUsageHours.toFixed(0)}h</div></div>
        <div class="pm-stat"><div class="pm-stat-label">Hrs to Service</div><div class="pm-stat-val ${hl.cls}">${hrs.toFixed(0)}h</div></div>
        <div class="pm-stat"><div class="pm-stat-label">Est. Date</div><div class="pm-stat-val" style="font-size:11px">${hrs<1?'Now':date.toLocaleDateString('en-PH',{month:'short',day:'numeric'})}</div></div>
      </div>
    </div>`;
  }).join('');
}

let _anomalyFilter = 'all';
function filterAnomalies(f, btn) {
  _anomalyFilter = f;
  document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderAnomalyList();
}

function renderAnomalyList() {
  const el = document.getElementById('anomalyList'); if(!el) return;
  let list = SLEMS.anomalies;
  if (_anomalyFilter === 'active')   list = list.filter(a => !a.resolved);
  if (_anomalyFilter === 'resolved') list = list.filter(a =>  a.resolved);
  if (!list.length) { el.innerHTML='<p class="text-muted" style="text-align:center;padding:20px">No anomalies detected</p>'; return; }
  const typeLabel = { 'temperature-spike':'Temperature Spike','rapid-temp-change':'Rapid Temp Change','extended-use':'Extended Use','maintenance-overdue':'Maintenance Overdue','door-open':'Door Open' };
  el.innerHTML = list.map(a => `
    <div class="anomaly-item ${a.resolved?'anomaly-resolved':''}">
      <div class="anomaly-dot ${a.severity}"></div>
      <div class="anomaly-body">
        <div class="anomaly-title">${typeLabel[a.type]||a.type} — ${a.eqName}</div>
        <div class="anomaly-desc">${a.description}</div>
        <div class="anomaly-meta">
          <span class="sev ${a.severity}">${a.severity}</span>
          <span class="text-muted text-xs">${SLEMS.formatDateTime(a.time)}</span>
          ${!a.resolved ? `<button class="btn btn-ghost btn-sm" onclick="SLEMS.resolveAnomaly(${a.id});renderAnomalyList()">Resolve</button>` : '<span class="text-muted text-xs">Resolved</span>'}
        </div>
      </div>
    </div>`).join('');
}

function renderRecentLog() {
  const el = document.getElementById('recentLog'); if(!el) return;
  el.innerHTML = SLEMS.activityLog.slice(0,8).map(l=>`
    <tr><td class="text-xs mono">${SLEMS.formatTime(l.time)}</td>
    <td style="font-size:12px">${l.userName}</td>
    <td>${logActionLabel(l.action)}</td></tr>`).join('');
}

function renderFullLog() {
  const el = document.getElementById('fullLog'); if(!el) return;
  el.innerHTML = SLEMS.activityLog.map(l=>`
    <tr><td class="mono text-xs">${l.id}</td>
    <td class="text-xs">${SLEMS.formatDateTime(l.time)}</td>
    <td style="font-size:12px">${l.userName}</td>
    <td style="font-size:12px">${l.eqName}</td>
    <td>${logActionLabel(l.action)}</td>
    <td class="text-muted">${l.note}</td></tr>`).join('');
}

function renderUsers() {
  const el = document.getElementById('usersTable'); if(!el) return;
  el.innerHTML = SLEMS.users.map(u => {
    const active = SLEMS.equipment.find(e=>e.assignedUser===u.rfid);
    return `<tr>
      <td class="mono text-xs">${u.rfid}</td>
      <td><div class="flex-center"><div class="avatar" style="width:26px;height:26px;font-size:9px">${u.avatar}</div>${u.name}</div></td>
      <td class="mono text-xs">${u.studentId}</td>
      <td>${active?`<span class="badge in-use"><span class="dot"></span>In Use — ${active.name}</span>`:'<span class="badge available"><span class="dot"></span>Available</span>'}</td>
    </tr>`;
  }).join('');
}

function renderAlerts() {
  const count = SLEMS.unreadAlerts();
  const nc = document.getElementById('notifCount');
  nc.textContent = count; nc.classList.toggle('hidden', count===0);
  const el = document.getElementById('alertsList'); if(!el) return;
  if (!SLEMS.alerts.length) { el.innerHTML='<p class="text-muted" style="text-align:center;padding:12px">No alerts</p>'; return; }
  el.innerHTML = SLEMS.alerts.slice(0,15).map(a=>`
    <div class="alert-item">
      <div class="alert-bar ${a.type}"></div>
      <div style="flex:1;font-size:13px">${a.message}</div>
      <span class="text-muted text-xs mono">${SLEMS.formatTime(a.time)}</span>
    </div>`).join('');
}

function renderAll() {
  renderStats(); renderDashEq(); renderEqGrid();
  renderDashDoor(); renderSensorDoor(); renderTempSensors();
  renderPredictiveMaintenance(); renderAnomalyList();
  renderRecentLog(); renderFullLog(); renderUsers(); renderAlerts(); renderRequests();
}

// ── Requests ───────────────────────────────────────────────────
let _reqFilter = 'all';
function filterReqs(f, btn) {
  _reqFilter = f;
  document.querySelectorAll('#sec-requests .filter-tab').forEach(t => t.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderRequests();
}

function renderRequests() {
  // Update badge
  const pending = SLEMS.pendingRequests().length;
  const badge = document.getElementById('reqBadge');
  badge.textContent = pending; badge.classList.toggle('hidden', pending === 0);

  const el = document.getElementById('reqList'); if (!el) return;
  let list = SLEMS.requests;
  if (_reqFilter !== 'all') list = list.filter(r => r.status === _reqFilter);
  if (!list.length) { el.innerHTML = '<p class="text-muted" style="text-align:center;padding:24px">No requests found</p>'; return; }

  el.innerHTML = list.map(r => {
    const eq = SLEMS.getEquipmentById(r.eqId);
    const health = eq ? SLEMS.getHealthScore(eq) : 100;
    const hl = SLEMS.healthLabel(health);
    const statusColors = { pending:'var(--amber)', approved:'var(--green)', rejected:'#ef4444' };
    return `
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin-bottom:10px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
            <span style="font-size:14px;font-weight:600">${r.userName}</span>
            <span class="badge" style="background:${statusColors[r.status]}18;color:${statusColors[r.status]};border-radius:12px;padding:2px 10px;font-size:11px;font-weight:600">${r.status}</span>
          </div>
          <div style="font-size:13px;color:var(--cream2)">Requesting: <strong>${r.eqName}</strong></div>
          ${eq ? `<div style="font-size:11.5px;color:var(--cream3);margin-top:2px">${eq.model} &middot; ${eq.location} &middot; Health: <span class="${hl.cls}">${health.toFixed(0)}%</span></div>` : ''}
          <div style="font-size:11px;color:var(--cream3);margin-top:4px">Submitted: ${SLEMS.formatDateTime(r.time)}</div>
          ${r.note ? `<div style="font-size:12px;color:var(--cream3);margin-top:4px;font-style:italic">${r.note}</div>` : ''}
        </div>
        ${r.status === 'pending' ? `
        <div style="display:flex;flex-direction:column;gap:6px;flex-shrink:0">
          <button class="btn btn-primary btn-sm" onclick="doApprove(${r.id})">Approve</button>
          <button class="btn btn-danger btn-sm" onclick="doReject(${r.id})">Reject</button>
        </div>` : ''}
      </div>
    </div>`;
  }).join('');
}

function doApprove(reqId) {
  if (SLEMS.approveRequest(reqId)) { toast('Request approved — equipment assigned','success'); renderAll(); }
  else toast('Could not approve — equipment may no longer be available','danger');
}

function doReject(reqId) {
  const reason = prompt('Reason for rejection (optional):') ?? '';
  if (SLEMS.rejectRequest(reqId, reason)) { toast('Request rejected','warning'); renderAll(); }
}

// ── Actions ────────────────────────────────────────────────────
function doRelease(eqId)           { if(SLEMS.releaseEquipment(eqId))       { toast('Equipment released','success'); renderAll(); } }
function doMaintenance(eqId, on)   { if(SLEMS.setMaintenance(eqId,on))      { toast(on?'Set to maintenance':'Maintenance cleared','info'); renderAll(); } }

function openAssignModal(preEq) {
  document.getElementById('modalEq').innerHTML = SLEMS.equipment.filter(e=>e.status==='available').map(e=>`<option value="${e.id}"${e.id===preEq?' selected':''}>${e.name}</option>`).join('');
  document.getElementById('modalUser').innerHTML = SLEMS.users.map(u=>`<option value="${u.rfid}">${u.name} (${u.rfid})</option>`).join('');
  openModal('assignModal');
}
function doAssign() {
  const ok = SLEMS.assignEquipment(document.getElementById('modalEq').value, document.getElementById('modalUser').value);
  if (ok) { toast('Equipment assigned!','success'); closeModal('assignModal'); renderAll(); }
  else toast('Equipment not available','danger');
}
function doAddEquipment() {
  const name = document.getElementById('newEqName').value.trim();
  const model = document.getElementById('newEqModel').value.trim();
  const loc  = document.getElementById('newEqLoc').value.trim();
  const intv = document.getElementById('newEqInterval').value;
  if (!name || !model || !loc) { toast('Please fill in all fields','warning'); return; }
  SLEMS.addEquipment(name, model, loc, intv);
  toast(`${name} added successfully`,'success');
  closeModal('addEqModal');
  renderAll();
}

function openModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

function toggleAlerts() {
  document.getElementById('alertsPanel').classList.toggle('hidden');
  SLEMS.alerts.forEach(a=>a.read=true);
  renderAlerts();
}

function toast(msg, type='info') {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`; t.textContent = msg; c.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

function logout() { SLEMS.clearSession(); window.location.href='index.html'; }

// ── Init ───────────────────────────────────────────────────────
renderAll();
SLEMS.startSim(() => {
  renderAll();
  if (SLEMS.unreadAlerts() > 0) {
    const a = SLEMS.alerts[0];
    toast(a.message, a.type);
  }
});
