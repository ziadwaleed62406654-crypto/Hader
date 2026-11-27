const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const { requireAdmin } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimiter');

// POST /api/admin/login - Authenticate admin (FR-11, NFR-01, NFR-09)
router.post('/login', loginLimiter, (req, res) => {
  const { password } = req.body || {};
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminPassword || password !== adminPassword) {
    return res.status(401).json({
      success: false,
      message: 'Invalid password',
    });
  }

  req.session.isAdmin = true;
  return res.status(200).json({
    success: true,
    message: 'Login successful',
  });
});

// POST /api/admin/logout - Terminate admin session (FR-12)
router.post('/logout', requireAdmin, (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({
        success: false,
        message: 'Error during logout',
      });
    }
    res.clearCookie('connect.sid');
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  });
});

// GET /api/admin/check-auth - Verify session status
router.get('/check-auth', (req, res) => {
  if (req.session && req.session.isAdmin) {
    return res.status(200).json({
      success: true,
      authenticated: true,
    });
  }
  return res.status(200).json({
    success: true,
    authenticated: false,
  });
});

// --- Protected Admin Event Management Routes (requireAdmin) ---

// GET /api/admin/events - Retrieve all events (past and future)
router.get('/events', requireAdmin, async (req, res) => {
  try {
    const events = await Event.find().sort({ date: -1 }).lean();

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
      const registeredCount = countsMap.get(event._id.toString()) || 0;
      const availableSeats = Math.max(0, event.capacity - registeredCount);
      return {
        _id: event._id,
        title: event.title,
        description: event.description,
        type: event.type,
        date: event.date,
        location: event.location,
        capacity: event.capacity,
        registeredCount,
        availableSeats,
        createdAt: event.createdAt,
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

// POST /api/admin/events - Create new event (FR-13)
router.post('/events', requireAdmin, async (req, res) => {
  try {
    const { title, description, type, date, location, capacity } = req.body || {};

    if (!title || !description || !type || !date || !location || capacity === undefined) {
      return res.status(400).json({
        success: false,
        message: 'جميع الحقول مطلوبة',
      });
    }

    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'تاريخ الفعالية غير صالح',
      });
    }

    const parsedCapacity = Number(capacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'السعة يجب أن تكون رقماً صحيحاً موجباً',
      });
    }

    const newEvent = new Event({
      title: title.trim(),
      description: description.trim(),
      type: type.trim(),
      date: parsedDate,
      location: location.trim(),
      capacity: parsedCapacity,
    });

    await newEvent.save();

    return res.status(201).json({
      success: true,
      message: 'Event created successfully',
      data: {
        _id: newEvent._id,
        title: newEvent.title,
      },
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || 'بيانات إدخال غير صالحة',
    });
  }
});

// PUT /api/admin/events/:id - Update an event (FR-14, BR-08)
router.put('/events/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    const { title, description, type, date, location, capacity } = req.body || {};

    if (title !== undefined) event.title = title.trim();
    if (description !== undefined) event.description = description.trim();
    if (type !== undefined) event.type = type.trim();
    if (location !== undefined) event.location = location.trim();

    if (date !== undefined) {
      const parsedDate = new Date(date);
      if (isNaN(parsedDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: 'تاريخ الفعالية غير صالح',
        });
      }
      event.date = parsedDate;
    }

    if (capacity !== undefined) {
      const parsedCapacity = Number(capacity);
      if (!Number.isInteger(parsedCapacity) || parsedCapacity <= 0) {
        return res.status(400).json({
          success: false,
          message: 'السعة يجب أن تكون رقماً صحيحاً موجباً',
        });
      }
      event.capacity = parsedCapacity;
    }

    await event.save();

    return res.status(200).json({
      success: true,
      message: 'Event updated successfully',
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || 'بيانات إدخال غير صالحة',
    });
  }
});

// DELETE /api/admin/events/:id - Delete an event and cascade delete registrations (FR-15)
router.delete('/events/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Cascade delete associated registrations
    await Registration.deleteMany({ eventId: event._id });
    await Event.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: 'Event deleted successfully',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

// GET /api/admin/events/:id/registrations - Retrieve attendees for a specific event (FR-16)
router.get('/events/:id/registrations', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    const registrations = await Registration.find({ eventId: event._id })
      .sort({ createdAt: -1 })
      .select('_id name email phone registrationCode createdAt')
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        eventId: event._id,
        registrations,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

module.exports = router;
