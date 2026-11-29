const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const router = express.Router();
const User = require('../models/User');
const { loginLimiter } = require('../middleware/rateLimiter');

const KEY_LENGTH = 64;
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, original] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, KEY_LENGTH);
  const expected = Buffer.from(original, 'hex');
  return expected.length === candidate.length && crypto.timingSafeEqual(candidate, expected);
}
function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, phone: user.phone };
}
function regenerateSession(req) {
  return new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
}

router.get('/me', async (req, res) => {
  try {
    if (!req.session.userId || !mongoose.Types.ObjectId.isValid(req.session.userId)) {
      return res.status(200).json({ success: true, authenticated: false, user: null });
    }
    const user = await User.findById(req.session.userId).lean();
    if (!user) {
      delete req.session.userId;
      return res.status(200).json({ success: true, authenticated: false, user: null });
    }
    return res.json({ success: true, authenticated: true, user: publicUser(user) });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'تعذر التحقق من الحساب حالياً' });
  }
});

router.post('/register', loginLimiter, async (req, res) => {
  try {
    const { name, email, phone, password } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 3 || name.trim().length > 100) {
      return res.status(400).json({ success: false, message: 'اكتب الاسم بالكامل (3 أحرف على الأقل)' });
    }
    if (typeof email !== 'string' || !/^\\S+@\\S+\\.\\S+$/.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'البريد الإلكتروني غير صالح' });
    }
    if (typeof phone !== 'string' || phone.trim().length < 7 || phone.trim().length > 25) {
      return res.status(400).json({ success: false, message: 'رقم الهاتف غير صالح' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ success: false, message: 'كلمة المرور يجب ألا تقل عن 8 أحرف' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({ success: false, message: 'هذا البريد مسجل بالفعل، سجّل الدخول بدلاً من ذلك' });
    }
    const user = await User.create({
      name: name.trim(), email: normalizedEmail, phone: phone.trim(),
      passwordHash: hashPassword(password),
    });
    await regenerateSession(req);
    req.session.userId = user._id.toString();
    return res.status(201).json({ success: true, user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'هذا البريد مسجل بالفعل' });
    return res.status(500).json({ success: false, message: 'حدث خطأ أثناء إنشاء الحساب' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ success: false, message: 'أدخل البريد الإلكتروني وكلمة المرور' });
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ success: false, message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    }
    await regenerateSession(req);
    req.session.userId = user._id.toString();
    return res.json({ success: true, user: publicUser(user) });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'حدث خطأ أثناء تسجيل الدخول' });
  }
});

router.post('/logout', (req, res) => {
  delete req.session.userId;
  return res.json({ success: true });
});

module.exports = router;
