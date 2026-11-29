const mongoose = require('mongoose');

const registrationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: [true, 'معرف الفعالية مطلوب'],
  },
  name: {
    type: String,
    required: [true, 'الاسم الكامل مطلوب'],
    trim: true,
  },
  email: {
    type: String,
    required: [true, 'البريد الإلكتروني مطلوب'],
    trim: true,
    lowercase: true,
    match: [/^\S+@\S+\.\S+$/, 'البريد الإلكتروني غير صالح'],
  },
  phone: {
    type: String,
    required: [true, 'رقم الهاتف مطلوب'],
    trim: true,
  },
  registrationCode: {
    type: String,
    required: [true, 'رمز التسجيل الفريد مطلوب'],
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Prevent duplicate registrations per event (BR-02)
registrationSchema.index({ eventId: 1, email: 1 }, { unique: true });

// Ensure registration codes are unique
registrationSchema.index({ registrationCode: 1 }, { unique: true });

module.exports = mongoose.model('Registration', registrationSchema);
