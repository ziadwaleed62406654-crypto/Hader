document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('events-container');
  const loading = document.getElementById('loading');
  const errorBox = document.getElementById('error-message');
  const noEventsBox = document.getElementById('no-events');
  const expiredContainer = document.getElementById('expired-events-container');
  const expiredSection = document.getElementById('expired-section');

  try {
    const [response, authResponse] = await Promise.all([fetch('/api/events'), fetch('/api/auth/me')]);
    const result = await response.json();
    const auth = await authResponse.json();
    loading.style.display = 'none';
    if (!response.ok || !result.success) throw new Error(result.message || 'حدث خطأ أثناء تحميل الفعاليات');
    const events = result.data || [];
    const upcoming = events.filter(event => event.status !== 'expired');
    const expired = events.filter(event => event.status === 'expired');
    if (!upcoming.length) noEventsBox.style.display = 'block';
    upcoming.forEach(event => container.appendChild(createEventCard(event, false)));
    if (expired.length) {
      expiredSection.hidden = false;
      expired.forEach(event => expiredContainer.appendChild(createEventCard(event, true)));
    }
    const accountLink = document.getElementById('account-nav');
    if (auth.authenticated) {
      accountLink.textContent = 'حسابي';
      accountLink.href = '/account';
      accountLink.classList.add('account-nav-auth');
    } else {
      accountLink.textContent = 'دخول / إنشاء حساب';
      accountLink.href = '/account';
    }
  } catch (error) {
    loading.style.display = 'none';
    errorBox.textContent = error.message || 'تعذر الاتصال بالخادم، يرجى التحقق من اتصالك بالإنترنت.';
    errorBox.style.display = 'block';
  }
});

function createEventCard(event, expired) {
  const card = document.createElement('article');
  card.className = 'event-card' + (expired ? ' event-card-expired' : '');
  const date = new Date(event.date).toLocaleDateString('ar-EG', { weekday:'long', year:'numeric', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' });
  const isAvailable = event.availableSeats > 0;
  card.innerHTML = `
    <div>
      <div class="card-top"><span class="event-type-badge">${escapeHtml(event.type || 'فعالية')}</span>
      <span class="seats-badge ${expired ? 'expired' : isAvailable ? 'available' : 'full'}">${expired ? 'انتهت الفعالية' : isAvailable ? 'متبقي ' + event.availableSeats + ' مقعد' : 'مكتمل العدد'}</span></div>
      <h3 class="event-title">${escapeHtml(event.title)}</h3>
      <p class="event-summary">${escapeHtml(event.description || '')}</p>
      <div class="event-meta"><div class="meta-item"><span>◷</span><span>${date}</span></div><div class="meta-item"><span>⌖</span><span>${escapeHtml(event.location)}</span></div></div>
    </div>
    ${expired ? '<div class="expired-action">هذه الفعالية للعرض فقط، التسجيل مغلق.</div>' : '<a href="/event?id=' + encodeURIComponent(event._id) + '" class="btn btn-primary btn-block">عرض التفاصيل</a>'}
  `;
  return card;
}
function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}