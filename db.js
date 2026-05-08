// db.js — SQLite in-memory database using sql.js (pure JS, no native build)
const initSqlJs = require('sql.js');

let db = null; // populated in init()

// Thin prepared-statement emulator: sql.js uses run() and exec() differently
function stmt(sql) {
  // Build a LIMIT 1 variant for .get() only if not already limited
  const sqlGet = /LIMIT\s+\d/i.test(sql) ? sql : sql + ' LIMIT 1';
  return {
    run(...params) { db.run(sql, params); },
    get(...params) {
      const r = db.exec(sqlGet, params);
      if (!r.length || !r[0].values.length) return undefined;
      return rowToObj(r[0].columns, r[0].values[0]);
    },
    all(...params) {
      const r = db.exec(sql, params);
      if (!r.length) return [];
      return r[0].values.map(v => rowToObj(r[0].columns, v));
    },
  };
}
function rowToObj(cols, vals) {
  const o = {};
  cols.forEach((c, i) => o[c] = vals[i]);
  return o;
}
// Run a statement and get lastInsertRowid
function runGetId(sql, params=[]) {
  db.run(sql, params);
  return db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
}

async function init() {
  const SQL = await initSqlJs();
  db = new SQL.Database();

  db.run(`
    CREATE TABLE users (rfid TEXT PRIMARY KEY, name TEXT NOT NULL, student_id TEXT,
      pin TEXT NOT NULL, avatar TEXT, role TEXT DEFAULT 'user');
    CREATE TABLE equipment (id TEXT PRIMARY KEY, name TEXT NOT NULL, model TEXT NOT NULL,
      location TEXT NOT NULL, status TEXT DEFAULT 'available', temperature REAL DEFAULT 23.0,
      prev_temperature REAL DEFAULT 23.0, assigned_user TEXT, session_start INTEGER,
      maintenance_interval_hours INTEGER DEFAULT 200, hours_since_last_maintenance REAL DEFAULT 0,
      total_usage_hours REAL DEFAULT 0);
    CREATE TABLE requests (id INTEGER PRIMARY KEY AUTOINCREMENT, rfid TEXT NOT NULL,
      user_name TEXT NOT NULL, eq_id TEXT NOT NULL, eq_name TEXT NOT NULL,
      status TEXT DEFAULT 'pending', note TEXT DEFAULT '', created_at INTEGER, resolved_at INTEGER);
    CREATE TABLE logs (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER, rfid TEXT NOT NULL,
      user_name TEXT NOT NULL, eq_id TEXT NOT NULL, eq_name TEXT NOT NULL,
      action TEXT NOT NULL, note TEXT DEFAULT '');
    CREATE TABLE alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER,
      message TEXT NOT NULL, type TEXT DEFAULT 'info', read INTEGER DEFAULT 0);
    CREATE TABLE anomalies (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER,
      type TEXT NOT NULL, eq_id TEXT NOT NULL, eq_name TEXT NOT NULL,
      severity TEXT DEFAULT 'warning', description TEXT NOT NULL,
      resolved INTEGER DEFAULT 0, resolved_at INTEGER);
    CREATE TABLE receipts (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER,
      rfid TEXT NOT NULL, user_name TEXT NOT NULL, student_id TEXT,
      eq_id TEXT NOT NULL, eq_name TEXT NOT NULL, eq_model TEXT NOT NULL,
      eq_location TEXT NOT NULL, approved_by TEXT NOT NULL, borrowed_at INTEGER,
      returned_at INTEGER, duration_minutes INTEGER);
    CREATE TABLE door (id INTEGER PRIMARY KEY, status TEXT DEFAULT 'closed', last_changed INTEGER);
    CREATE TABLE anomaly_cooldown (key TEXT PRIMARY KEY, last_fired INTEGER NOT NULL);
  `);

  // Seed users
  const now = Date.now();
  [
    ['RF-001','Angella Abistado','22-03971','3971','AA','user'],
    ['RF-002','Francis Calalo','22-08839','8839','FC','user'],
    ['RF-003','Ailen Cale','22-09975','9975','AC','user'],
    ['RF-004','Celeste Cantal','22-03151','3151','CC','user'],
    ['RF-005','Crisamor De Villa','22-01786','1786','CD','user'],
    ['RF-006','John Macatangay','22-01907','1907','JM','user'],
    ['RF-007','John Rosales','22-03434','3434','JR','user'],
    ['ADMIN','Engr. Selverino Magon',null,'admin123','SM','admin'],
  ].forEach(u => db.run(`INSERT INTO users VALUES (?,?,?,?,?,?)`, u));

  // Seed equipment
  [
    ['EQ-001','Digital Oscilloscope','Rigol DS1054Z','Bench A1','available',24.5,24.5,null,null,200,78,312],
    ['EQ-002','Function Generator','Siglent SDG2042X','Bench A2','in-use',31.2,31.0,'RF-002',now-3620000,200,158,480],
    ['EQ-003','DC Power Supply','Korad KA3305P','Bench B1','available',27.8,27.5,null,null,150,45,220],
    ['EQ-004','Digital Multimeter','Fluke 117','Bench B2','maintenance',22.1,22.1,null,null,200,198,601],
    ['EQ-005','Soldering Station','Hakko FX-888D','Bench C1','in-use',43.7,43.0,'RF-004',now-1840000,100,91,390],
    ['EQ-006','LCR Meter','DE-5000','Bench C2','available',23.3,23.1,null,null,200,12,88],
    ['EQ-007','Variable Autotransformer','Powerstat 116C','Bench D1','available',25.1,24.9,null,null,300,60,145],
  ].forEach(e => db.run(`INSERT INTO equipment VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, e));

  // Door
  db.run(`INSERT INTO door VALUES (1,'closed',?)`, [now - 600000]);

  // Seed logs
  [
    [now-3620000,'RF-002','Francis Calalo','EQ-002','Function Generator','session-start',''],
    [now-1840000,'RF-004','Celeste Cantal','EQ-005','Soldering Station','session-start',''],
    [now-600000,'SYSTEM','System','DOOR','Lab Door','door-opened','RFID access'],
    [now-580000,'SYSTEM','System','DOOR','Lab Door','door-closed',''],
    [now-7200000,'RF-002','Francis Calalo','EQ-001','Digital Oscilloscope','session-end','Duration: 1h 45m'],
    [now-86400000,'ADMIN','Engr. Magon','EQ-004','Digital Multimeter','maintenance-set','Calibration required'],
  ].forEach(l => db.run(`INSERT INTO logs (time,rfid,user_name,eq_id,eq_name,action,note) VALUES (?,?,?,?,?,?,?)`, l));

  return db;
}

// ── Prepared statements (lazy — only valid after init()) ──────────
const q = {
  get getUser()      { return stmt(`SELECT * FROM users WHERE rfid=?`); },
  get allUsers()     { return stmt(`SELECT * FROM users WHERE role='user'`); },
  get allEquip()     { return stmt(`SELECT * FROM equipment`); },
  get getEquip()     { return stmt(`SELECT * FROM equipment WHERE id=?`); },
  updateEquip(status,temp,prevTemp,assignedUser,sessionStart,hrs,total,id) {
    db.run(`UPDATE equipment SET status=?,temperature=?,prev_temperature=?,assigned_user=?,session_start=?,hours_since_last_maintenance=?,total_usage_hours=? WHERE id=?`,
      [status,temp,prevTemp,assignedUser,sessionStart,hrs,total,id]);
  },
  updateTemp(temp,prevTemp,hrs,total,id) {
    db.run(`UPDATE equipment SET temperature=?,prev_temperature=?,hours_since_last_maintenance=?,total_usage_hours=? WHERE id=?`,
      [temp,prevTemp,hrs,total,id]);
  },
  get allRequests()  { return stmt(`SELECT * FROM requests ORDER BY created_at DESC`); },
  get userRequests() { return stmt(`SELECT * FROM requests WHERE rfid=? ORDER BY created_at DESC`); },
  get getRequest()   { return stmt(`SELECT * FROM requests WHERE id=?`); },
  insertRequest(rfid,userName,eqId,eqName) {
    return runGetId(`INSERT INTO requests (rfid,user_name,eq_id,eq_name,created_at) VALUES (?,?,?,?,?)`,
      [rfid,userName,eqId,eqName,Date.now()]);
  },
  updateRequest(status,note,resolvedAt,id) {
    db.run(`UPDATE requests SET status=?,note=?,resolved_at=? WHERE id=?`,[status,note,resolvedAt,id]);
  },
  hasPending(rfid,eqId) {
    const r=db.exec(`SELECT id FROM requests WHERE rfid=? AND eq_id=? AND status='pending' LIMIT 1`,[rfid,eqId]);
    return r.length>0 && r[0].values.length>0;
  },
  get allLogs()      { return stmt(`SELECT * FROM logs ORDER BY time DESC LIMIT 200`); },
  insertLog(time,rfid,userName,eqId,eqName,action,note) {
    db.run(`INSERT INTO logs (time,rfid,user_name,eq_id,eq_name,action,note) VALUES (?,?,?,?,?,?,?)`,
      [time,rfid,userName,eqId,eqName,action,note]);
  },
  get allAlerts()    { return stmt(`SELECT * FROM alerts ORDER BY time DESC LIMIT 50`); },
  insertAlert(time,message,type) {
    return runGetId(`INSERT INTO alerts (time,message,type) VALUES (?,?,?)`,[time,message,type]);
  },
  markAlertsRead()   { db.run(`UPDATE alerts SET read=1`); },
  get allAnomalies() { return stmt(`SELECT * FROM anomalies ORDER BY time DESC LIMIT 100`); },
  insertAnomaly(time,type,eqId,eqName,severity,description) {
    return runGetId(`INSERT INTO anomalies (time,type,eq_id,eq_name,severity,description) VALUES (?,?,?,?,?,?)`,
      [time,type,eqId,eqName,severity,description]);
  },
  resolveAnomaly(now,id) { db.run(`UPDATE anomalies SET resolved=1,resolved_at=? WHERE id=?`,[now,id]); },
  getCooldown(key) {
    const r=db.exec(`SELECT last_fired FROM anomaly_cooldown WHERE key=?`,[key]);
    return r.length>0&&r[0].values.length>0 ? {last_fired:r[0].values[0][0]} : null;
  },
  upsertCooldown(key,now) {
    db.run(`INSERT INTO anomaly_cooldown(key,last_fired) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET last_fired=excluded.last_fired`,[key,now]);
  },
  get getDoor()      { return stmt(`SELECT * FROM door WHERE id=1`); },
  updateDoor(status,now) { db.run(`UPDATE door SET status=?,last_changed=? WHERE id=1`,[status,now]); },
  get allReceipts()  { return stmt(`SELECT * FROM receipts ORDER BY borrowed_at DESC`); },
  get userReceipts() { return stmt(`SELECT * FROM receipts WHERE rfid=? ORDER BY borrowed_at DESC`); },
  get getReceipt()   { return stmt(`SELECT * FROM receipts WHERE id=?`); },
  insertReceipt(reqId,rfid,userName,studentId,eqId,eqName,eqModel,eqLoc,approvedBy,borrowedAt) {
    return runGetId(`INSERT INTO receipts (request_id,rfid,user_name,student_id,eq_id,eq_name,eq_model,eq_location,approved_by,borrowed_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [reqId,rfid,userName,studentId,eqId,eqName,eqModel,eqLoc,approvedBy,borrowedAt]);
  },
  closeReceipt(returnedAt,mins,eqId) {
    db.run(`UPDATE receipts SET returned_at=?,duration_minutes=? WHERE eq_id=? AND returned_at IS NULL`,
      [returnedAt,mins,eqId]);
  },
};

function addLog(rfid,userName,eqId,eqName,action,note='') {
  q.insertLog(Date.now(),rfid,userName,eqId,eqName,action,note);
  return q.allLogs.all()[0];
}

function pushAlert(message,type='warning') {
  const id = q.insertAlert(Date.now(),message,type);
  return q.allAlerts.all().find(a=>a.id===id);
}

function canFireAnomaly(key,cooldownMs=60000) {
  const row = q.getCooldown(key);
  const now = Date.now();
  if (!row || now-row.last_fired > cooldownMs) { q.upsertCooldown(key,now); return true; }
  return false;
}

function getDb() { return db; }
module.exports = { init, q, addLog, pushAlert, canFireAnomaly, get db() { return db; } };
