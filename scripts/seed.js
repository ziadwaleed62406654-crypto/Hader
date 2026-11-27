require('dotenv').config();
const mongoose = require('mongoose');
const Event = require('../models/Event');

async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('خطأ: متغير MONGODB_URI غير موجود في ملف البيئة .env');
    process.exit(1);
  }

  try {
    await mongoose.connect(uri);
    console.log('تم الاتصال بقاعدة بيانات MongoDB بنجاح لإضافة البيانات التجريبية.');

    const now = new Date();
    // 3 upcoming sample events with future dates
    const sampleEvents = [
      {
        title: 'ورشة عمل الإسعافات الأولية',
        description: 'ورشة عمل تدريبية وتطبيقية شاملة حول مبادئ الإسعافات الأولية، الإنعاش القلبي الرئوي، والتعامل مع حالات الطوارئ اليومية بكفاءة.',
        type: 'ورشة عمل',
        date: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000), // 14 days in future
        location: 'المنيا - مركز التدريب الرئيسي',
        capacity: 30,
      },
      {
        title: 'محاضرة مقدمة في الذكاء الاصطناعي التوليدي',
        description: 'محاضرة تفاعلية تستعرض المفاهيم الأساسية لنماذج الذكاء الاصطناعي وكيفية الاستفادة منها في تطوير البرمجيات وتحسين الإنتاجية.',
        type: 'محاضرة',
        date: new Date(now.getTime() + 25 * 24 * 60 * 60 * 1000), // 25 days in future
        location: 'القاهرة - قاعة المؤتمرات',
        capacity: 50,
      },
      {
        title: 'لقاء مجتمع مطوري الويب',
        description: 'لقاء تقني مفتوح لمطوري الويب لمناقشة أحدث الأدوات والتقنيات المعاصرة وتبادل الخبرات حول بناء التطبيقات السحابية الحديثة.',
        type: 'لقاء',
        date: new Date(now.getTime() + 35 * 24 * 60 * 60 * 1000), // 35 days in future
        location: 'الإسكندرية - مركز الإبداع والتطوير',
        capacity: 40,
      },
    ];

    let insertedCount = 0;
    for (const item of sampleEvents) {
      // Check if event already exists by title to prevent duplication
      const existing = await Event.findOne({ title: item.title });
      if (!existing) {
        await Event.create(item);
        console.log(`+ تمت إضافة الفعالية: "${item.title}"`);
        insertedCount++;
      } else {
        console.log(`= الفعالية موجودة بالفعل مسبقاً (تم تخطيها): "${item.title}"`);
      }
    }

    console.log(`اكتمل التشغيل: تمت إضافة ${insertedCount} فعالية جديدة.`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('حدث خطأ أثناء إضافة الفعاليات:', error);
    process.exit(1);
  }
}

seed();
