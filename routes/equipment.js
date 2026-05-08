// routes/equipment.js
const express = require('express');
const router  = express.Router();
const { q, addLog } = require('../db');

const requireAdmin = (req,res,next) => req.session.user?.role==='admin' ? next() : res.status(403).json({ok:false});
const requireAuth  = (req,res,next) => req.session.user ? next() : res.status(401).json({ok:false});

function fmtDur(ms) {
  const s=Math.floor(ms/1000),m=Math.floor(s/60),h=Math.floor(m/60);
  if(h>0) return `${h}h ${m%60}m`; if(m>0) return `${m}m ${s%60}s`; return `${s}s`;
}

router.get('/',       requireAuth,  (req,res) => res.json(q.allEquip.all()));
router.get('/users',  requireAdmin, (req,res) => res.json(q.allUsers.all()));
router.get('/door',   requireAuth,  (req,res) => res.json(q.getDoor.get()));

router.patch('/:id/assign', requireAdmin, (req,res) => {
  const io=req.app.get('io'), eq=q.getEquip.get(req.params.id), user=q.getUser.get(req.body.rfid);
  if(!eq||!user||eq.status!=='available') return res.status(400).json({ok:false,msg:'Equipment not available.'});
  q.updateEquip('in-use',eq.temperature,eq.prev_temperature,user.rfid,Date.now(),eq.hours_since_last_maintenance,eq.total_usage_hours,eq.id);
  const log=addLog(user.rfid,user.name,eq.id,eq.name,'session-start','Admin direct assign');
  io.emit('log:new', log);
  const allEq=q.allEquip.all(); io.emit('equipment:updated',allEq); res.json({ok:true,equipment:allEq});
});

router.patch('/:id/release', requireAdmin, (req,res) => {
  const io=req.app.get('io'), eq=q.getEquip.get(req.params.id);
  if(!eq||eq.status!=='in-use') return res.status(400).json({ok:false,msg:'Not in use.'});
  const user=eq.assigned_user?q.getUser.get(eq.assigned_user):null;
  const dur=eq.session_start?fmtDur(Date.now()-eq.session_start):'?';
  const mins=eq.session_start?Math.round((Date.now()-eq.session_start)/60000):null;
  q.closeReceipt(Date.now(),mins,eq.id);
  q.updateEquip('available',eq.temperature,eq.prev_temperature,null,null,eq.hours_since_last_maintenance,eq.total_usage_hours,eq.id);
  const log=addLog(eq.assigned_user||'ADMIN',user?user.name:'?',eq.id,eq.name,'session-end',`Duration: ${dur}`);
  io.emit('log:new', log);
  const allEq=q.allEquip.all(); io.emit('equipment:updated',allEq); res.json({ok:true,equipment:allEq});
});

router.patch('/:id/maintenance', requireAdmin, (req,res) => {
  const io=req.app.get('io'), on=req.body.on, eq=q.getEquip.get(req.params.id);
  if(!eq) return res.status(404).json({ok:false});
  if(on&&eq.status==='in-use') {
    const user=eq.assigned_user?q.getUser.get(eq.assigned_user):null;
    const dur=eq.session_start?fmtDur(Date.now()-eq.session_start):'?';
    const mins=eq.session_start?Math.round((Date.now()-eq.session_start)/60000):null;
    q.closeReceipt(Date.now(),mins,eq.id);
    const log1=addLog(eq.assigned_user||'ADMIN',user?user.name:'?',eq.id,eq.name,'session-end',`Duration: ${dur}`);
    io.emit('log:new', log1);
  }
  q.updateEquip(on?'maintenance':'available',eq.temperature,eq.prev_temperature,null,null,on?eq.hours_since_last_maintenance:0,eq.total_usage_hours,eq.id);
  const log2=addLog('ADMIN','Admin',eq.id,eq.name,on?'maintenance-set':'maintenance-clear','');
  io.emit('log:new', log2);
  const allEq=q.allEquip.all(); io.emit('equipment:updated',allEq); res.json({ok:true,equipment:allEq});
});

router.post('/', requireAdmin, (req,res) => {
  const io=req.app.get('io'), {name,model,location,maintenanceIntervalHours}=req.body;
  if(!name||!model||!location) return res.status(400).json({ok:false,msg:'Missing fields.'});
  const existing=q.allEquip.all();
  const id='EQ-'+String(existing.length+1).padStart(3,'0');
  const temp=23+Math.random()*2;
  const {db}=require('../db');
  db.run(`INSERT INTO equipment (id,name,model,location,temperature,prev_temperature,maintenance_interval_hours) VALUES (?,?,?,?,?,?,?)`,
    [id,name,model,location,temp,temp,Number(maintenanceIntervalHours)||200]);
  const log=addLog('ADMIN','Admin',id,name,'equipment-added',`${model} at ${location}`);
  io.emit('log:new', log);
  const allEq=q.allEquip.all(); io.emit('equipment:updated',allEq); res.json({ok:true,id,equipment:allEq});
});

module.exports = router;
