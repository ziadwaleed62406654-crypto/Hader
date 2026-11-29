const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Set environment variables for testing
process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'TestAdminSecretPassword2026';
process.env.SESSION_SECRET = 'TestSessionSecretRandomString123';
process.env.PORT = '3001';
process.env.MONGOMS_DOWNLOAD_DIR = 'D:\\.mongodb-binaries';

const Event = require('../models/Event');
const Registration = require('../models/Registration');
const app = require('../server');

let mongoServer;
let server;
let baseUrl;\nlet visitorCookie;

// Helper to make HTTP requests
function request(method, urlPath, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, baseUrl);
    const headers = options.headers || {};
    if (options.body && typeof options.body === 'object' && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const requestCookie = options.cookie || (method === 'POST' && urlPath.startsWith('/api/events/') && urlPath.endsWith('/register') ? visitorCookie : null);
    if (requestCookie) {
      headers['Cookie'] = requestCookie;
    }

    const req = http.request(
      url,
      {
        method,
        headers,
      },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          let data;
          try {
            data = JSON.parse(rawData);
          } catch (e) {
            data = rawData;
          }
          const setCookie = res.headers['set-cookie'];
          resolve({
            status: res.statusCode,
            headers: res.headers,
            data,
            cookie: setCookie ? setCookie[0].split(';')[0] : null,
          });
        });
      }
    );

    req.on('error', reject);

    if (options.body) {
      req.write(typeof options.body === 'object' ? JSON.stringify(options.body) : options.body);
    }
    req.end();
  });
}

const testResults = [];

function assert(condition, message) {
  if (!condition) {
    testResults.push({ success: false, message });
    console.error(`❌ FAIL: ${message}`);
    throw new Error(message);
  } else {
    testResults.push({ success: true, message });
    console.log(`✅ PASS: ${message}`);
  }
}

