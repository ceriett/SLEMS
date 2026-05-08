// routes/logs.js
const express = require('express');
const router  = express.Router();
const { q }   = require('../db');
const requireAuth = (req,res,next) => req.session.user ? next() : res.status(401).json({ok:false});

router.get('/', requireAuth, (req,res) => res.json(q.allLogs.all()));

router.get('/export.csv', requireAuth, (req,res) => {
  const logs   = q.allLogs.all();
  const header = 'ID,Time,RFID,User,Equipment ID,Equipment,Action,Note';
  const rows   = logs.map(l=>[
    l.id, new Date(l.time).toLocaleString('en-PH'), l.rfid,
    `"${l.user_name}"`, l.eq_id, `"${l.eq_name}"`, l.action,
    `"${(l.note||'').replace(/"/g,'""')}"`
  ].join(','));
  res.setHeader('Content-Type','text/csv');
  res.setHeader('Content-Disposition','attachment; filename="slems-activity-log.csv"');
  res.send([header,...rows].join('\r\n'));
});

module.exports = router;
