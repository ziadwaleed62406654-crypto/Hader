document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('account-form');
  const alertBox = document.getElementById('account-alert');
  const tabs = [...document.querySelectorAll('.account-tab')];
  const nameGroup = document.getElementById('name-group');
  const phoneGroup = document.getElementById('phone-group');
  const nameInput = document.getElementById('account-name');
  const phoneInput = document.getElementById('account-phone');
  const passwordInput = document.getElementById('account-password');
  const submit = document.getElementById('account-submit');
  const profile = document.getElementById('account-profile');
  let mode = 'login';

  function message(text, kind = 'error') {
    alertBox.textContent = text;
    alertBox.className = 'alert ' + (kind === 'success' ? 'alert-success' : 'alert-error');
    alertBox.style.display = 'block';
  }
  function setMode(next) {
    mode = next;
    tabs.forEach(tab => tab.classList.toggle('active', tab.dataset.mode === mode));
    nameGroup.hidden = mode !== 'register';
    phoneGroup.hidden = mode !== 'register';
    nameInput.required = mode === 'register';
    phoneInput.required = mode === 'register';
    passwordInput.autocomplete = mode === 'register' ? 'new-password' : 'current-password';
    submit.textContent = mode === 'register' ? 'إنشاء الحساب' : 'تسجيل الدخول';
    alertBox.style.display = 'none';
  }
  tabs.forEach(tab => tab.addEventListener('click', () => setMode(tab.dataset.mode)));

  function showProfile(user) {
    form.hidden = true;
    tabs.forEach(tab => tab.hidden = true);
    profile.hidden = false;
    alertBox.style.display = 'none';
    document.getElementById('profile-name').textContent = user.name;
    document.getElementById('profile-email').textContent = user.email;
    document.getElementById('profile-phone').textContent = user.phone;
  }
  try {
    const response = await fetch('/api/auth/me');
    const result = await response.json();
    if (result.authenticated) showProfile(result.user);
  } catch (_) {}

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    alertBox.style.display = 'none';
    submit.disabled = true;
    submit.textContent = 'لحظة من فضلك...';
    const payload = { email: document.getElementById('account-email').value.trim(), password: passwordInput.value };
    if (mode === 'register') {
      payload.name = nameInput.value.trim();
      payload.phone = phoneInput.value.trim();
    }
    try {
      const response = await fetch('/api/auth/' + mode, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        message(result.message || 'تعذر إتمام العملية');
        setMode(mode);
      } else {
        showProfile(result.user);
        if (new URLSearchParams(location.search).has('returnTo')) {
          const destination = new URLSearchParams(location.search).get('returnTo');
          if (destination && destination.startsWith('/event?id=')) location.href = destination;
        }
      }
    } catch (_) { message('تعذر الاتصال بالخادم، حاول مرة أخرى.'); }
    finally { submit.disabled = false; if (!profile.hidden) return; submit.textContent = mode === 'register' ? 'إنشاء الحساب' : 'تسجيل الدخول'; }
  });

  document.getElementById('account-logout').addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    location.reload();
  });
});