// routes/requests.js
const express = require('express');
const router  = express.Router();
const { q, addLog, pushAlert } = require('../db');

const requireAdmin = (req,res,next) => req.session.user?.role==='admin' ? next() : res.status(403).json({ok:false});
const requireAuth  = (req,res,next) => req.session.user ? next() : res.status(401).json({ok:false});

router.get('/', requireAuth, (req,res) => {
  const sess=req.session.user;
  res.json(sess.role==='admin' ? q.allRequests.all() : q.userRequests.all(sess.rfid));
});

router.post('/', requireAuth, (req,res) => {
  const io=req.app.get('io'), sess=req.session.user, {eqId}=req.body;
  const eq=q.getEquip.get(eqId), user=q.getUser.get(sess.rfid);
  if(!eq||!user||eq.status!=='available') return res.status(400).json({ok:false,msg:'Equipment not available.'});
  if(q.hasPending(sess.rfid,eqId)) return res.status(400).json({ok:false,msg:'You already have a pending request for this equipment.'});
  const id=q.insertRequest(sess.rfid,user.name,eqId,eq.name);
  const req2=q.getRequest.get(id);
  const log=addLog(sess.rfid,user.name,eqId,eq.name,'request-submitted','');
  io.emit('log:new', log);
  const alert=pushAlert(`Borrow request: ${user.name} requests ${eq.name}`,'info');
  io.to('room:admin').emit('request:new',req2);
  io.to('room:admin').emit('alert:new',alert);
  io.emit('request:updated',req2);
  res.json({ok:true,msg:'Request submitted. Awaiting admin approval.',request:req2});
});

router.patch('/:id/approve', requireAdmin, (req,res) => {
  const io=req.app.get('io');
  const reqRow=q.getRequest.get(Number(req.params.id));
  if(!reqRow||reqRow.status!=='pending') return res.status(400).json({ok:false,msg:'Request not pending.'});
  const eq=q.getEquip.get(reqRow.eq_id), user=q.getUser.get(reqRow.rfid);
  if(!eq||!user||eq.status!=='available') {
    q.updateRequest('rejected','Equipment no longer available.',Date.now(),reqRow.id);
    return res.status(400).json({ok:false,msg:'Equipment no longer available.'});
  }
  q.updateRequest('approved','',Date.now(),reqRow.id);
  q.updateEquip('in-use',eq.temperature,eq.prev_temperature,user.rfid,Date.now(),eq.hours_since_last_maintenance,eq.total_usage_hours,eq.id);
  const receiptId=q.insertReceipt(reqRow.id,user.rfid,user.name,user.student_id,eq.id,eq.name,eq.model,eq.location,req.session.user.name,Date.now());
  const receipt=q.getReceipt.get(receiptId);
  const log=addLog(reqRow.rfid,reqRow.user_name,reqRow.eq_id,reqRow.eq_name,'session-start','Request approved');
  io.emit('log:new', log);
  const alert=pushAlert(`Approved: ${reqRow.user_name} — ${reqRow.eq_name}`,'success');
  const allEq=q.allEquip.all();
  io.emit('request:approved',{requestId:reqRow.id,equipment:allEq,receipt});
  io.emit('equipment:updated',allEq);
  io.to('room:admin').emit('alert:new',alert);
  res.json({ok:true,equipment:allEq,receipt});
});

router.patch('/:id/reject', requireAdmin, (req,res) => {
  const io=req.app.get('io'), reason=req.body.reason||'Request rejected by admin.';
  const reqRow=q.getRequest.get(Number(req.params.id));
  if(!reqRow||reqRow.status!=='pending') return res.status(400).json({ok:false,msg:'Request not pending.'});
  q.updateRequest('rejected',reason,Date.now(),reqRow.id);
  const log=addLog(reqRow.rfid,reqRow.user_name,reqRow.eq_id,reqRow.eq_name,'request-rejected',reason);
  io.emit('log:new', log);
  const updatedReq=q.getRequest.get(reqRow.id);
  io.emit('request:rejected',{requestId:reqRow.id,reason,request:updatedReq});
  res.json({ok:true});
});

module.exports = router;
