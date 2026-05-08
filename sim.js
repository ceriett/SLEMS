// sim.js — Server-side simulation tick
const { q, addLog, pushAlert, canFireAnomaly } = require('./db');

const TICK_MS    = 3000;
const TICK_HOURS = TICK_MS / 3600000;

function tick(io) {
  const equipment = q.allEquip.all();

  equipment.forEach(eq => {
    const target = eq.status === 'in-use' ? (eq.id === 'EQ-005' ? 43 : 31) : 23.5;
    const noise  = (Math.random() - 0.5) * (eq.id === 'EQ-005' ? 0.9 : 0.6);
    const newTemp = Math.max(19, Math.min(60,
      eq.temperature + noise + (target - eq.temperature) * 0.04
    ));
    let newHrs   = eq.hours_since_last_maintenance;
    let newTotal = eq.total_usage_hours;
    if (eq.status === 'in-use') { newHrs += TICK_HOURS; newTotal += TICK_HOURS; }

    q.updateTemp(newTemp, eq.temperature, newHrs, newTotal, eq.id);

    if (newTemp > 45 && eq.status !== 'maintenance') {
      if (canFireAnomaly('temp-spike-' + eq.id)) {
        const desc = `Temperature ${newTemp.toFixed(1)}°C exceeds safe limit (45°C)`;
        const aid = q.insertAnomaly(Date.now(),'temperature-spike',eq.id,eq.name,'high',desc);
        const alert = pushAlert(`[HIGH] ${eq.name}: ${desc}`, 'warning');
        const log=addLog('SYSTEM','System',eq.id,eq.name,'anomaly-detected',`temperature-spike: ${desc}`);
        const anom = q.allAnomalies.all().find(a=>a.id===aid);
        io.emit('alert:new', alert);
        io.emit('log:new', log);
        if (anom) io.emit('anomaly:new', anom);
      }
    }

    const delta = Math.abs(newTemp - eq.temperature);
    if (delta > 2.5) {
      if (canFireAnomaly('rapid-temp-' + eq.id)) {
        const desc = `Rapid temperature change: ${delta.toFixed(1)}°C in 3s`;
        const aid = q.insertAnomaly(Date.now(),'rapid-temp-change',eq.id,eq.name,'warning',desc);
        const alert = pushAlert(`[WARNING] ${eq.name}: ${desc}`, 'warning');
        const log=addLog('SYSTEM','System',eq.id,eq.name,'anomaly-detected',`rapid-temp-change: ${desc}`);
        const anom = q.allAnomalies.all().find(a=>a.id===aid);
        io.emit('alert:new', alert);
        io.emit('log:new', log);
        if (anom) io.emit('anomaly:new', anom);
      }
    }

    if (eq.status === 'in-use' && eq.session_start && Date.now()-eq.session_start > 10800000) {
      if (canFireAnomaly('extended-'+eq.id, 300000)) {
        const dur = formatDuration(Date.now()-eq.session_start);
        const desc = `Continuous use for ${dur}`;
        const aid = q.insertAnomaly(Date.now(),'extended-use',eq.id,eq.name,'warning',desc);
        const alert = pushAlert(`[WARNING] ${eq.name}: ${desc}`, 'warning');
        const anom = q.allAnomalies.all().find(a=>a.id===aid);
        io.emit('alert:new', alert);
        if (anom) io.emit('anomaly:new', anom);
      }
    }

    const health = Math.max(0, (1 - newHrs / eq.maintenance_interval_hours) * 100);
    if (health < 10 && eq.status !== 'maintenance') {
      if (canFireAnomaly('maint-'+eq.id, 120000)) {
        const desc = `Maintenance overdue — health at ${health.toFixed(0)}%`;
        const aid = q.insertAnomaly(Date.now(),'maintenance-overdue',eq.id,eq.name,'critical',desc);
        const alert = pushAlert(`[CRITICAL] ${eq.name}: ${desc}`, 'danger');
        const anom = q.allAnomalies.all().find(a=>a.id===aid);
        io.emit('alert:new', alert);
        if (anom) io.emit('anomaly:new', anom);
      }
    }
  });

  // Random door toggle
  const door = q.getDoor.get();
  if (Math.random() < 0.015) {
    const wasOpen = door.status === 'open';
    q.updateDoor(wasOpen ? 'closed' : 'open', Date.now());
    const log=addLog('SYSTEM','System','DOOR','Lab Door', wasOpen ? 'door-closed' : 'door-opened', '');
    if (!wasOpen) { const alert = pushAlert('Lab door opened','info'); io.emit('alert:new', alert); }
    io.emit('door:changed', q.getDoor.get());
    io.emit('log:new', log);
  }

  const freshDoor = q.getDoor.get();
  if (freshDoor.status==='open' && Date.now()-freshDoor.last_changed > 180000) {
    if (canFireAnomaly('door-open', 120000)) {
      const dur = formatDuration(Date.now()-freshDoor.last_changed);
      const desc = `Door has been open for ${dur}`;
      q.insertAnomaly(Date.now(),'door-open','DOOR','Lab Door','warning',desc);
      const alert = pushAlert(`[WARNING] Lab Door: ${desc}`, 'warning');
      io.emit('alert:new', alert);
    }
  }

  io.emit('sim:tick', { equipment: q.allEquip.all(), door: q.getDoor.get() });
}

function formatDuration(ms) {
  const s=Math.floor(ms/1000),m=Math.floor(s/60),h=Math.floor(m/60);
  if(h>0) return `${h}h ${m%60}m`; if(m>0) return `${m}m ${s%60}s`; return `${s}s`;
}

function startSim(io) { setInterval(() => tick(io), TICK_MS); }
module.exports = { startSim };
