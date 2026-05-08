// public/client.js — Client-side SLEMS adapter
// Replaces simulation.js. Uses fetch() + Socket.io instead of in-browser simulation.

const SLEMS = {
  // ── Live state (kept in sync via Socket.io) ───────────────────
  users:      [],
  equipment:  [],
  activityLog:[],
  alerts:     [],
  requests:   [],
  anomalies:  [],
  door:       { status: 'closed', last_changed: Date.now() },
  _session:   null,
  _socket:    null,

  // ── Pure helpers (unchanged from original) ────────────────────
  getUserByRfid(rfid)    { return this.users.find(u => u.rfid === rfid) || null; },
  getEquipmentById(id)   { return this.equipment.find(e => e.id === id) || null; },
  getSession()           { return this._session; },
  unreadAlerts()         { return this.alerts.filter(a => !a.read).length; },
  pendingRequests()      { return this.requests.filter(r => r.status === 'pending'); },
  getUserRequests(rfid)  { return this.requests.filter(r => r.rfid === rfid); },
  hasPendingRequest(rfid, eqId) {
    return this.requests.some(r => r.rfid === rfid && r.eq_id === eqId && r.status === 'pending');
  },
  activeAnomalies() { return this.anomalies.filter(a => !a.resolved); },

  formatDuration(ms) {
    const s = Math.floor(ms/1000), m = Math.floor(s/60), h = Math.floor(m/60);
    if (h > 0) return `${h}h ${m%60}m`; if (m > 0) return `${m}m ${s%60}s`; return `${s}s`;
  },
  formatTime(d)     { return new Date(d).toLocaleTimeString('en-PH',{hour:'2-digit',minute:'2-digit',second:'2-digit'}); },
  formatDateTime(d) { return new Date(d).toLocaleString('en-PH',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}); },

  getHealthScore(eq) {
    if (!eq) return 100;
    const ratio = 1 - (eq.hours_since_last_maintenance / eq.maintenance_interval_hours);
    return Math.max(0, Math.min(100, ratio * 100));
  },
  hoursToMaintenance(eq) {
    return Math.max(0, eq.maintenance_interval_hours - eq.hours_since_last_maintenance);
  },
  predictMaintenanceDate(eq) {
    const daysLeft = this.hoursToMaintenance(eq) / 4;
    return new Date(Date.now() + daysLeft * 86400000);
  },
  healthLabel(score) {
    if (score >= 70) return { label: 'Good',     cls: 'health-good'     };
    if (score >= 40) return { label: 'Fair',     cls: 'health-fair'     };
    if (score >= 15) return { label: 'Poor',     cls: 'health-poor'     };
    return             { label: 'Critical', cls: 'health-critical' };
  },

  // ── API actions ───────────────────────────────────────────────
  async submitRequest(rfid, eqId) {
    const res  = await fetch('/api/requests', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ eqId })
    });
    return res.json();
  },

  async approveRequest(reqId) {
    const res = await fetch(`/api/requests/${reqId}/approve`, { method:'PATCH' });
    return res.json();
  },

  async rejectRequest(reqId, reason='') {
    const res = await fetch(`/api/requests/${reqId}/reject`, {
      method:'PATCH', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ reason })
    });
    return res.json();
  },

  async assignEquipment(eqId, rfid) {
    const res = await fetch(`/api/equipment/${eqId}/assign`, {
      method:'PATCH', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ rfid })
    });
    return res.json();
  },

  async releaseEquipment(eqId) {
    const res = await fetch(`/api/equipment/${eqId}/release`, { method:'PATCH' });
    return res.json();
  },

  async setMaintenance(eqId, on) {
    const res = await fetch(`/api/equipment/${eqId}/maintenance`, {
      method:'PATCH', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ on })
    });
    return res.json();
  },

  async addEquipment(name, model, location, maintenanceIntervalHours) {
    const res = await fetch('/api/equipment', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ name, model, location, maintenanceIntervalHours })
    });
    return res.json();
  },

  async resolveAnomaly(id) {
    const res = await fetch(`/api/alerts/anomalies/${id}/resolve`, { method:'PATCH' });
    const data = await res.json();
    if (data.anomalies) this.anomalies = data.anomalies;
    return data;
  },

  async markAlertsRead() {
    await fetch('/api/alerts/mark-read', { method:'PATCH' });
    this.alerts.forEach(a => a.read = true);
  },

  async getReceipts() {
    const res = await fetch('/api/receipts');
    return res.json();
  },

  // ── Page initializer ──────────────────────────────────────────
  async init(expectedRole) {
    // Check session
    const meRes = await fetch('/api/me');
    if (!meRes.ok) { window.location.href = '/index.html'; return null; }
    const me = await meRes.json();

    if (expectedRole && me.role !== expectedRole) {
      window.location.href = me.role === 'admin' ? '/admin.html' : '/user.html';
      return null;
    }
    this._session = me;

    // Fetch initial state in parallel
    const [eq, logs, alerts, reqs, anomalies, door, users] = await Promise.all([
      fetch('/api/equipment').then(r=>r.json()),
      fetch('/api/logs').then(r=>r.json()),
      fetch('/api/alerts').then(r=>r.json()),
      fetch('/api/requests').then(r=>r.json()),
      fetch('/api/alerts/anomalies').then(r=>r.json()),
      fetch('/api/equipment/door').then(r=>r.json()),
      fetch('/api/equipment/users').then(r=>r.json()).then(d=>Array.isArray(d)?d:[]).catch(()=>[]),
    ]);
    this.equipment  = Array.isArray(eq)       ? eq       : [];
    this.activityLog = Array.isArray(logs)    ? logs     : [];
    this.alerts     = Array.isArray(alerts)   ? alerts   : [];
    this.requests   = Array.isArray(reqs)     ? reqs     : [];
    this.anomalies  = Array.isArray(anomalies)? anomalies: [];
    this.door       = door || { status: 'closed', last_changed: Date.now() };
    this.users      = Array.isArray(users)    ? users    : [];

    // Connect Socket.io
    this._socket = io();
    this._socket.emit('join', me.role);

    const render = () => { if (typeof window._slemsRender === 'function') window._slemsRender(); };

    this._socket.on('sim:tick', ({ equipment, door }) => {
      this.equipment = equipment;
      this.door = door;
      render();
    });

    this._socket.on('equipment:updated', (equipment) => {
      this.equipment = equipment;
      render();
    });

    this._socket.on('request:new', (req) => {
      if (!this.requests.find(r => r.id === req.id)) this.requests.unshift(req);
      render();
    });

    this._socket.on('request:updated', (req) => {
      const idx = this.requests.findIndex(r => r.id === req.id);
      if (idx >= 0) this.requests[idx] = req; else this.requests.unshift(req);
      render();
    });

    this._socket.on('request:approved', ({ requestId, equipment, receipt }) => {
      const req = this.requests.find(r => r.id === requestId);
      if (req) req.status = 'approved';
      this.equipment = equipment;
      // Toast for student if it's their request
      if (req && req.rfid === me.rfid && me.role === 'user') {
        showToast(`Your request for ${req.eq_name} was approved!`, 'success');
        if (receipt) {
          // Small delay so the first toast is read, then show receipt toast
          setTimeout(() => {
            const c = document.getElementById('toast-container');
            if (!c) return;
            const t = document.createElement('div');
            t.className = 'toast success';
            t.innerHTML = `<span>View your receipt</span><button class="btn btn-primary btn-sm" style="margin-left:10px" onclick="window.open('/receipt.html?id=${receipt.id}','_blank')">Open</button>`;
            c.appendChild(t);
            setTimeout(() => t.remove(), 7000);
          }, 600);
        }
      }
      render();
    });

    this._socket.on('request:rejected', ({ requestId, reason }) => {
      const req = this.requests.find(r => r.id === requestId);
      if (req) { req.status = 'rejected'; req.note = reason; }
      if (req && req.rfid === me.rfid && me.role === 'user') {
        showToast(`Your request for ${req.eq_name} was rejected.`, 'warning');
      }
      render();
    });

    this._socket.on('alert:new', (alert) => {
      if (!this.alerts.find(a => a.id === alert.id)) this.alerts.unshift(alert);
      render();
    });

    this._socket.on('log:new', (log) => {
      if (!this.activityLog.find(l => l.id === log.id)) this.activityLog.unshift(log);
      render();
    });

    this._socket.on('anomaly:new', (anomaly) => {
      if (!this.anomalies.find(a => a.id === anomaly.id)) this.anomalies.unshift(anomaly);
      render();
    });

    this._socket.on('anomaly:resolved', ({ id }) => {
      const a = this.anomalies.find(x => x.id === id);
      if (a) { a.resolved = 1; a.resolved_at = Date.now(); }
      render();
    });

    this._socket.on('door:changed', (door) => {
      this.door = door;
      render();
    });

    return me;
  },

  // ── Compat: async logout ──────────────────────────────────────
  async clearSession() {
    await fetch('/api/logout', { method:'POST' });
  },
};

// ── Global toast helper ───────────────────────────────────────────
function showToast(msg, type='info') {
  const c = document.getElementById('toast-container');
  if (!c) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`; t.textContent = msg; c.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}
