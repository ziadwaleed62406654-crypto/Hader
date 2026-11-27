document.addEventListener('DOMContentLoaded', async () => {
  // Check if already authenticated
  try {
    const authCheck = await fetch('/api/admin/check-auth');
    const authData = await authCheck.json();
    if (authData.authenticated) {
      window.location.href = '/admin';
      return;
    }
  } catch (e) {
    // Ignore and let user log in
  }

  const form = document.getElementById('login-form');
  const passwordInput = document.getElementById('password');
  const alertBox = document.getElementById('login-alert');
  const loginBtn = document.getElementById('login-btn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.style.display = 'none';

    const password = passwordInput.value;
    if (!password) {
      alertBox.textContent = 'يرجى إدخال كلمة المرور.';
      alertBox.style.display = 'block';
      return;
    }

    loginBtn.disabled = true;
    loginBtn.textContent = 'جاري التحقق...';

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        window.location.href = '/admin';
      } else {
        alertBox.textContent = data.message || 'كلمة المرور غير صحيحة، يرجى المحاولة مرة أخرى.';
        alertBox.style.display = 'block';
        loginBtn.disabled = false;
        loginBtn.textContent = 'تسجيل الدخول';
      }
    } catch (err) {
      alertBox.textContent = 'حدث خطأ أثناء محاولة تسجيل الدخول، يرجى المحاولة لاحقاً.';
      alertBox.style.display = 'block';
      loginBtn.disabled = false;
      loginBtn.textContent = 'تسجيل الدخول';
    }
  });
});
