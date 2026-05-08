// server.js — SLEMS Express + Socket.io Server
const express  = require('express');
const http     = require('http');
const { Server } = require('socket.io');
const session  = require('express-session');
const path     = require('path');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server);

const sessionMiddleware = session({
  secret: 'slems-ece410-group6-2026',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 8 * 60 * 60 * 1000, httpOnly: true }
});

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(sessionMiddleware);
io.engine.use(sessionMiddleware);
app.use(express.static(path.join(__dirname, 'public')));
app.set('io', io);

io.on('connection', (socket) => {
  socket.on('join', (role) => {
    socket.join('room:' + role);
  });
});

// Wait for DB to init before mounting routes
require('./db').init().then(() => {
  app.use('/api',           require('./routes/auth'));
  app.use('/api/equipment', require('./routes/equipment'));
  app.use('/api/requests',  require('./routes/requests'));
  app.use('/api/logs',      require('./routes/logs'));
  app.use('/api/alerts',    require('./routes/alerts'));
  app.use('/api/receipts',  require('./routes/receipts'));

  require('./sim').startSim(io);

  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => {
    console.log(`\n  SLEMS running at http://localhost:${PORT}`);
    console.log(`  Admin:   username=admin  password=admin123`);
    console.log(`  Student: RFID=RF-001    PIN=3971\n`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
