require('dotenv').config();
const express = require('express');
const reminders = require('./src/reminders');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(express.static('public'));
app.use('/landing', express.static('landing'));
app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/arabize', require('./src/routes/arabize'));
app.use('/api', require('./src/routes/appointments'));

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Sahatek running on http://localhost:${port}`);
  reminders.start();
});
