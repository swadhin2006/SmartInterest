const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const Contact = require('../models/Contact');
const Transaction = require('../models/Transaction');
const Payment = require('../models/Payment');
const User = require('../models/User');
const authenticate = require('../middleware/auth');

const router = express.Router();
const uploadDirectory = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadDirectory, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (req, file, done) => done(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, done) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(file.mimetype)) {
      const error = new Error('Proof must be a JPG, PNG, WEBP, or PDF file');
      error.statusCode = 400;
      return done(error);
    }
    done(null, true);
  }
});

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET || 'development-secret', { expiresIn: '7d' });
}

function simpleInterest(principal, annualRate, start, end = new Date()) {
  const days = Math.max(0, Math.floor((new Date(end) - new Date(start)) / 86400000));
  return principal * annualRate * (days / 365) / 100;
}

function validDate(value) {
  return value && !Number.isNaN(new Date(value).getTime());
}

router.post('/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password are required' });
    const user = await User.findOne({ email: String(email).trim().toLowerCase() }).select('+password');
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
    res.json({ success: true, token: signToken(user), user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { next(error); }
});

router.post('/auth/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!name || !email || password.length < 8) {
      return res.status(400).json({ success: false, message: 'Name, email, and a password of at least 8 characters are required' });
    }
    if (await User.exists({ email })) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    }
    const user = await User.create({ name, email, password: await bcrypt.hash(password, 10), role: 'staff' });
    res.status(201).json({ success: true, token: signToken(user), user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { next(error); }
});

router.use(authenticate);

router.get('/auth/me', (req, res) => {
  res.json({ success: true, user: { id: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role } });
});

router.put('/auth/profile', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!name || !email) {
      return res.status(400).json({ success: false, message: 'Name and email are required' });
    }
    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(404).json({ success: false, message: 'Account not found' });
    if (req.body.newPassword) {
      if (!req.body.currentPassword || !(await bcrypt.compare(req.body.currentPassword, user.password))) {
        return res.status(400).json({ success: false, message: 'Current password is incorrect' });
      }
      if (String(req.body.newPassword).length < 8) {
        return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
      }
      user.password = await bcrypt.hash(req.body.newPassword, 10);
    }
    user.name = name;
    user.email = email;
    await user.save();
    res.json({ success: true, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { next(error); }
});

router.get('/dashboard', async (req, res, next) => {
  try {
    const [contacts, transactions, payments] = await Promise.all([
      Contact.countDocuments(),
      Transaction.find().populate('contactId', 'name type').sort({ createdAt: -1 }),
      Payment.find().sort({ date: -1 })
    ]);
    const given = transactions.filter((item) => item.type === 'given');
    const taken = transactions.filter((item) => item.type === 'taken');
    const today = new Date();
    const paymentsByTransaction = new Map();
    for (const payment of payments) {
      const id = String(payment.transactionId);
      paymentsByTransaction.set(id, (paymentsByTransaction.get(id) || 0) + payment.amount);
    }
    const dueSoon = transactions.filter((item) =>
      item.status !== 'settled' && item.dueDate &&
      new Date(item.dueDate) >= today &&
      new Date(item.dueDate) <= new Date(today.getTime() + 7 * 86400000)
    );
    const overdue = transactions.filter((item) =>
      item.status !== 'settled' && item.dueDate && new Date(item.dueDate) < today
    );
    const interestEarned = given.reduce((sum, item) =>
      sum + simpleInterest(item.amount, item.interestRate, item.startDate, today), 0);
    const interestOwed = taken.reduce((sum, item) =>
      sum + simpleInterest(item.amount, item.interestRate, item.startDate, today), 0);
    const outstanding = (items) => items.reduce((sum, item) => {
      const interest = simpleInterest(item.amount, item.interestRate, item.startDate, today);
      return sum + Math.max(0, item.amount + interest - (paymentsByTransaction.get(String(item._id)) || 0));
    }, 0);
    const monthlyInterest = Array.from({ length: 6 }, (_, index) => {
      const monthStart = new Date(today.getFullYear(), today.getMonth() - 5 + index, 1);
      const monthEnd = new Date(today.getFullYear(), today.getMonth() - 4 + index, 1);
      const accrualEnd = monthEnd < today ? monthEnd : today;
      const interestForMonth = (items) => items.reduce((sum, item) => {
        const start = new Date(item.startDate) > monthStart ? new Date(item.startDate) : monthStart;
        const end = accrualEnd;
        if (end <= start) return sum;
        return sum + simpleInterest(item.amount, item.interestRate, start, end);
      }, 0);
      return {
        month: monthStart.toLocaleDateString('en-US', { month: 'short' }),
        earned: Math.round(interestForMonth(given)),
        owed: Math.round(interestForMonth(taken))
      };
    });
    const monthlyRepayments = Array.from({ length: 6 }, (_, index) => {
      const monthStart = new Date(today.getFullYear(), today.getMonth() - 5 + index, 1);
      const monthEnd = new Date(today.getFullYear(), today.getMonth() - 4 + index, 1);
      return {
        month: monthStart.toLocaleDateString('en-US', { month: 'short' }),
        total: Math.round(payments.reduce((sum, payment) => {
          const date = new Date(payment.date);
          return date >= monthStart && date < monthEnd ? sum + payment.amount : sum;
        }, 0))
      };
    });
    res.json({
      success: true,
      data: {
        contacts,
        given: given.reduce((sum, item) => sum + item.amount, 0),
        taken: taken.reduce((sum, item) => sum + item.amount, 0),
        interestAccrued: Math.round(interestEarned),
        interestEarned: Math.round(interestEarned),
        interestOwed: Math.round(interestOwed),
        receivables: Math.round(outstanding(given)),
        payables: Math.round(outstanding(taken)),
        collected: Math.round(payments.reduce((sum, item) => sum + item.amount, 0)),
        monthlyRepayments,
        activeTransactions: transactions.filter((item) => item.status !== 'settled').length,
        dueSoon,
        overdue,
        monthlyInterest,
        recentTransactions: transactions.slice(0, 6)
      }
    });
  } catch (error) { next(error); }
});

