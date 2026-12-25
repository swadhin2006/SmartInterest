const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
  amount: { type: Number, required: true, min: 1 },
  type: { type: String, enum: ['given', 'taken'], required: true },
  interestRate: { type: Number, required: true, min: 0, max: 100 },
  startDate: { type: Date, required: true },
  dueDate: { type: Date, default: null },
  notes: { type: String, trim: true, default: '', maxlength: 1000 },
  status: { type: String, enum: ['active', 'partial', 'settled'], default: 'active' },
  paidAmount: { type: Number, min: 0, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model('Transaction', transactionSchema);
