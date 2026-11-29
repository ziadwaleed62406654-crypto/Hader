document.addEventListener('DOMContentLoaded', async () => {
  const eventId = new URLSearchParams(location.search).get('id');
  const loading = document.getElementById('loading');
  const errorAlert = document.getElementById('error-alert');
  const contentArea = document.getElementById('content-area');
  const regForm = document.getElementById('registration-form');
  const loginRequired = document.getElementById('login-required');
  const loginRedirect = document.getElementById('login-redirect');
  const userPanel = document.getElementById('user-registration-panel');
  const expiredNotice = document.getElementById('expired-notice');
  const fullNotice = document.getElementById('full-notice');
  const regError = document.getElementById('register-error');
  const submitBtn = document.getElementById('submit-btn');

  if (!eventId) {
    loading.style.display = 'none';
    errorAlert.textContent = 'لم يتم تحديد معرّف الفعالية المطلوبة.';
    errorAlert.style.display = 'block';
    return;
  }

  try {
    const [eventResponse, authResponse] = await Promise.all([
      fetch('/api/events/' + encodeURIComponent(eventId)),
      fetch('/api/auth/me')
    ]);
    const eventResult = await eventResponse.json();
    const authResult = await authResponse.json();
    loading.style.display = 'none';
    if (!eventResponse.ok || !eventResult.success) throw new Error(eventResult.message || 'تعذر العثور على الفعالية المطلوبة.');

    const event = eventResult.data;
    contentArea.style.display = 'grid';
    document.getElementById('event-title').textContent = event.title;
    document.getElementById('event-type').textContent = event.type || 'فعالية';
    document.getElementById('event-description').textContent = event.description;
    document.getElementById('event-location').textContent = event.location;
    document.getElementById('event-capacity').textContent = event.capacity + ' مشارك';
    document.getElementById('event-date').textContent = new Date(event.date).toLocaleDateString('ar-EG', {
      weekday:'long', year:'numeric', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit'
    });

    const expired = new Date(event.date) <= new Date();
    const seatsBadge = document.getElementById('event-seats-badge');
    if (expired) {
      seatsBadge.className = 'seats-badge expired';
      seatsBadge.textContent = 'انتهت الفعالية';
      regForm.hidden = true;
      loginRequired.hidden = true;
      userPanel.hidden = true;
      fullNotice.style.display = 'none';
      expiredNotice.style.display = 'block';
      return;
    }
    if (event.availableSeats <= 0) {
      seatsBadge.className = 'seats-badge full';
      seatsBadge.textContent = 'مكتمل العدد';
      fullNotice.style.display = 'block';
      regForm.hidden = true;
      loginRequired.hidden = true;
      userPanel.hidden = true;
      return;
    }
    seatsBadge.className = 'seats-badge available';
    seatsBadge.textContent = 'متبقي ' + event.availableSeats + ' مقعد';

    if (!authResult.authenticated) {
      regForm.hidden = true;
      loginRequired.hidden = false;
      userPanel.hidden = true;
      loginRedirect.href = '/account?returnTo=' + encodeURIComponent('/event?id=' + eventId);
      return;
    }
    loginRequired.hidden = true;
    userPanel.hidden = false;
    regForm.hidden = false;
    document.getElementById('signed-user-name').textContent = authResult.user.name;
    document.getElementById('signed-user-email').textContent = authResult.user.email;
    document.getElementById('signed-user-phone').textContent = authResult.user.phone;

    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      regError.style.display = 'none';
      submitBtn.disabled = true;
      submitBtn.textContent = 'جاري تأكيد التسجيل...';
      try {
        const response = await fetch('/api/events/' + encodeURIComponent(eventId) + '/register', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({})
        });
        const result = await response.json();
        if (response.ok && result.success) {
          location.href = '/confirmation?code=' + encodeURIComponent(result.data.registrationCode) + '&title=' + encodeURIComponent(event.title);
          return;
        }
        regError.textContent = result.message || 'تعذر إتمام التسجيل.';
        regError.style.display = 'block';
      } catch (_) {
        regError.textContent = 'حدث خطأ في الاتصال بالخادم، حاول مرة أخرى.';
        regError.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'تأكيد التسجيل في الفعالية';
      }
    });
  } catch (error) {
    loading.style.display = 'none';
    errorAlert.textContent = error.message || 'تعذر الاتصال بالخادم، يرجى المحاولة لاحقاً.';
    errorAlert.style.display = 'block';
  }
});