async function runAllTests() {
  console.log('\n=============================================');
  console.log('   بدء تشغيل الاختبارات الشاملة لمنصة حاضر   ');
  console.log('=============================================\n');

  try {
    // 1. Initialize In-Memory MongoDB
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    process.env.MONGODB_URI = uri;
    await mongoose.connect(uri);
    console.log('🔗 تم الاتصال بقاعدة بيانات MongoDB التجريبية بنجاح.');

    // 2. Start HTTP Server
    server = app.listen(0);
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;
    console.log(`🌐 تم تشغيل سيرفر الاختبار على: ${baseUrl}\n`);

    // --- TEST 1: اختبار وجود الصفحات الخمس الأساسية وعملها (HTTP 200) ---
    console.log('--- اختبار الصفحات الخمس الأساسية ---');
    const homePage = await request('GET', '/');
    assert(homePage.status === 200 && homePage.data.includes('حاضر'), 'الصفحة الرئيسية (/) تعمل وتستجيب بـ 200');

    const eventPage = await request('GET', '/event');
    assert(eventPage.status === 200 && eventPage.data.includes('تفاصيل الفعالية'), 'صفحة تفاصيل الفعالية (/event) تعمل وتستجيب بـ 200');

    const confirmPage = await request('GET', '/confirmation');
    assert(confirmPage.status === 200 && confirmPage.data.includes('تأكيد التسجيل'), 'صفحة تأكيد التسجيل (/confirmation) تعمل وتستجيب بـ 200');

    const loginPage = await request('GET', '/admin/login');
    assert(loginPage.status === 200 && loginPage.data.includes('دخول المسؤول'), 'صفحة تسجيل دخول المسؤول (/admin/login) تعمل وتستجيب بـ 200');

    const adminPageUnauth = await request('GET', '/admin');
    assert(adminPageUnauth.status === 302, 'لوحة تحكم المسؤول (/admin) محمية وتعيد التوجيه 302 عند عدم وجود جلسة');

    // --- TEST 2: التحقق من حماية الـ API للمسؤول (BR-05) ---
    console.log('\n--- اختبار حماية مسارات الإدارة (BR-05) ---');
    const unauthEvents = await request('GET', '/api/admin/events');
    assert(unauthEvents.status === 401 && unauthEvents.data.success === false, 'رفض طلب GET /api/admin/events بدون مصادقة (401 Unauthorized)');

    const unauthCreate = await request('POST', '/api/admin/events', { body: {} });
    assert(unauthCreate.status === 401 && unauthCreate.data.success === false, 'رفض طلب POST /api/admin/events بدون مصادقة (401 Unauthorized)');

    // --- TEST 3: تسجيل دخول المسؤول بكلمة المرور (FR-11, US-05) ---
    console.log('\n--- اختبار مصادقة المسؤول وإدارة الجلسات ---');
    const wrongLogin = await request('POST', '/api/admin/login', { body: { password: 'wrongPassword' } });
    assert(wrongLogin.status === 401 && wrongLogin.data.success === false, 'رفض تسجيل الدخول بكلمة مرور خاطئة (401)');

    const correctLogin = await request('POST', '/api/admin/login', { body: { password: process.env.ADMIN_PASSWORD } });
    assert(correctLogin.status === 200 && correctLogin.data.success === true, 'نجاح تسجيل الدخول بكلمة المرور الصحيحة (200)');
    const adminCookie = correctLogin.cookie;
    assert(adminCookie !== null, 'تم استلام كوكيز الجلسة الآمنة بنجاح');

    // Access admin dashboard page with session cookie
    const adminPageAuth = await request('GET', '/admin', { cookie: adminCookie });
    assert(adminPageAuth.status === 200, 'الوصول إلى لوحة المسؤول (/admin) بعد تسجيل الدخول بنجاح (200)');

    // --- TEST 4: إضافة فعالية جديدة والتحقق من صحة المدخلات (FR-13, US-06) ---
    console.log('\n--- اختبار إضافة الفعاليات والتحقق من المدخلات ---');
    const invalidEvent = await request('POST', '/api/admin/events', {
      cookie: adminCookie,
      body: { title: 'Test', capacity: -5 },
    });
    assert(invalidEvent.status === 400, 'رفض إنشاء فعالية ببيانات ناقصة أو سعة سالبة (400)');

    const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    const createEventRes = await request('POST', '/api/admin/events', {
      cookie: adminCookie,
      body: {
        title: 'ورشة تطوير واجهات الويب الحديثة',
        description: 'ورشة عملية تفاعلية لتعلم بناء تطبيقات الويب السريعة.',
        type: 'ورشة عمل',
        date: futureDate,
        location: 'المنيا',
        capacity: 2, // Small capacity to test limit
      },
    });
    assert(createEventRes.status === 201 && createEventRes.data.success === true, 'إنشاء فعالية جديدة بنجاح عبر المسؤول (201)');
    const testEventId = createEventRes.data.data._id;

    // --- TEST 5: فحص ظهور الفعالية في API العام مع حساب المقاعد (FR-01, FR-02, BR-06) ---
    console.log('\n--- اختبار استرجاع الفعاليات وحساب المقاعد المتاحة (BR-06) ---');
    const publicEvents = await request('GET', '/api/events');
    assert(publicEvents.status === 200 && publicEvents.data.success === true, 'جلب الفعاليات القادمة عبر الـ API العام (200)');
    const foundEvent = publicEvents.data.data.find((e) => e._id === testEventId);
    assert(foundEvent !== undefined, 'الفعالية المضافة تظهر في قائمة الفعاليات القادمة');
    assert(foundEvent.availableSeats === 2, 'المقاعد المتاحة محسوبة بدقة (2 مقاعد)');

    const singleEvent = await request('GET', `/api/events/${testEventId}`);
    assert(singleEvent.status === 200 && singleEvent.data.data.availableSeats === 2, 'جلب تفاصيل فعالية واحدة بالمعرف بنجاح (200)');

    // --- TEST 6: visitor accounts and signed-in registration ---
    console.log('\\n--- اختبار حساب الزائر والتسجيل ---');
    const anonymousAttempt = await request('POST', `/api/events/${testEventId}/register`, { body: {} });
    assert(anonymousAttempt.status === 401, 'اشتراط تسجيل الدخول قبل التسجيل في الفعالية');
    const accountRes = await request('POST', '/api/auth/register', { body: { name: 'علي حسن', email: 'ali@example.com', phone: '01011112222', password: 'SecurePass123' } });
    assert(accountRes.status === 201 && accountRes.data.success, 'إنشاء حساب زائر جديد بنجاح');
    visitorCookie = accountRes.cookie;
    assert(visitorCookie !== null, 'إنشاء جلسة دخول للزائر بعد التسجيل');
    const profileRes = await request('GET', '/api/auth/me', { cookie: visitorCookie });
    assert(profileRes.status === 200 && profileRes.data.authenticated && profileRes.data.user.email === 'ali@example.com', 'استرجاع بيانات حساب الزائر');
    const wrongUserLogin = await request('POST', '/api/auth/login', { body: { email: 'ali@example.com', password: 'wrong-password' } });
    assert(wrongUserLogin.status === 401, 'رفض كلمة مرور الزائر الخاطئة');
    console.log('\n--- اختبار التسجيل وتوليد كود الحجز ---');
    const reg1 = await request('POST', `/api/events/${testEventId}/register`, {
      body: { name: 'علي حسن', email: 'ali@example.com', phone: '01011112222' },
    });
    assert(reg1.status === 201 && reg1.data.success === true, 'تسجيل أول مشارك بنجاح (201)');
    assert(reg1.data.data.registrationCode && reg1.data.data.registrationCode.startsWith('HAD-'), 'رمز التسجيل متولد بنمط HAD-YYYY-XXXXX');

    // Re-check available seats: capacity(2) - registrations(1) = 1
    const checkSeats1 = await request('GET', `/api/events/${testEventId}`);
    assert(checkSeats1.data.data.availableSeats === 1, 'تحديث المقاعد المتاحة ديناميكياً ليصبح 1 مقعد');

    // --- TEST 7: رفض التسجيل المكرر بنفس البريد الإلكتروني (BR-02) ---
    console.log('\n--- اختبار منع التسجيل المكرر (BR-02) ---');
    const duplicateReg = await request('POST', `/api/events/${testEventId}/register`, {
      body: { name: 'علي حسن', email: 'ALI@example.com', phone: '01011112222' }, // Test case-insensitive normalization
    });
    assert(duplicateReg.status === 409 && duplicateReg.data.success === false, 'رفض التسجيل بنفس البريد الإلكتروني (409 Conflict)');

    // Sign in as a second visitor to fill the second seat
    const secondAccount = await request('POST', '/api/auth/register', { body: { name: 'سارة أحمد', email: 'sara@example.com', phone: '01033334444', password: 'SecurePass123' } });
    assert(secondAccount.status === 201, 'إنشاء حساب مشارك ثانٍ');
    visitorCookie = secondAccount.cookie;

    // Register second user (filling capacity: 2/2)
    const reg2 = await request('POST', `/api/events/${testEventId}/register`, {
      body: { name: 'سارة أحمد', email: 'sara@example.com', phone: '01033334444' },
    });
    assert(reg2.status === 201 && reg2.data.success === true, 'تسجيل ثاني مشارك واكتمال السعة (201)');

    const checkSeats2 = await request('GET', `/api/events/${testEventId}`);
    assert(checkSeats2.data.data.availableSeats === 0, 'المقاعد المتاحة أصبحت 0 بعد اكتمال السعة');

    // --- TEST 8: رفض التسجيل عند اكتمال السعة (BR-01) ---
    console.log('\n--- اختبار رفض التسجيل عند اكتمال السعة (BR-01) ---');
    const overCapacityReg = await request('POST', `/api/events/${testEventId}/register`, {
      body: { name: 'محمود خالد', email: 'mahmoud@example.com', phone: '01055556666' },
    });
    assert(overCapacityReg.status === 409, 'رفض التسجيل عند اكتمال سعة الفعالية (409 Conflict)');

    // --- TEST 9: منع تجاوز السعة في التسجيلات المتزامنة (BR-07 Concurrency) ---
    console.log('\n--- اختبار منع تجاوز السعة عند التسجيل المتزامن (BR-07) ---');
    // Create an event with capacity = 3
    const concurrentEventRes = await request('POST', '/api/admin/events', {
      cookie: adminCookie,
      body: {
        title: 'فعالية اختبار التزامن',
        description: 'اختبار الحجز المتزامن',
        type: 'لقاء',
        date: futureDate,
        location: 'القاهرة',
        capacity: 3,
      },
    });
    const concurrentEventId = concurrentEventRes.data.data._id;

    // Send 10 concurrent registration requests simultaneously
    const concurrentRequests = [];
    for (let i = 1; i <= 10; i++) {
      concurrentRequests.push(
        request('POST', `/api/events/${concurrentEventId}/register`, {
          body: { name: `مستخدم ${i}`, email: `user${i}@example.com`, phone: `010000000${i}` },
        })
      );
    }
    const concurrentResults = await Promise.all(concurrentRequests);
    const successes = concurrentResults.filter((r) => r.status === 201);
    const rejected = concurrentResults.filter((r) => r.status === 409);

    assert(successes.length === 3, `تم قبول 3 تسجيلات فقط مطابقة تماماً لسعة الفعالية (الفعلي: ${successes.length})`);
    assert(rejected.length === 7, `تم رفض 7 طلبات لتجاوز السعة (الفعلي: ${rejected.length})`);

    const finalCount = await Registration.countDocuments({ eventId: concurrentEventId });
    assert(finalCount === 3, 'عدد التسجيلات المخزنة في قاعدة البيانات لم يتجاوز السعة مطلقا (3 تسجيلات)');

    // --- TEST 10: رفض التسجيل في الفعاليات السابقة وتعديل التاريخ (BR-03, BR-08) ---
    console.log('\n--- اختبار الفعاليات السابقة وتعديل التواريخ (BR-03, BR-08) ---');
    // Create a past event
    const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const pastEventRes = await request('POST', '/api/admin/events', {
      cookie: adminCookie,
      body: {
        title: 'فعالية قديمة منتهية',
        description: 'فعالية انقضى موعدها',
        type: 'محاضرة',
        date: pastDate,
        location: 'الإسكندرية',
        capacity: 10,
      },
    });
    const pastEventId = pastEventRes.data.data._id;

    // Past event is visible in the public archive but marked expired
    const publicCheckPast = await request('GET', '/api/events');
    const isPastInPublic = publicCheckPast.data.data.some((e) => e._id === pastEventId);
    assert(isPastInPublic, 'الفعاليات المنتهية تظهر في الأرشيف العام');\n    const pastPublicEvent = publicCheckPast.data.data.find((e) => e._id === pastEventId);\n    assert(pastPublicEvent.status === 'expired', 'تمييز الفعالية المنتهية بحالة expired');

    // Attempt registration in past event should return 409 (BR-03)
    const pastReg = await request('POST', `/api/events/${pastEventId}/register`, {
      body: { name: 'طارق', email: 'tarek@example.com', phone: '01077778888' },
    });
    assert(pastReg.status === 409, 'رفض التسجيل في الفعاليات المنتهية (409 Conflict)');

    // BR-08: Update past event date to future -> registration becomes allowed
    const newFutureDate = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString();
    const updateDateRes = await request('PUT', `/api/admin/events/${pastEventId}`, {
      cookie: adminCookie,
      body: { date: newFutureDate },
    });
    assert(updateDateRes.status === 200, 'تعديل تاريخ الفعالية المنتهية إلى تاريخ مستقبلي (200)');

    const regAfterFutureUpdate = await request('POST', `/api/events/${pastEventId}/register`, {
      body: { name: 'طارق', email: 'tarek@example.com', phone: '01077778888' },
    });
    assert(regAfterFutureUpdate.status === 201, 'السماح بالتسجيل بعد تعديل التاريخ للمستقبل مع توافر المقاعد (201)');

    // BR-08: Update event date to past -> registration becomes rejected
    const updateToPastRes = await request('PUT', `/api/admin/events/${pastEventId}`, {
      cookie: adminCookie,
      body: { date: pastDate },
    });
    assert(updateToPastRes.status === 200, 'تعديل تاريخ الفعالية إلى تاريخ سابق (200)');

    const regAfterPastUpdate = await request('POST', `/api/events/${pastEventId}/register`, {
      body: { name: 'ياسين', email: 'yassin@example.com', phone: '01099990000' },
    });
    assert(regAfterPastUpdate.status === 409, 'رفض التسجيل الجديد بعد تعديل التاريخ ليصبح ماضياً (409 Conflict)');

    // --- TEST 11: استعراض الحضور وحذف الفعالية التتابعي (FR-15, FR-16, US-08, US-09) ---
    console.log('\n--- اختبار استعراض الحضور والحذف التتابعي ---');
    // Get attendees for testEventId
    const attendeesRes = await request('GET', `/api/admin/events/${testEventId}/registrations`, {
      cookie: adminCookie,
    });
    assert(attendeesRes.status === 200 && attendeesRes.data.success === true, 'استعراض المسجلين للفعالية عبر المسؤول (200)');
    assert(attendeesRes.data.data.registrations.length === 2, 'ظهور قائمة المسجلين بدقة (2 مشاركين)');

    // Delete event
    const deleteRes = await request('DELETE', `/api/admin/events/${testEventId}`, {
      cookie: adminCookie,
    });
    assert(deleteRes.status === 200 && deleteRes.data.success === true, 'حذف الفعالية بنجاح عبر المسؤول (200)');

    // Verify event is removed
    const getDeleted = await request('GET', `/api/events/${testEventId}`);
    assert(getDeleted.status === 404, 'الفعالية المحذوفة لم تعد موجودة (404 Not Found)');

    // Verify cascade delete: no orphan registrations remain for deleted event
    const orphanRegs = await Registration.countDocuments({ eventId: testEventId });
    assert(orphanRegs === 0, 'الحذف التتابعي يعمل: تم حذف جميع التسجيلات المرتبطة بالفعالية المحذوفة (0 سجلات يتيمة)');

    // --- TEST 12: سكريبت الـ Seed واختبار عدم تكرار الفعاليات ---
    console.log('\n--- اختبار سكريبت الـ Seed ---');
    // Run seed logic
    const sampleEvents = [
      {
        title: 'ورشة عمل الإسعافات الأولية',
        description: 'ورشة تدريبية',
        type: 'ورشة عمل',
        date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        location: 'المنيا',
        capacity: 30,
      },
      {
        title: 'محاضرة مقدمة في الذكاء الاصطناعي التوليدي',
        description: 'محاضرة تفاعلية',
        type: 'محاضرة',
        date: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
        location: 'القاهرة',
        capacity: 50,
      },
      {
        title: 'لقاء مجتمع مطوري الويب',
        description: 'لقاء تقني',
        type: 'لقاء',
        date: new Date(Date.now() + 35 * 24 * 60 * 60 * 1000),
        location: 'الإسكندرية',
        capacity: 40,
      },
    ];

    for (const item of sampleEvents) {
      const existing = await Event.findOne({ title: item.title });
      if (!existing) await Event.create(item);
    }
    const countAfterFirstSeed = await Event.countDocuments({ title: { $in: sampleEvents.map((s) => s.title) } });
    assert(countAfterFirstSeed === 3, 'إضافة 3 فعاليات تجريبية بنجاح');

    // Run seed logic again to ensure idempotency
    for (const item of sampleEvents) {
      const existing = await Event.findOne({ title: item.title });
      if (!existing) await Event.create(item);
    }
    const countAfterSecondSeed = await Event.countDocuments({ title: { $in: sampleEvents.map((s) => s.title) } });
    assert(countAfterSecondSeed === 3, 'منع التكرار: عدد الفعاليات ظل 3 بعد تشغيل السكريبت مرة ثانية');

    // --- TEST 13: فحص خلو الكود من كلمات المرور أو الأسرار المكتوبة ---
    console.log('\n--- فحص الأمان وخلو الكود من الأسرار الثابتة ---');
    const serverCode = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
    const adminRouteCode = fs.readFileSync(path.join(__dirname, '../routes/admin.js'), 'utf8');
    const eventsRouteCode = fs.readFileSync(path.join(__dirname, '../routes/events.js'), 'utf8');

    assert(!serverCode.includes('mongodb+srv://'), 'لا توجد سلاسل اتصال حقيقية مكتوبة في server.js');
    assert(adminRouteCode.includes('process.env.ADMIN_PASSWORD'), 'كلمة مرور المسؤول تُقرأ من متغير البيئة process.env.ADMIN_PASSWORD');
    assert(!adminRouteCode.includes('123456') && !adminRouteCode.includes('admin123'), 'لا توجد كلمة مرور افتراضية أو ثابتة مكتوبة في الكود');

    // --- TEST 14: visitor logout ---\n    const visitorLogout = await request('POST', '/api/auth/logout', { cookie: visitorCookie });\n    assert(visitorLogout.status === 200 && visitorLogout.data.success, 'تسجيل خروج الزائر بنجاح');\n    const profileAfterLogout = await request('GET', '/api/auth/me', { cookie: visitorCookie });\n    assert(profileAfterLogout.status === 200 && !profileAfterLogout.data.authenticated, 'إنهاء جلسة الزائر بعد تسجيل الخروج');\n\n    // --- TEST 15: تسجيل الخروج الإداري ---
    console.log('\n--- اختبار تسجيل الخروج (FR-12) ---');
    const logoutRes = await request('POST', '/api/admin/logout', { cookie: adminCookie });
    assert(logoutRes.status === 200 && logoutRes.data.success === true, 'تم تسجيل الخروج بنجاح (200)');

    const accessAfterLogout = await request('GET', '/api/admin/events', { cookie: adminCookie });
    assert(accessAfterLogout.status === 401, 'رفض الوصول إلى مسارات الإدارة بعد تسجيل الخروج (401 Unauthorized)');

    console.log('\n=============================================');
    console.log(`🎉 اكتملت جميع الاختبارات بنجاح!`);
    console.log(`عدد الاختبارات الناجحة: ${testResults.filter((r) => r.success).length} من أصل ${testResults.length}`);
    console.log('=============================================\n');
  } catch (error) {
    console.error('❌ حدث خطأ غير متوقع أثناء الاختبارات:', error);
    process.exit(1);
  } finally {
    if (server) server.close();
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
    process.exit(0);
  }
}

runAllTests();
