document.addEventListener('DOMContentLoaded', async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const eventId = urlParams.get('id');

  const loading = document.getElementById('loading');
  const errorAlert = document.getElementById('error-alert');
  const contentArea = document.getElementById('content-area');

  const titleEl = document.getElementById('event-title');
  const typeEl = document.getElementById('event-type');
  const seatsBadge = document.getElementById('event-seats-badge');
  const dateEl = document.getElementById('event-date');
  const locationEl = document.getElementById('event-location');
  const capacityEl = document.getElementById('event-capacity');
  const descEl = document.getElementById('event-description');

  const regForm = document.getElementById('registration-form');
  const regError = document.getElementById('register-error');
  const fullNotice = document.getElementById('full-notice');
  const submitBtn = document.getElementById('submit-btn');

  if (!eventId) {
    loading.style.display = 'none';
    errorAlert.textContent = 'لم يتم تحديد معرّف الفعالية المطلوبة.';
    errorAlert.style.display = 'block';
    return;
  }

  try {
    const res = await fetch(`/api/events/${eventId}`);
    const result = await res.json();

    loading.style.display = 'none';

    if (!res.ok || !result.success) {
      errorAlert.textContent = result.message || 'تعذر العثور على الفعالية المطلوبة.';
      errorAlert.style.display = 'block';
      return;
    }

    const event = result.data;
    contentArea.style.display = 'grid';

    titleEl.textContent = event.title;
    typeEl.textContent = event.type || 'فعالية';
    descEl.textContent = event.description;
    locationEl.textContent = event.location;
    capacityEl.textContent = `${event.capacity} مشارك`;

    const dateObj = new Date(event.date);
    dateEl.textContent = dateObj.toLocaleDateString('ar-EG', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const isAvailable = event.availableSeats > 0;
    if (isAvailable) {
      seatsBadge.className = 'seats-badge available';
      seatsBadge.textContent = `متبقي ${event.availableSeats} مقعد`;
    } else {
      seatsBadge.className = 'seats-badge full';
      seatsBadge.textContent = 'مكتمل العدد';
      fullNotice.style.display = 'block';
      regForm.style.display = 'none';
    }

    // Handle Registration Submission
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      regError.style.display = 'none';

      const name = document.getElementById('name').value.trim();
      const email = document.getElementById('email').value.trim();
      const phone = document.getElementById('phone').value.trim();

      if (!name || !email || !phone) {
        regError.textContent = 'يرجى ملء جميع الحقول المطلوبة.';
        regError.style.display = 'block';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'جاري تأكيد التسجيل...';

      try {
        const postRes = await fetch(`/api/events/${eventId}/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, phone }),
        });

        const postResult = await postRes.json();

        if (postRes.ok && postResult.success) {
          const code = postResult.data.registrationCode;
          window.location.href = `/confirmation?code=${encodeURIComponent(code)}&title=${encodeURIComponent(event.title)}`;
        } else {
          regError.textContent = postResult.message || 'تعذر إتمام التسجيل، يرجى مراجعة البيانات المدخلة.';
          regError.style.display = 'block';
          submitBtn.disabled = false;
          submitBtn.textContent = 'تأكيد التسجيل في الفعالية';
        }
      } catch (err) {
        regError.textContent = 'حدث خطأ في الاتصال بالسيرفر، يرجى المحاولة مرة أخرى.';
        regError.style.display = 'block';
        submitBtn.disabled = false;
        submitBtn.textContent = 'تأكيد التسجيل في الفعالية';
      }
    });
  } catch (err) {
    loading.style.display = 'none';
    errorAlert.textContent = 'تعذر الاتصال بالخادم، يرجى المحاولة لاحقاً.';
    errorAlert.style.display = 'block';
  }
});