router.get('/contacts', async (req, res, next) => {
  try { res.json({ success: true, data: await Contact.find().sort({ createdAt: -1 }) }); } catch (error) { next(error); }
});

router.post('/contacts', async (req, res, next) => {
  try { res.status(201).json({ success: true, data: await Contact.create(req.body) }); } catch (error) { next(error); }
});

router.put('/contacts/:id', async (req, res, next) => {
  try {
    const contact = await Contact.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!contact) return res.status(404).json({ success: false, message: 'Contact not found' });
    res.json({ success: true, data: contact });
  } catch (error) { next(error); }
});

router.delete('/contacts/:id', async (req, res, next) => {
  try {
    if (await Transaction.exists({ contactId: req.params.id })) {
      return res.status(409).json({ success: false, message: 'This contact has transactions and cannot be deleted' });
    }
    const contact = await Contact.findByIdAndDelete(req.params.id);
    if (!contact) return res.status(404).json({ success: false, message: 'Contact not found' });
    res.json({ success: true, message: 'Contact deleted' });
  } catch (error) { next(error); }
});

router.get('/transactions', async (req, res, next) => {
  try {
    const query = {};
    if (['given', 'taken'].includes(req.query.type)) query.type = req.query.type;
    if (['active', 'partial', 'settled'].includes(req.query.status)) query.status = req.query.status;
    res.json({ success: true, data: await Transaction.find(query).populate('contactId', 'name mobile type').sort({ createdAt: -1 }) });
  } catch (error) { next(error); }
});

router.post('/transactions', async (req, res, next) => {
  try {
    if (!validDate(req.body.startDate) || (req.body.dueDate && !validDate(req.body.dueDate))) {
      return res.status(400).json({ success: false, message: 'Enter valid transaction dates' });
    }
    const transaction = await Transaction.create(req.body);
    res.status(201).json({ success: true, data: await transaction.populate('contactId', 'name mobile type') });
  } catch (error) { next(error); }
});

router.put('/transactions/:id', async (req, res, next) => {
  try {
    const transaction = await Transaction.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }).populate('contactId', 'name mobile type');
    if (!transaction) return res.status(404).json({ success: false, message: 'Transaction not found' });
    res.json({ success: true, data: transaction });
  } catch (error) { next(error); }
});

router.delete('/transactions/:id', async (req, res, next) => {
  try {
    if (await Payment.exists({ transactionId: req.params.id })) {
      return res.status(409).json({ success: false, message: 'This transaction has payments and cannot be deleted' });
    }
    const transaction = await Transaction.findByIdAndDelete(req.params.id);
    if (!transaction) return res.status(404).json({ success: false, message: 'Transaction not found' });
    res.json({ success: true, message: 'Transaction deleted' });
  } catch (error) { next(error); }
});

router.get('/payments', async (req, res, next) => {
  try {
    res.json({ success: true, data: await Payment.find().populate({
      path: 'transactionId',
      populate: { path: 'contactId', select: 'name type' }
    }).sort({ date: -1 }) });
  } catch (error) { next(error); }
});

router.get('/proofs/:filename', (req, res, next) => {
  const filename = path.basename(req.params.filename);
  if (filename !== req.params.filename) {
    return res.status(400).json({ success: false, message: 'Invalid proof file name' });
  }
  res.sendFile(path.join(uploadDirectory, filename), (error) => {
    if (error && !res.headersSent) {
      if (error.status === 404) return res.status(404).json({ success: false, message: 'Proof file not found' });
      next(error);
    }
  });
});

