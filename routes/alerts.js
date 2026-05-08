// routes/alerts.js
const express = require('express');
const router  = express.Router();
const { q }   = require('../db');
const requireAuth = (req,res,next) => req.session.user ? next() : res.status(401).json({ok:false});

router.get('/',            requireAuth, (req,res) => res.json(q.allAlerts.all()));
router.get('/anomalies',   requireAuth, (req,res) => res.json(q.allAnomalies.all()));
router.patch('/mark-read', requireAuth, (req,res) => { q.markAlertsRead(); res.json({ok:true}); });
router.patch('/anomalies/:id/resolve', requireAuth, (req,res) => {
  const io=req.app.get('io');
  q.resolveAnomaly(Date.now(), Number(req.params.id));
  io.emit('anomaly:resolved', { id: Number(req.params.id) });
  res.json({ ok:true, anomalies: q.allAnomalies.all() });
});
module.exports = router;
