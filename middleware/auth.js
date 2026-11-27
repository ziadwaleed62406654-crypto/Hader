function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }

  // If API request, return 401 JSON
  if (req.originalUrl.startsWith('/api/') || req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Admin authentication required',
    });
  }

  // If page request, redirect to admin login page
  return res.redirect('/admin/login');
}

module.exports = { requireAdmin };
