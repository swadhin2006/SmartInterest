const mongoose = require('mongoose');

const contactSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  mobile: { type: String, required: true, trim: true, maxlength: 24 },
  email: { type: String, trim: true, lowercase: true, default: '', maxlength: 254 },
  type: { type: String, enum: ['borrower', 'lender'], required: true },
  notes: { type: String, trim: true, default: '', maxlength: 1000 }
}, { timestamps: true });

module.exports = mongoose.model('Contact', contactSchema);
