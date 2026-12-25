const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true },
  date: { type: Date, required: true, default: Date.now },
  amount: { type: Number, required: true, min: 0.01 },
  mode: { type: String, enum: ['upi', 'bank', 'cash', 'other'], required: true },
  proofUrl: { type: String, default: '' },
  note: { type: String, trim: true, default: '', maxlength: 500 }
}, { timestamps: true });

module.exports = mongoose.model('Payment', paymentSchema);
