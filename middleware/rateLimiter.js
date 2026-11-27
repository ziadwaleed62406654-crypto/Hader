const rateLimit = require('express-rate-limit');

// Rate limiter for admin login to protect against brute-force attacks (NFR-09)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 login requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'تم تجاوز الحد الأقصى لمحاولات تسجيل الدخول، يرجى المحاولة لاحقاً',
  },
});

module.exports = { loginLimiter };
