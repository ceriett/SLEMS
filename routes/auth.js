// routes/auth.js
const express = require('express');
const router  = express.Router();
const { q }   = require('../db');

router.post('/login', (req, res) => {
  const { rfid, pin, username, password } = req.body;
  if (rfid) {
    const user = q.getUser.get(rfid.trim().toUpperCase());
    if (!user || user.pin !== pin || user.role !== 'user')
      return res.status(401).json({ ok:false, msg:'Invalid RFID or PIN.' });
    req.session.user = { rfid:user.rfid, name:user.name, student_id:user.student_id, avatar:user.avatar, role:'user' };
    return res.json({ ok:true, role:'user', redirect:'/user.html' });
  }
  if (username) {
    const admin = q.getUser.get('ADMIN');
    if (!admin || username.trim() !== 'admin' || password !== admin.pin)
      return res.status(401).json({ ok:false, msg:'Invalid credentials.' });
    req.session.user = { rfid:'ADMIN', name:admin.name, avatar:admin.avatar, role:'admin' };
    return res.json({ ok:true, role:'admin', redirect:'/admin.html' });
  }
  res.status(400).json({ ok:false, msg:'Missing credentials.' });
});

router.post('/logout', (req, res) => { req.session.destroy(() => res.json({ ok:true })); });

router.get('/me', (req, res) => {
  if (!req.session.user) return res.status(401).json({ ok:false });
  res.json({ ok:true, ...req.session.user });
});

module.exports = router;
