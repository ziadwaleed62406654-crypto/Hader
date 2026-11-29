const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const crypto = require('crypto');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const User = require('../models/User');

// Mutex queues keyed by eventId to ensure thread-safe capacity checking (BR-07)
const registrationLocks = new Map();

async function runWithLock(key, fn) {
  while (registrationLocks.has(key)) {
    await registrationLocks.get(key);
  }
  let resolver;
  const promise = new Promise((resolve) => {
    resolver = resolve;
  });
  registrationLocks.set(key, promise);
  try {
    return await fn();
  } finally {
    registrationLocks.delete(key);
    resolver();
  }
}

// Generate unique registration code: HAD-YYYY-XXXXX
function generateRegistrationCode() {
  const year = new Date().getFullYear();
  const randomChars = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
  return `HAD-${year}-${randomChars}`;
}

// GET /api/events - Return upcoming and expired events in separate status groups
router.get('/', async (req, res) => {
  try {
    const now = new Date();
    const events = await Event.find().sort({ date: 1 }).lean();

    const eventIds = events.map((e) => e._id);
    const registrationCounts = await Registration.aggregate([
      { $match: { eventId: { $in: eventIds } } },
      { $group: { _id: '$eventId', count: { $sum: 1 } } },
    ]);

    const countsMap = new Map();
    registrationCounts.forEach((rc) => {
      countsMap.set(rc._id.toString(), rc.count);
    });

    const data = events.map((event) => {
      const regCount = countsMap.get(event._id.toString()) || 0;
      const availableSeats = Math.max(0, event.capacity - regCount);
      return {
        _id: event._id,
        title: event.title,
        description: event.description,
        type: event.type,
        date: event.date,
        location: event.location,
        capacity: event.capacity,
        availableSeats,
        status: new Date(event.date) <= now ? 'expired' : 'upcoming',
      };
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

// GET /api/events/:id - Retrieve event details (FR-03, BR-06)
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    const event = await Event.findById(id).lean();
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    const regCount = await Registration.countDocuments({ eventId: event._id });
    const availableSeats = Math.max(0, event.capacity - regCount);

    return res.status(200).json({
      success: true,
      data: {
        _id: event._id,
        title: event.title,
        description: event.description,
        type: event.type,
        date: event.date,
        location: event.location,
        capacity: event.capacity,
        availableSeats,
        status: new Date(event.date) <= new Date() ? 'expired' : 'upcoming',
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

// POST /api/events/:id/register - Register for an event (FR-04, FR-05, FR-06, FR-07, FR-08, FR-09, BR-01 to BR-07)
router.post('/:id/register', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({
      success: false,
      message: 'Event not found',
    });
  }

  if (!req.session || !req.session.userId || !mongoose.Types.ObjectId.isValid(req.session.userId)) {
    return res.status(401).json({ success: false, message: 'سجّل الدخول أولاً لإتمام التسجيل' });
  }
  let accountUser;
  try {
    accountUser = await User.findById(req.session.userId).lean();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'يرجى تسجيل الدخول مرة أخرى' });
  }
  if (!accountUser) return res.status(401).json({ success: false, message: 'يرجى تسجيل الدخول مرة أخرى' });
  const { name, email, phone } = { name: accountUser.name, email: accountUser.email, phone: accountUser.phone };

  // BR-04: Server-side validation
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({
      success: false,
      message: 'الاسم مطلوب',
    });
  }

  const emailRegex = /^\S+@\S+\.\S+$/;
  if (!email || typeof email !== 'string' || !emailRegex.test(email.trim())) {
    return res.status(400).json({
      success: false,
      message: 'البريد الإلكتروني غير صالح',
    });
  }

  if (!phone || typeof phone !== 'string' || !phone.trim()) {
    return res.status(400).json({
      success: false,
      message: 'رقم الهاتف مطلوب',
    });
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.trim();

  try {
    const result = await runWithLock(id, async () => {
      const event = await Event.findById(id);
      if (!event) {
        return { status: 404, body: { success: false, message: 'Event not found' } };
      }

      // BR-03: Past events rejection
      const now = new Date();
      if (new Date(event.date) <= now) {
        return { status: 409, body: { success: false, message: 'لقد انقضى موعد الفعالية' } };
      }

      // BR-02: Duplicate registration rejection
      const existingReg = await Registration.findOne({
        eventId: event._id,
        email: cleanEmail,
      });
      if (existingReg) {
        return { status: 409, body: { success: false, message: 'تم التسجيل بهذا البريد الإلكتروني مسبقاً في هذه الفعالية' } };
      }

      // BR-01 & BR-06 & BR-07: Capacity check
      const currentCount = await Registration.countDocuments({ eventId: event._id });
      if (currentCount >= event.capacity) {
        return { status: 409, body: { success: false, message: 'تم الوصول إلى الحد الأقصى لعدد الحضور في الفعالية' } };
      }

      // Unique registration code generation with collision retry
      let registrationCode;
      let isCodeUnique = false;
      while (!isCodeUnique) {
        registrationCode = generateRegistrationCode();
        const existingCode = await Registration.findOne({ registrationCode });
        if (!existingCode) {
          isCodeUnique = true;
        }
      }

      const newRegistration = new Registration({
        eventId: event._id,
        userId: accountUser._id,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        registrationCode,
      });

      await newRegistration.save();

      return {
        status: 201,
        body: {
          success: true,
          message: 'Registration completed successfully',
          data: {
            registrationCode,
          },
        },
      };
    });

    return res.status(result.status).json(result.body);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'تسجيل مكرر',
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

module.exports = router;
