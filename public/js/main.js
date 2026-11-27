document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('events-container');
  const loading = document.getElementById('loading');
  const errorBox = document.getElementById('error-message');
  const noEventsBox = document.getElementById('no-events');

  try {
    const response = await fetch('/api/events');
    const result = await response.json();

    loading.style.display = 'none';

    if (!response.ok || !result.success) {
      errorBox.textContent = result.message || 'حدث خطأ أثناء تحميل الفعاليات';
      errorBox.style.display = 'block';
      return;
    }

    const events = result.data || [];
    if (events.length === 0) {
      noEventsBox.style.display = 'block';
      return;
    }

    container.innerHTML = '';
    events.forEach((event) => {
      const card = document.createElement('div');
      card.className = 'event-card';

      const dateObj = new Date(event.date);
      const formattedDate = dateObj.toLocaleDateString('ar-EG', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const isAvailable = event.availableSeats > 0;
      const seatsClass = isAvailable ? 'available' : 'full';
      const seatsText = isAvailable
        ? `المقاعد المتاحة: ${event.availableSeats} من أصل ${event.capacity}`
        : 'مكتمل العدد (لا توجد مقاعد)';

      card.innerHTML = `
        <div>
          <div class="card-top">
            <span class="event-type-badge">${escapeHtml(event.type || 'فعالية')}</span>
            <span class="seats-badge ${seatsClass}">${seatsText}</span>
          </div>
          <h3 class="event-title">${escapeHtml(event.title)}</h3>
          <div class="event-meta">
            <div class="meta-item">
              <span>🕒</span>
              <span>${formattedDate}</span>
            </div>
            <div class="meta-item">
              <span>📍</span>
              <span>${escapeHtml(event.location)}</span>
            </div>
          </div>
        </div>
        <div>
          <a href="/event?id=${event._id}" class="btn btn-primary btn-block">
            عرض التفاصيل والتسجيل
          </a>
        </div>
      `;

      container.appendChild(card);
    });
  } catch (err) {
    loading.style.display = 'none';
    errorBox.textContent = 'تعذر الاتصال بالخادم، يرجى التحقق من اتصالك بالإنترنت.';
    errorBox.style.display = 'block';
  }
});

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
