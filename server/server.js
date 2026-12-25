require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const apiRoutes = require('./routes/api');
const { notFound, errorHandler } = require('./middleware/error');
const User = require('./models/User');

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));
app.get('/api/health', (req, res) => res.json({ success: true, status: 'ok', mongodb: mongoose.connection.readyState === 1 }));
app.use('/api', apiRoutes);
app.use(notFound);
app.use(errorHandler);

async function seedDatabase() {
  if (await User.countDocuments()) return;
  const name = process.env.ADMIN_NAME || 'SmartInterestX Admin';
  const email = (process.env.ADMIN_EMAIL || 'admin@smartinterestx.com').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  await User.create({ name, email, password: await bcrypt.hash(password, 10), role: 'admin' });
  console.log(`Created initial admin account: ${email}`);
}

async function start() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smartinterestx';
  try {
    await mongoose.connect(mongoUri);
    await seedDatabase();
    console.log('MongoDB connected');
  } catch (error) {
    console.error(`MongoDB unavailable: ${error.message}`);
    console.error('Start MongoDB or set MONGODB_URI to persist data.');
  }
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`SmartInterestX API running on http://localhost:${port}`));
}

start();
