// routes/receipts.js
const express = require('express');
const router  = express.Router();
const { q }   = require('../db');
const requireAuth = (req,res,next) => req.session.user ? next() : res.status(401).json({ok:false});

router.get('/', requireAuth, (req,res) => {
  const sess=req.session.user;
  res.json(sess.role==='admin' ? q.allReceipts.all() : q.userReceipts.all(sess.rfid));
});

router.get('/:id', requireAuth, (req,res) => {
  const receipt=q.getReceipt.get(Number(req.params.id));
  if(!receipt) return res.status(404).json({ok:false,msg:'Receipt not found.'});
  if(req.session.user.role==='user'&&receipt.rfid!==req.session.user.rfid)
    return res.status(403).json({ok:false});
  res.json(receipt);
});

module.exports = router;
