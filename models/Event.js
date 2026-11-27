const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'عنوان الفعالية مطلوب'],
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'تفاصيل الفعالية مطلوبة'],
      trim: true,
    },
    type: {
      type: String,
      required: [true, 'نوع الفعالية مطلوب'],
      trim: true,
      enum: {
        values: ['Workshop', 'Lecture', 'Meetup', 'ورشة عمل', 'محاضرة', 'لقاء'],
        message: 'نوع الفعالية غير صالح',
      },
    },
    date: {
      type: Date,
      required: [true, 'تاريخ ووقت الفعالية مطلوب'],
    },
    location: {
      type: String,
      required: [true, 'مكان إقامة الفعالية مطلوب'],
      trim: true,
    },
    capacity: {
      type: Number,
      required: [true, 'السعة الاستيعابية للفعالية مطلوبة'],
      min: [1, 'يجب أن تكون السعة عددًا صحيحًا موجبًا'],
      validate: {
        validator: Number.isInteger,
        message: 'يجب أن تكون السعة عدداً صحيحاً',
      },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Event', eventSchema);
