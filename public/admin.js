// public/admin.js — Admin Dashboard Logic (uses SLEMS from client.js)

(async () => {
  const session = await SLEMS.init('admin');
  if (!session) return;

  document.getElementById('adminName').textContent   = session.name;
  document.getElementById('adminAvatar').textContent = session.avatar;

  // ── Clock ──────────────────────────────────────────────────────
  setInterval(() => {
    document.getElementById('clock').textContent =
      new Date().toLocaleTimeString('en-PH',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  }, 1000);

  // ── Navigation ─────────────────────────────────────────────────
  const SECTIONS = ['dashboard','requests','equipment','analytics','sensors','logs','receipts','users'];
  const TITLES   = { dashboard:'Dashboard Overview', requests:'Borrow Requests', equipment:'Equipment Management', analytics:'Analytics & Predictive Maintenance', sensors:'Sensor Monitoring', logs:'Activity Log', receipts:'Borrow Receipts', users:'User Management' };
  const SUBS     = { dashboard:'Real-time laboratory monitoring', requests:'Approve or reject student borrow requests', equipment:'Assign, release, and manage equipment', analytics:'Anomaly detection and maintenance forecasting', sensors:'Live temperature and access sensor data', logs:'Full event history', receipts:'All equipment borrowing records', users:'Registered RFID accounts' };

  window.showSection = function(id) {
    SECTIONS.forEach(s => document.getElementById('sec-'+s).classList.toggle('hidden', s!==id));
    document.querySelectorAll('.nav-item').forEach((el,i) => el.classList.toggle('active', i===SECTIONS.indexOf(id)));
    document.getElementById('pageTitle').textContent = TITLES[id];
    document.getElementById('pageSub').textContent   = SUBS[id];
    renderAll();
    // Receipts section needs a fresh fetch when navigated to
    if (id === 'receipts') renderReceipts();
  };

  // ── Helpers ────────────────────────────────────────────────────
  function tempColor(t) { return t>=45?'#ef4444':t>=35?'var(--amber)':'var(--green)'; }
  function tempPct(t)   { return Math.min(100,((t-20)/40)*100); }

  function logActionLabel(a) {
    const m = {
      'session-start':'Session Start','session-end':'Session End','door-opened':'Door Opened',
      'door-closed':'Door Closed','maintenance-set':'Maintenance Set','maintenance-clear':'Maintenance Clear',
      'temp-alert':'Temp Alert','anomaly-detected':'Anomaly','access-granted':'Access Granted',
      'equipment-added':'Equipment Added','request-submitted':'Request Submitted',
      'request-rejected':'Request Rejected',
    };
    return `<span class="log-action ${a}">${m[a]||a}</span>`;
  }

  function doorHTML() {
    const d = SLEMS.door; const open = d.status==='open';
    return `
      <div style="display:flex;align-items:center;gap:16px;padding:16px 0">
        <div style="width:48px;height:48px;border-radius:10px;background:${open?'rgba(245,158,11,.15)':'rgba(34,197,94,.1)'};display:grid;place-items:center;flex-shrink:0">
          <svg viewBox="0 0 24 24" fill="${open?'var(--amber)':'var(--green)'}" style="width:26px;height:26px">
            ${open?'<path d="M19 19h-1V6.5C18 5.12 16.88 4 15.5 4h-7C7.12 4 6 5.12 6 6.5V19H5v2h14v-2zm-8.5 0V6.5h5V19h-5z"/>':'<path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>'}
          </svg>
        </div>
        <div>
          <div style="font-size:17px;font-weight:700;color:${open?'var(--amber)':'var(--green)'}">${open?'OPEN':'CLOSED'}</div>
          <div class="text-muted">Last changed: ${SLEMS.formatDateTime(d.last_changed)}</div>
        </div>
      </div>`;
  }

  function eqCardHTML(eq, withActions) {
    const user   = eq.assigned_user ? SLEMS.users.find(u=>u.rfid===eq.assigned_user) : null;
    const dur    = eq.session_start ? SLEMS.formatDuration(Date.now()-eq.session_start) : '';
    const health = SLEMS.getHealthScore(eq);
    const hl     = SLEMS.healthLabel(health);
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
        <div class="temp-bar"><div class="temp-fill" style="width:${tempPct(eq.temperature)}%;background:${tempColor(eq.temperature)}"></div></div>
        <span class="mono" style="font-size:12px;color:${tempColor(eq.temperature)}">${eq.temperature.toFixed(1)}°C</span>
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
        ${eq.status==='in-use'     ? `<button class="btn btn-danger btn-sm" onclick="doRelease('${eq.id}')">Release</button>` : ''}
        ${eq.status==='available'  ? `<button class="btn btn-primary btn-sm" onclick="openAssignModal('${eq.id}')">Assign</button>` : ''}
        ${eq.status!=='maintenance'? `<button class="btn btn-ghost btn-sm" onclick="doMaintenance('${eq.id}',true)">Maintenance</button>` : `<button class="btn btn-ghost btn-sm" onclick="doMaintenance('${eq.id}',false)">Clear</button>`}
      </div>` : ''}
    </div>`;
  }

  // ── Render functions ───────────────────────────────────────────
  function renderStats() {
    document.getElementById('statTotal').textContent     = SLEMS.equipment.length;
    document.getElementById('statActive').textContent    = SLEMS.equipment.filter(e=>e.status==='in-use').length;
    document.getElementById('statUsers').textContent     = new Set(SLEMS.equipment.filter(e=>e.assigned_user).map(e=>e.assigned_user)).size;
    document.getElementById('statAnomalies').textContent = SLEMS.activeAnomalies().length;
  }

  function renderDashEq()   { const el=document.getElementById('dashEqGrid'); if(el) el.innerHTML=SLEMS.equipment.map(e=>eqCardHTML(e,false)).join(''); }
  function renderEqGrid()   { const el=document.getElementById('eqGrid'); if(!el) return; el.innerHTML=SLEMS.equipment.map(e=>eqCardHTML(e,true)).join('')+`<div class="add-eq-card" onclick="openModal('addEqModal')"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg><span>Add New Equipment</span></div>`; }
  function renderDashDoor() { const el=document.getElementById('doorCardDash'); if(el) el.innerHTML=doorHTML(); }
  function renderSensorDoor(){ const el=document.getElementById('doorCardSensor'); if(el) el.innerHTML=doorHTML(); }

  function renderTempSensors() {
    const el = document.getElementById('tempSensors'); if(!el) return;
    el.innerHTML = SLEMS.equipment.map(eq=>`
      <div style="margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px">
          <span>${eq.name} <span class="text-muted">(${eq.location})</span></span>
          <span class="mono" style="color:${tempColor(eq.temperature)}">${eq.temperature.toFixed(1)}°C</span>
        </div>
        <div class="temp-bar" style="height:8px"><div class="temp-fill" style="width:${tempPct(eq.temperature)}%;background:${tempColor(eq.temperature)}"></div></div>
        <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--cream3);margin-top:3px"><span>${eq.status}</span><span>${eq.location}</span></div>
      </div>`).join('');
  }

  function renderPredictiveMaintenance() {
    const el = document.getElementById('pmList'); if(!el) return;
    const sorted = [...SLEMS.equipment].sort((a,b) => SLEMS.getHealthScore(a)-SLEMS.getHealthScore(b));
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
          <div class="pm-stat"><div class="pm-stat-label">Total Usage</div><div class="pm-stat-val">${eq.total_usage_hours.toFixed(0)}h</div></div>
          <div class="pm-stat"><div class="pm-stat-label">Hrs to Service</div><div class="pm-stat-val ${hl.cls}">${hrs.toFixed(0)}h</div></div>
          <div class="pm-stat"><div class="pm-stat-label">Est. Date</div><div class="pm-stat-val" style="font-size:11px">${hrs<1?'Now':date.toLocaleDateString('en-PH',{month:'short',day:'numeric'})}</div></div>
        </div>
      </div>`;
    }).join('');
  }

  let _anomalyFilter = 'all';
  window.filterAnomalies = function(f, btn) {
    _anomalyFilter = f;
    document.querySelectorAll('#sec-analytics .filter-tab').forEach(t=>t.classList.remove('active'));
    if(btn) btn.classList.add('active');
    renderAnomalyList();
  };

  function renderAnomalyList() {
    const el = document.getElementById('anomalyList'); if(!el) return;
    let list = SLEMS.anomalies;
    if(_anomalyFilter==='active')   list=list.filter(a=>!a.resolved);
    if(_anomalyFilter==='resolved') list=list.filter(a=> a.resolved);
    if(!list.length) { el.innerHTML='<p class="text-muted" style="text-align:center;padding:20px">No anomalies detected</p>'; return; }
    const typeLabel = {'temperature-spike':'Temperature Spike','rapid-temp-change':'Rapid Temp Change','extended-use':'Extended Use','maintenance-overdue':'Maintenance Overdue','door-open':'Door Open'};
    el.innerHTML = list.map(a=>`
      <div class="anomaly-item ${a.resolved?'anomaly-resolved':''}">
        <div class="anomaly-dot ${a.severity}"></div>
        <div class="anomaly-body">
          <div class="anomaly-title">${typeLabel[a.type]||a.type} — ${a.eq_name}</div>
          <div class="anomaly-desc">${a.description}</div>
          <div class="anomaly-meta">
            <span class="sev ${a.severity}">${a.severity}</span>
            <span class="text-muted text-xs">${SLEMS.formatDateTime(a.time)}</span>
            ${!a.resolved?`<button class="btn btn-ghost btn-sm" onclick="doResolveAnomaly(${a.id})">Resolve</button>`:'<span class="text-muted text-xs">Resolved</span>'}
          </div>
        </div>
      </div>`).join('');
  }

  function renderRecentLog() {
    const el = document.getElementById('recentLog'); if(!el) return;
    el.innerHTML = SLEMS.activityLog.slice(0,8).map(l=>`
      <tr><td class="text-xs mono">${SLEMS.formatTime(l.time)}</td>
      <td style="font-size:12px">${l.user_name}</td>
      <td>${logActionLabel(l.action)}</td></tr>`).join('');
  }

  function renderFullLog() {
    const el = document.getElementById('fullLog'); if(!el) return;
    el.innerHTML = SLEMS.activityLog.map(l=>`
      <tr><td class="mono text-xs">${l.id}</td>
      <td class="text-xs">${SLEMS.formatDateTime(l.time)}</td>
      <td style="font-size:12px">${l.user_name}</td>
      <td style="font-size:12px">${l.eq_name}</td>
      <td>${logActionLabel(l.action)}</td>
      <td class="text-muted">${l.note||''}</td></tr>`).join('');
  }

  function renderUsers() {
    const el = document.getElementById('usersTable'); if(!el) return;
    el.innerHTML = SLEMS.users.map(u => {
      const active = SLEMS.equipment.find(e=>e.assigned_user===u.rfid);
      return `<tr>
        <td class="mono text-xs">${u.rfid}</td>
        <td><div class="flex-center"><div class="avatar" style="width:26px;height:26px;font-size:9px">${u.avatar}</div>${u.name}</div></td>
        <td class="mono text-xs">${u.student_id||'—'}</td>
        <td>${active?`<span class="badge in-use"><span class="dot"></span>In Use — ${active.name}</span>`:'<span class="badge available"><span class="dot"></span>Available</span>'}</td>
      </tr>`;
    }).join('');
  }

  function renderAlerts() {
    const count = SLEMS.unreadAlerts();
    const nc = document.getElementById('notifCount');
    nc.textContent = count; nc.classList.toggle('hidden', count===0);
    const el = document.getElementById('alertsList'); if(!el) return;
    if(!SLEMS.alerts.length) { el.innerHTML='<p class="text-muted" style="text-align:center;padding:12px">No alerts</p>'; return; }
    el.innerHTML = SLEMS.alerts.slice(0,20).map(a=>`
      <div class="alert-item">
        <div class="alert-bar ${a.type}"></div>
        <div style="flex:1;font-size:13px">${a.message}</div>
        <span class="text-muted text-xs mono">${SLEMS.formatTime(a.time)}</span>
      </div>`).join('');
  }

  // ── Receipts ───────────────────────────────────────────────────
  async function renderReceipts() {
    const el = document.getElementById('receiptsTable'); if(!el) return;
    const receipts = await SLEMS.getReceipts();
    if(!receipts.length) {
      el.innerHTML = '<tr><td colspan="7" class="text-muted" style="text-align:center;padding:24px">No receipts yet.</td></tr>';
      return;
    }
    el.innerHTML = receipts.map(r => `
      <tr>
        <td class="mono text-xs">SLEMS-RCP-${String(r.id).padStart(4,'0')}</td>
        <td style="font-size:13px">${r.user_name}<div class="text-muted text-xs">${r.rfid}</div></td>
        <td style="font-size:13px">${r.eq_name}<div class="text-muted text-xs mono">${r.eq_model}</div></td>
        <td class="text-xs">${SLEMS.formatDateTime(r.borrowed_at)}</td>
        <td class="text-xs">${r.returned_at ? SLEMS.formatDateTime(r.returned_at) : '<span class="badge in-use"><span class="dot"></span>Active</span>'}</td>
        <td class="mono text-xs">${r.duration_minutes!=null ? Math.floor(r.duration_minutes/60)+'h '+r.duration_minutes%60+'m' : '—'}</td>
        <td><button class="btn btn-ghost btn-sm" onclick="window.open('/receipt.html?id=${r.id}','_blank')">View</button></td>
      </tr>`).join('');
  }

  // ── Requests ───────────────────────────────────────────────────
  let _reqFilter = 'all';
  window.filterReqs = function(f, btn) {
    _reqFilter = f;
    document.querySelectorAll('#sec-requests .filter-tab').forEach(t=>t.classList.remove('active'));
    if(btn) btn.classList.add('active');
    renderRequests();
  };

  function renderRequests() {
    const pending = SLEMS.pendingRequests().length;
    const badge = document.getElementById('reqBadge');
    badge.textContent = pending; badge.classList.toggle('hidden', pending===0);

    const el = document.getElementById('reqList'); if(!el) return;
    let list = SLEMS.requests;
    if(_reqFilter!=='all') list = list.filter(r=>r.status===_reqFilter);
    if(!list.length) { el.innerHTML='<p class="text-muted" style="text-align:center;padding:24px">No requests found</p>'; return; }

    el.innerHTML = list.map(r => {
      const eq = SLEMS.getEquipmentById(r.eq_id);
      const health = eq ? SLEMS.getHealthScore(eq) : 100;
      const hl = SLEMS.healthLabel(health);
      return `
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin-bottom:10px">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
          <div style="flex:1">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
              <span style="font-size:14px;font-weight:600">${r.user_name}</span>
              <span class="badge ${r.status}">${r.status}</span>
            </div>
            <div style="font-size:13px;color:var(--cream2)">Requesting: <strong>${r.eq_name}</strong></div>
            ${eq ? `<div style="font-size:11.5px;color:var(--cream3);margin-top:2px">${eq.model} &middot; ${eq.location} &middot; Health: <span class="${hl.cls}">${health.toFixed(0)}%</span></div>` : ''}
            <div style="font-size:11px;color:var(--cream3);margin-top:4px">Submitted: ${SLEMS.formatDateTime(r.created_at)}</div>
            ${r.note ? `<div style="font-size:12px;color:var(--cream3);margin-top:4px;font-style:italic">${r.note}</div>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;flex-shrink:0">
            ${r.status==='pending' ? `
              <button class="btn btn-primary btn-sm" onclick="doApprove(${r.id})">Approve</button>
              <button class="btn btn-danger btn-sm" onclick="doReject(${r.id})">Reject</button>` : ''}
            ${r.status==='approved' ? `<button class="btn btn-ghost btn-sm" onclick="viewReceipt(${r.id})">Receipt</button>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');
  }

  window.viewReceipt = async function(reqId) {
    const receipts = await SLEMS.getReceipts();
    const r = receipts.find(r => r.request_id === reqId);
    if (r) window.open(`/receipt.html?id=${r.id}`, '_blank');
    else toast('No receipt found for this request.', 'warning');
  };

  function renderAll() {
    renderStats(); renderDashEq(); renderEqGrid();
    renderDashDoor(); renderSensorDoor(); renderTempSensors();
    renderPredictiveMaintenance(); renderAnomalyList();
    renderRecentLog(); renderFullLog(); renderUsers();
    renderAlerts(); renderRequests();
    // renderReceipts() is intentionally NOT called here — it makes a fetch
    // and is called on demand when the receipts section is opened or after approve
  }
  window._slemsRender = renderAll;

  // ── Actions ────────────────────────────────────────────────────
  window.doApprove = async function(reqId) {
    const data = await SLEMS.approveRequest(reqId);
    if (data.ok) {
      toast('Request approved — equipment assigned','success');
      renderAll();
      renderReceipts(); // refresh receipts after new one created
    } else toast(data.msg || 'Could not approve','danger');
  };

  window.doReject = async function(reqId) {
    const reason = prompt('Reason for rejection (optional):') ?? '';
    const data = await SLEMS.rejectRequest(reqId, reason);
    if (data.ok) { toast('Request rejected','warning'); renderAll(); }
  };

  window.doRelease = async function(eqId) {
    const data = await SLEMS.releaseEquipment(eqId);
    if (data.ok) { toast('Equipment released','success'); renderAll(); }
  };

  window.doMaintenance = async function(eqId, on) {
    const data = await SLEMS.setMaintenance(eqId, on);
    if (data.ok) { toast(on?'Set to maintenance':'Maintenance cleared','info'); renderAll(); }
  };

  window.doResolveAnomaly = async function(id) {
    await SLEMS.resolveAnomaly(id);
    renderAnomalyList();
  };

  window.openAssignModal = function(preEq) {
    document.getElementById('modalEq').innerHTML = SLEMS.equipment.filter(e=>e.status==='available').map(e=>`<option value="${e.id}"${e.id===preEq?' selected':''}>${e.name}</option>`).join('');
    document.getElementById('modalUser').innerHTML = SLEMS.users.map(u=>`<option value="${u.rfid}">${u.name} (${u.rfid})</option>`).join('');
    openModal('assignModal');
  };

  window.doAssign = async function() {
    const eqId = document.getElementById('modalEq').value;
    const rfid = document.getElementById('modalUser').value;
    const data = await SLEMS.assignEquipment(eqId, rfid);
    if (data.ok) { toast('Equipment assigned!','success'); closeModal('assignModal'); renderAll(); }
    else toast(data.msg || 'Equipment not available','danger');
  };

  window.doAddEquipment = async function() {
    const name  = document.getElementById('newEqName').value.trim();
    const model = document.getElementById('newEqModel').value.trim();
    const loc   = document.getElementById('newEqLoc').value.trim();
    const intv  = document.getElementById('newEqInterval').value;
    if(!name||!model||!loc) { toast('Please fill in all fields','warning'); return; }
    const data = await SLEMS.addEquipment(name, model, loc, intv);
    if (data.ok) { toast(`${name} added successfully`,'success'); closeModal('addEqModal'); renderAll(); }
  };

  window.openModal  = id => document.getElementById(id).classList.add('open');
  window.closeModal = id => document.getElementById(id).classList.remove('open');

  window.toggleAlerts = async function() {
    document.getElementById('alertsPanel').classList.toggle('hidden');
    await SLEMS.markAlertsRead();
    renderAlerts();
  };

  function toast(msg, type='info') { showToast(msg, type); }

  window.logout = async function() {
    await SLEMS.clearSession();
    window.location.href = '/index.html';
  };

  // ── Init ───────────────────────────────────────────────────────
  renderAll();
})();
