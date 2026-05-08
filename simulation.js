// Smart Laboratory Equipment Monitoring System — Simulation Engine
const SLEMS = {
  users: [
    { rfid: 'RF-001', name: 'Angella Abistado',  studentId: '22-03971', pin: '3971', avatar: 'AA', role: 'user' },
    { rfid: 'RF-002', name: 'Francis Calalo',    studentId: '22-08839', pin: '8839', avatar: 'FC', role: 'user' },
    { rfid: 'RF-003', name: 'Ailen Cale',        studentId: '22-09975', pin: '9975', avatar: 'AC', role: 'user' },
    { rfid: 'RF-004', name: 'Celeste Cantal',    studentId: '22-03151', pin: '3151', avatar: 'CC', role: 'user' },
    { rfid: 'RF-005', name: 'Crisamor De Villa', studentId: '22-01786', pin: '1786', avatar: 'CD', role: 'user' },
    { rfid: 'RF-006', name: 'John Macatangay',   studentId: '22-01907', pin: '1907', avatar: 'JM', role: 'user' },
    { rfid: 'RF-007', name: 'John Rosales',      studentId: '22-03434', pin: '3434', avatar: 'JR', role: 'user' },
  ],

  admin: { username: 'admin', password: 'admin123', name: 'Engr. Selverino Magon', avatar: 'SM', role: 'admin' },

  equipment: [
    {
      id: 'EQ-001', name: 'Digital Oscilloscope', model: 'Rigol DS1054Z',
      status: 'available', temperature: 24.5, assignedUser: null, sessionStart: null, location: 'Bench A1',
      maintenanceIntervalHours: 200, hoursSinceLastMaintenance: 78, totalUsageHours: 312, _prevTemp: 24.5,
    },
    {
      id: 'EQ-002', name: 'Function Generator', model: 'Siglent SDG2042X',
      status: 'in-use', temperature: 31.2, assignedUser: 'RF-001', sessionStart: Date.now() - 3620000, location: 'Bench A2',
      maintenanceIntervalHours: 200, hoursSinceLastMaintenance: 158, totalUsageHours: 480, _prevTemp: 31.0,
    },
    {
      id: 'EQ-003', name: 'DC Power Supply', model: 'Korad KA3305P',
      status: 'available', temperature: 27.8, assignedUser: null, sessionStart: null, location: 'Bench B1',
      maintenanceIntervalHours: 150, hoursSinceLastMaintenance: 45, totalUsageHours: 220, _prevTemp: 27.5,
    },
    {
      id: 'EQ-004', name: 'Digital Multimeter', model: 'Fluke 117',
      status: 'maintenance', temperature: 22.1, assignedUser: null, sessionStart: null, location: 'Bench B2',
      maintenanceIntervalHours: 200, hoursSinceLastMaintenance: 198, totalUsageHours: 601, _prevTemp: 22.1,
    },
    {
      id: 'EQ-005', name: 'Soldering Station', model: 'Hakko FX-888D',
      status: 'in-use', temperature: 43.7, assignedUser: 'RF-003', sessionStart: Date.now() - 1840000, location: 'Bench C1',
      maintenanceIntervalHours: 100, hoursSinceLastMaintenance: 91, totalUsageHours: 390, _prevTemp: 43.0,
    },
  ],

  door: { status: 'closed', lastChanged: Date.now() - 600000 },

  activityLog: [
    { id: 1, time: new Date(Date.now()-3620000), rfid:'RF-001', userName:'Angella Abistado', eqId:'EQ-002', eqName:'Function Generator',  action:'session-start',   note:'' },
    { id: 2, time: new Date(Date.now()-1840000), rfid:'RF-003', userName:'Ailen Cale',       eqId:'EQ-005', eqName:'Soldering Station',   action:'session-start',   note:'' },
    { id: 3, time: new Date(Date.now()-600000),  rfid:'SYSTEM', userName:'System',           eqId:'DOOR',   eqName:'Lab Door',            action:'door-opened',     note:'RFID access' },
    { id: 4, time: new Date(Date.now()-580000),  rfid:'SYSTEM', userName:'System',           eqId:'DOOR',   eqName:'Lab Door',            action:'door-closed',     note:'' },
    { id: 5, time: new Date(Date.now()-7200000), rfid:'RF-002', userName:'Francis Calalo',   eqId:'EQ-001', eqName:'Digital Oscilloscope', action:'session-end',     note:'Duration: 1h 45m' },
    { id: 6, time: new Date(Date.now()-86400000),rfid:'ADMIN',  userName:'Engr. Magon',      eqId:'EQ-004', eqName:'Digital Multimeter',  action:'maintenance-set', note:'Calibration required' },
  ],

  alerts: [],
  requests: [],
  _requestId: 1,
  anomalies: [],
  _logId: 7,
  _anomalyId: 1,
  _simInterval: null,
  _anomalyCooldown: {}, // prevent alert spam: key = type+eqId, value = last fired timestamp

  // ── Auth ───────────────────────────────────────────────────────
  authenticateUser(rfid, pin) { return this.users.find(u => u.rfid === rfid && u.pin === pin) || null; },
  authenticateAdmin(u, p) { return (u === this.admin.username && p === this.admin.password) ? this.admin : null; },
  getSession() { try { const d = sessionStorage.getItem('slems'); return d ? JSON.parse(d) : null; } catch { return null; } },
  setSession(data) { sessionStorage.setItem('slems', JSON.stringify(data)); },
  clearSession() { sessionStorage.removeItem('slems'); },
  requireAuth(role = null) {
    const s = this.getSession();
    if (!s) { window.location.href = 'index.html'; return null; }
    if (role && s.role !== role) { window.location.href = s.role === 'admin' ? 'admin.html' : 'user.html'; return null; }
    return s;
  },

  // ── Helpers ────────────────────────────────────────────────────
  getUserByRfid(rfid) { return this.users.find(u => u.rfid === rfid) || null; },
  getEquipmentById(id) { return this.equipment.find(e => e.id === id) || null; },
  formatDuration(ms) {
    const s = Math.floor(ms/1000), m = Math.floor(s/60), h = Math.floor(m/60);
    if (h > 0) return `${h}h ${m%60}m`; if (m > 0) return `${m}m ${s%60}s`; return `${s}s`;
  },
  formatTime(d) { return new Date(d).toLocaleTimeString('en-PH',{hour:'2-digit',minute:'2-digit',second:'2-digit'}); },
  formatDateTime(d) { return new Date(d).toLocaleString('en-PH',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}); },
  addLog(rfid, userName, eqId, eqName, action, note='') {
    this.activityLog.unshift({ id: this._logId++, time: new Date(), rfid, userName, eqId, eqName, action, note });
    if (this.activityLog.length > 200) this.activityLog.pop();
  },
  pushAlert(message, type='warning') {
    this.alerts.unshift({ id: Date.now(), time: new Date(), message, type, read: false });
    if (this.alerts.length > 50) this.alerts.pop();
  },
  unreadAlerts() { return this.alerts.filter(a => !a.read).length; },
  pendingRequests() { return this.requests.filter(r => r.status === 'pending'); },
  getUserRequests(rfid) { return this.requests.filter(r => r.rfid === rfid); },
  hasPendingRequest(rfid, eqId) { return this.requests.some(r => r.rfid === rfid && r.eqId === eqId && r.status === 'pending'); },

  // ── Predictive Maintenance ────────────────────────────────────
  getHealthScore(eq) {
    const ratio = 1 - (eq.hoursSinceLastMaintenance / eq.maintenanceIntervalHours);
    return Math.max(0, Math.min(100, ratio * 100));
  },
  hoursToMaintenance(eq) {
    return Math.max(0, eq.maintenanceIntervalHours - eq.hoursSinceLastMaintenance);
  },
  predictMaintenanceDate(eq) {
    const hoursLeft = this.hoursToMaintenance(eq);
    const avgHoursPerDay = 4; // assumed average daily use
    const daysLeft = hoursLeft / avgHoursPerDay;
    return new Date(Date.now() + daysLeft * 86400000);
  },
  healthLabel(score) {
    if (score >= 70) return { label: 'Good', cls: 'health-good' };
    if (score >= 40) return { label: 'Fair', cls: 'health-fair' };
    if (score >= 15) return { label: 'Poor', cls: 'health-poor' };
    return { label: 'Critical', cls: 'health-critical' };
  },

  // ── Anomaly Detection ─────────────────────────────────────────
  _canFireAnomaly(key, cooldownMs = 60000) {
    const now = Date.now();
    if (!this._anomalyCooldown[key] || now - this._anomalyCooldown[key] > cooldownMs) {
      this._anomalyCooldown[key] = now;
      return true;
    }
    return false;
  },
  _addAnomaly(type, eqId, eqName, severity, description) {
    const key = type + eqId;
    if (!this._canFireAnomaly(key)) return;
    const anomaly = { id: this._anomalyId++, time: new Date(), type, eqId, eqName, severity, description, resolved: false };
    this.anomalies.unshift(anomaly);
    if (this.anomalies.length > 100) this.anomalies.pop();
    const sevLabel = severity === 'critical' ? '[CRITICAL]' : severity === 'high' ? '[HIGH]' : '[WARNING]';
    this.pushAlert(`${sevLabel} ${eqName}: ${description}`, severity === 'critical' ? 'danger' : 'warning');
    this.addLog('SYSTEM', 'System', eqId, eqName, 'anomaly-detected', `${type}: ${description}`);
  },
  resolveAnomaly(id) {
    const a = this.anomalies.find(x => x.id === id);
    if (a) { a.resolved = true; a.resolvedAt = new Date(); }
  },
  activeAnomalies() { return this.anomalies.filter(a => !a.resolved); },

  // ── Simulation ────────────────────────────────────────────────
  tick() {
    const TICK_HOURS = 3 / 3600; // 3-second tick in hours

    this.equipment.forEach(eq => {
      // Temperature drift
      const target = eq.status === 'in-use' ? (eq.id === 'EQ-005' ? 43 : 31) : 23.5;
      const noise = (Math.random() - 0.5) * (eq.id === 'EQ-005' ? 0.9 : 0.6);
      eq._prevTemp = eq.temperature;
      eq.temperature += noise + (target - eq.temperature) * 0.04;
      eq.temperature = Math.max(19, Math.min(60, eq.temperature));

      // Accumulate usage hours
      if (eq.status === 'in-use') {
        eq.hoursSinceLastMaintenance += TICK_HOURS;
        eq.totalUsageHours += TICK_HOURS;
      }

      // Anomaly: high temperature
      if (eq.temperature > 45 && eq.status !== 'maintenance') {
        this._addAnomaly('temperature-spike', eq.id, eq.name, 'high',
          `Temperature ${eq.temperature.toFixed(1)}C exceeds safe limit (45C)`);
      }

      // Anomaly: rapid temperature change
      const delta = Math.abs(eq.temperature - eq._prevTemp);
      if (delta > 2.5) {
        this._addAnomaly('rapid-temp-change', eq.id, eq.name, 'warning',
          `Rapid temperature change detected: ${delta.toFixed(1)}C in 3s`);
      }

      // Anomaly: extended use (> 3 hours)
      if (eq.status === 'in-use' && eq.sessionStart && (Date.now() - eq.sessionStart > 10800000)) {
        this._addAnomaly('extended-use', eq.id, eq.name, 'warning',
          `Continuous use for ${this.formatDuration(Date.now() - eq.sessionStart)}`);
      }

      // Anomaly: maintenance overdue
      const health = this.getHealthScore(eq);
      if (health < 10 && eq.status !== 'maintenance') {
        this._addAnomaly('maintenance-overdue', eq.id, eq.name, 'critical',
          `Maintenance overdue — health at ${health.toFixed(0)}%`);
      }
    });

    // Anomaly: door open too long (> 3 minutes)
    if (this.door.status === 'open' && Date.now() - this.door.lastChanged > 180000) {
      this._addAnomaly('door-open', 'DOOR', 'Lab Door', 'warning',
        `Door has been open for ${this.formatDuration(Date.now() - this.door.lastChanged)}`);
    }

    // Random door toggle
    if (Math.random() < 0.015) {
      const wasOpen = this.door.status === 'open';
      this.door.status = wasOpen ? 'closed' : 'open';
      this.door.lastChanged = Date.now();
      this.addLog('SYSTEM', 'System', 'DOOR', 'Lab Door', wasOpen ? 'door-closed' : 'door-opened', '');
      if (!wasOpen) this.pushAlert('Lab door opened', 'info');
    }
  },

  startSim(cb) { this._simInterval = setInterval(() => { this.tick(); if (cb) cb(); }, 3000); },
  stopSim() { if (this._simInterval) clearInterval(this._simInterval); },

  // ── Equipment Actions ─────────────────────────────────────────
  // ── Borrow Request Workflow ────────────────────────────────
  submitRequest(rfid, eqId) {
    const eq   = this.getEquipmentById(eqId);
    const user = this.getUserByRfid(rfid);
    if (!eq || !user || eq.status !== 'available') return { ok: false, msg: 'Equipment not available.' };
    if (this.hasPendingRequest(rfid, eqId)) return { ok: false, msg: 'You already have a pending request for this equipment.' };
    const req = { id: this._requestId++, time: new Date(), rfid, userName: user.name, eqId, eqName: eq.name, status: 'pending', note: '' };
    this.requests.unshift(req);
    this.pushAlert(`Borrow request: ${user.name} requests ${eq.name}`, 'info');
    this.addLog(rfid, user.name, eqId, eq.name, 'request-submitted', '');
    return { ok: true, msg: 'Request submitted. Awaiting admin approval.' };
  },

  approveRequest(reqId) {
    const req = this.requests.find(r => r.id === reqId);
    if (!req || req.status !== 'pending') return false;
    const eq   = this.getEquipmentById(req.eqId);
    const user = this.getUserByRfid(req.rfid);
    if (!eq || !user || eq.status !== 'available') { req.status = 'rejected'; req.note = 'Equipment no longer available.'; return false; }
    req.status = 'approved';
    eq.status = 'in-use'; eq.assignedUser = req.rfid; eq.sessionStart = Date.now();
    this.addLog(req.rfid, req.userName, req.eqId, req.eqName, 'session-start', 'Request approved');
    this.pushAlert(`Approved: ${req.userName} — ${req.eqName}`, 'success');
    return true;
  },

  rejectRequest(reqId, reason = '') {
    const req = this.requests.find(r => r.id === reqId);
    if (!req || req.status !== 'pending') return false;
    req.status = 'rejected'; req.note = reason || 'Request rejected by admin.';
    this.addLog(req.rfid, req.userName, req.eqId, req.eqName, 'request-rejected', req.note);
    return true;
  },

  assignEquipment(eqId, rfid) {
    const eq = this.getEquipmentById(eqId);
    const user = this.getUserByRfid(rfid);
    if (!eq || !user || eq.status !== 'available') return false;
    eq.status = 'in-use'; eq.assignedUser = rfid; eq.sessionStart = Date.now();
    this.addLog(rfid, user.name, eqId, eq.name, 'session-start', 'Admin direct assign');
    return true;
  },
  releaseEquipment(eqId) {
    const eq = this.getEquipmentById(eqId);
    if (!eq || eq.status !== 'in-use') return false;
    const user = this.getUserByRfid(eq.assignedUser);
    const dur = eq.sessionStart ? this.formatDuration(Date.now() - eq.sessionStart) : '?';
    this.addLog(eq.assignedUser, user ? user.name : '?', eqId, eq.name, 'session-end', `Duration: ${dur}`);
    eq.status = 'available'; eq.assignedUser = null; eq.sessionStart = null;
    return true;
  },
  setMaintenance(eqId, on) {
    const eq = this.getEquipmentById(eqId);
    if (!eq) return false;
    if (on && eq.status === 'in-use') this.releaseEquipment(eqId);
    if (!on) { eq.hoursSinceLastMaintenance = 0; } // reset on clear
    eq.status = on ? 'maintenance' : 'available';
    this.addLog('ADMIN', 'Admin', eqId, eq.name, on ? 'maintenance-set' : 'maintenance-clear', '');
    return true;
  },
  addEquipment(name, model, location, maintenanceIntervalHours) {
    const id = 'EQ-' + String(this.equipment.length + 1).padStart(3, '0');
    this.equipment.push({
      id, name, model, status: 'available', temperature: 23 + Math.random() * 2,
      assignedUser: null, sessionStart: null, location,
      maintenanceIntervalHours: Number(maintenanceIntervalHours),
      hoursSinceLastMaintenance: 0, totalUsageHours: 0, _prevTemp: 23,
    });
    this.addLog('ADMIN', 'Admin', id, name, 'equipment-added', `${model} at ${location}`);
    return id;
  },
};