router.post('/payments', upload.single('proof'), async (req, res, next) => {
  try {
    const transaction = await Transaction.findById(req.body.transactionId);
    if (!transaction) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: 'Transaction not found' });
    }
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero' });
    const payment = await Payment.create({
      transactionId: transaction._id,
      date: req.body.date || new Date(),
      amount,
      mode: req.body.mode,
      note: req.body.note || '',
      proofUrl: req.file ? `/api/proofs/${req.file.filename}` : ''
    });
    transaction.paidAmount += amount;
    const interest = simpleInterest(transaction.amount, transaction.interestRate, transaction.startDate, new Date());
    transaction.status = transaction.paidAmount >= transaction.amount + interest ? 'settled' : 'partial';
    await transaction.save();
    res.status(201).json({ success: true, data: await payment.populate({
      path: 'transactionId',
      populate: { path: 'contactId', select: 'name type' }
    }) });
  } catch (error) {
    if (req.file) fs.unlink(req.file.path, () => {});
    next(error);
  }
});

router.post('/calculator', (req, res) => {
  const principal = Number(req.body.principal);
  const annualRate = Number(req.body.annualRate);
  const startDate = req.body.startDate;
  const endDate = req.body.endDate || new Date();
  if (!Number.isFinite(principal) || principal <= 0 || !Number.isFinite(annualRate) || annualRate < 0 ||
      !validDate(startDate) || !validDate(endDate) || new Date(endDate) < new Date(startDate)) {
    return res.status(400).json({ success: false, message: 'Enter a positive amount, non-negative annual rate, and valid date range' });
  }
  const days = Math.floor((new Date(endDate) - new Date(startDate)) / 86400000);
  const calculationType = req.body.calculationType === 'compound' ? 'compound' : 'simple';
  const compoundingPeriods = { daily: 365, monthly: 12, yearly: 1 };
  const frequency = compoundingPeriods[req.body.frequency] ? req.body.frequency : 'monthly';
  const interest = calculationType === 'compound'
    ? principal * (Math.pow(1 + annualRate / 100 / compoundingPeriods[frequency], compoundingPeriods[frequency] * days / 365) - 1)
    : simpleInterest(principal, annualRate, startDate, endDate);
  res.json({ success: true, data: { days, calculationType, frequency, interest: Math.round(interest * 100) / 100, totalPayable: Math.round((principal + interest) * 100) / 100 } });
});

router.get('/backup', async (req, res, next) => {
  try {
    const [contacts, transactions, payments] = await Promise.all([
      Contact.find().lean(), Transaction.find().lean(), Payment.find().lean()
    ]);
    res.json({ success: true, exportedAt: new Date().toISOString(), data: { contacts, transactions, payments } });
  } catch (error) { next(error); }
});

router.post('/restore', async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only workspace admins can restore backups' });
    }
    const backup = req.body?.data;
    if (!backup || !Array.isArray(backup.contacts) || !Array.isArray(backup.transactions) || !Array.isArray(backup.payments)) {
      return res.status(400).json({ success: false, message: 'Backup must include contacts, transactions, and payments arrays' });
    }
    if (backup.contacts.length > 5000 || backup.transactions.length > 10000 || backup.payments.length > 20000) {
      return res.status(413).json({ success: false, message: 'Backup exceeds the supported record limits' });
    }
    const contacts = backup.contacts.map((record) => new Contact(record));
    const transactions = backup.transactions.map((record) => new Transaction(record));
    const payments = backup.payments.map((record) => new Payment(record));
    await Promise.all([
      ...contacts.map((record) => record.validate()),
      ...transactions.map((record) => record.validate()),
      ...payments.map((record) => record.validate())
    ]);
    const contactIds = new Set(contacts.map((record) => String(record._id)));
    const transactionIds = new Set(transactions.map((record) => String(record._id)));
    const externalContactIds = [...new Set(transactions.map((record) => String(record.contactId)).filter((id) => !contactIds.has(id)))];
    const externalTransactionIds = [...new Set(payments.map((record) => String(record.transactionId)).filter((id) => !transactionIds.has(id)))];
    const [existingContacts, existingTransactions] = await Promise.all([
      externalContactIds.length ? Contact.countDocuments({ _id: { $in: externalContactIds } }) : 0,
      externalTransactionIds.length ? Transaction.countDocuments({ _id: { $in: externalTransactionIds } }) : 0
    ]);
    if (existingContacts !== externalContactIds.length || existingTransactions !== externalTransactionIds.length) {
      return res.status(400).json({ success: false, message: 'Backup references contacts or transactions that are missing from both the backup and database' });
    }
    const bulkUpsert = async (Model, records) => {
      if (!records.length) return;
      await Model.bulkWrite(records.map((record) => ({
        replaceOne: { filter: { _id: record._id }, replacement: record.toObject(), upsert: true }
      })));
    };
    await bulkUpsert(Contact, contacts);
    await bulkUpsert(Transaction, transactions);
    await bulkUpsert(Payment, payments);
    res.json({ success: true, message: 'Backup records merged successfully', data: { contacts: contacts.length, transactions: transactions.length, payments: payments.length } });
  } catch (error) { next(error); }
});

module.exports = router;
