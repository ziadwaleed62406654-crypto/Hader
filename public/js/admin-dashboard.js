document.addEventListener('DOMContentLoaded', async () => {
  // Check auth first
  try {
    const authRes = await fetch('/api/admin/check-auth');
    const authData = await authRes.json();
    if (!authData.authenticated) {
      window.location.href = '/admin/login';
      return;
    }
  } catch (err) {
    window.location.href = '/admin/login';
    return;
  }

  const eventsTbody = document.getElementById('events-tbody');
  const tableContainer = document.getElementById('table-container');
  const loading = document.getElementById('loading');
  const alertBox = document.getElementById('dashboard-alert');
  const logoutBtn = document.getElementById('logout-btn');

  // Modals
  const eventModal = document.getElementById('event-modal');
  const eventForm = document.getElementById('event-form');
  const modalTitle = document.getElementById('modal-title');
  const modalAlert = document.getElementById('modal-alert');
  const openCreateBtn = document.getElementById('open-create-modal-btn');
  const closeEventModalBtn = document.getElementById('close-event-modal');
  const cancelEventModalBtn = document.getElementById('cancel-event-modal');
  const saveEventBtn = document.getElementById('save-event-btn');

  // Fields
  const eventIdInput = document.getElementById('event-id');
  const eventTitleInput = document.getElementById('event-title-input');
  const eventTypeInput = document.getElementById('event-type-input');
  const eventDateInput = document.getElementById('event-date-input');
  const eventLocationInput = document.getElementById('event-location-input');
  const eventCapacityInput = document.getElementById('event-capacity-input');
  const eventDescInput = document.getElementById('event-desc-input');

  // Attendees Modal
  const attendeesModal = document.getElementById('attendees-modal');
  const closeAttendeesModalBtn = document.getElementById('close-attendees-modal');
  const attendeesTitle = document.getElementById('attendees-modal-title');
  const attendeesLoading = document.getElementById('attendees-loading');
  const attendeesTableWrap = document.getElementById('attendees-table-wrap');
  const attendeesTbody = document.getElementById('attendees-tbody');
  const noAttendeesNotice = document.getElementById('no-attendees-notice');

  let currentEvents = [];

  // Load All Events
  async function loadEvents() {
    loading.style.display = 'block';
    tableContainer.style.display = 'none';

    try {
      const res = await fetch('/api/admin/events');
      if (res.status === 401) {
        window.location.href = '/admin/login';
        return;
      }
      const result = await res.json();
      loading.style.display = 'none';

      if (!res.ok || !result.success) {
        showAlert(result.message || 'حدث خطأ أثناء تحميل الفعاليات', 'alert-error');
        return;
      }

      currentEvents = result.data || [];
      renderEvents(currentEvents);
      tableContainer.style.display = 'block';
    } catch (err) {
      loading.style.display = 'none';
      showAlert('تعذر الاتصال بالخادم.', 'alert-error');
    }
  }

  function renderEvents(events) {
    eventsTbody.innerHTML = '';
    if (events.length === 0) {
      eventsTbody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 2rem;">لا توجد فعاليات مضافة بعد. اضغط على "إضافة فعالية جديدة" للبدء.</td></tr>`;
      return;
    }

    events.forEach((ev) => {
      const tr = document.createElement('tr');
      const dateObj = new Date(ev.date);
      const isPast = dateObj <= new Date();

      const formattedDate = dateObj.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      tr.innerHTML = `
        <td><strong>${escapeHtml(ev.title)}</strong> ${isPast ? '<span style="color: #991b1b; font-size: 0.75rem; background: #fee2e2; padding: 0.15rem 0.4rem; border-radius: 4px;">منتهية</span>' : ''}</td>
        <td><span class="event-type-badge">${escapeHtml(ev.type)}</span></td>
        <td>${formattedDate}</td>
        <td>${escapeHtml(ev.location)}</td>
        <td>${ev.capacity} / <strong style="color: var(--primary-color);">${ev.registeredCount || 0}</strong></td>
        <td><span class="seats-badge ${ev.availableSeats > 0 ? 'available' : 'full'}">${ev.availableSeats}</span></td>
        <td>
          <div class="action-btns">
            <button class="btn btn-secondary view-attendees-btn" data-id="${ev._id}" data-title="${escapeHtml(ev.title)}" style="padding: 0.35rem 0.65rem; font-size: 0.85rem;">المسجلين (${ev.registeredCount || 0})</button>
            <button class="btn btn-secondary edit-btn" data-id="${ev._id}" style="padding: 0.35rem 0.65rem; font-size: 0.85rem;">تعديل</button>
            <button class="btn btn-danger delete-btn" data-id="${ev._id}" data-title="${escapeHtml(ev.title)}" style="padding: 0.35rem 0.65rem; font-size: 0.85rem;">حذف</button>
          </div>
        </td>
      `;
      eventsTbody.appendChild(tr);
    });

    // Attach Event Listeners to Buttons
    document.querySelectorAll('.view-attendees-btn').forEach((btn) => {
      btn.addEventListener('click', () => openAttendees(btn.dataset.id, btn.dataset.title));
    });

    document.querySelectorAll('.edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => openEditModal(btn.dataset.id));
    });

    document.querySelectorAll('.delete-btn').forEach((btn) => {
      btn.addEventListener('click', () => deleteEvent(btn.dataset.id, btn.dataset.title));
    });
  }

  function showAlert(msg, className = 'alert-info') {
    alertBox.className = `alert ${className}`;
    alertBox.textContent = msg;
    alertBox.style.display = 'block';
    setTimeout(() => {
      alertBox.style.display = 'none';
    }, 4500);
  }

  // Open Create Modal
  openCreateBtn.addEventListener('click', () => {
    eventForm.reset();
    eventIdInput.value = '';
    modalTitle.textContent = 'إضافة فعالية جديدة';
    modalAlert.style.display = 'none';
    eventModal.classList.add('active');
  });

  // Open Edit Modal
  function openEditModal(id) {
    const ev = currentEvents.find((e) => e._id === id);
    if (!ev) return;

    modalAlert.style.display = 'none';
    modalTitle.textContent = 'تعديل الفعالية';
    eventIdInput.value = ev._id;
    eventTitleInput.value = ev.title;
    eventTypeInput.value = ev.type;
    eventLocationInput.value = ev.location;
    eventCapacityInput.value = ev.capacity;
    eventDescInput.value = ev.description;

    // Convert date to datetime-local format
    const d = new Date(ev.date);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    eventDateInput.value = d.toISOString().slice(0, 16);

    eventModal.classList.add('active');
  }

  // Close Modals
  closeEventModalBtn.addEventListener('click', () => eventModal.classList.remove('active'));
  cancelEventModalBtn.addEventListener('click', () => eventModal.classList.remove('active'));
  closeAttendeesModalBtn.addEventListener('click', () => attendeesModal.classList.remove('active'));

  // Save Event (Create or Update)
  eventForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    modalAlert.style.display = 'none';

    const id = eventIdInput.value;
    const title = eventTitleInput.value.trim();
    const type = eventTypeInput.value;
    const date = new Date(eventDateInput.value).toISOString();
    const location = eventLocationInput.value.trim();
    const capacity = parseInt(eventCapacityInput.value, 10);
    const description = eventDescInput.value.trim();

    saveEventBtn.disabled = true;
    saveEventBtn.textContent = 'جاري الحفظ...';

    const payload = { title, type, date, location, capacity, description };
    const isEdit = Boolean(id);
    const url = isEdit ? `/api/admin/events/${id}` : '/api/admin/events';
    const method = isEdit ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      saveEventBtn.disabled = false;
      saveEventBtn.textContent = 'حفظ الفعالية';

      if (res.ok && data.success) {
        eventModal.classList.remove('active');
        showAlert(isEdit ? 'تم تحديث الفعالية بنجاح' : 'تمت إضافة الفعالية بنجاح', 'alert-success');
        loadEvents();
      } else {
        modalAlert.textContent = data.message || 'حدث خطأ أثناء حفظ الفعالية';
        modalAlert.style.display = 'block';
      }
    } catch (err) {
      saveEventBtn.disabled = false;
      saveEventBtn.textContent = 'حفظ الفعالية';
      modalAlert.textContent = 'تعذر الاتصال بالسيرفر';
      modalAlert.style.display = 'block';
    }
  });

  // Delete Event
  async function deleteEvent(id, title) {
    const confirmed = confirm(`هل أنت متأكد من حذف الفعالية "${title}"؟ سيتم حذف جميع تسجيلات الحضور المرتبطة بها نهائياً.`);
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/admin/events/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        showAlert('تم حذف الفعالية والتسجيلات المرتبطة بها بنجاح', 'alert-success');
        loadEvents();
      } else {
        showAlert(data.message || 'حدث خطأ أثناء حذف الفعالية', 'alert-error');
      }
    } catch (err) {
      showAlert('تعذر الاتصال بالسيرفر لحذف الفعالية.', 'alert-error');
    }
  }

  // Open Attendees Modal
  async function openAttendees(id, title) {
    attendeesTitle.textContent = `قائمة المسجلين في: ${title}`;
    attendeesModal.classList.add('active');
    attendeesLoading.style.display = 'block';
    attendeesTableWrap.style.display = 'none';
    noAttendeesNotice.style.display = 'none';
    attendeesTbody.innerHTML = '';

    try {
      const res = await fetch(`/api/admin/events/${id}/registrations`);
      const data = await res.json();
      attendeesLoading.style.display = 'none';

      if (!res.ok || !data.success) {
        noAttendeesNotice.textContent = data.message || 'حدث خطأ أثناء جلب المسجلين';
        noAttendeesNotice.className = 'alert alert-error';
        noAttendeesNotice.style.display = 'block';
        return;
      }

      const list = data.data.registrations || [];
      if (list.length === 0) {
        noAttendeesNotice.textContent = 'لا يوجد مسجلين في هذه الفعالية حتى الآن.';
        noAttendeesNotice.className = 'alert alert-info';
        noAttendeesNotice.style.display = 'block';
        return;
      }

      list.forEach((reg) => {
        const tr = document.createElement('tr');
        const regDate = new Date(reg.createdAt).toLocaleDateString('ar-EG', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });

        tr.innerHTML = `
          <td><strong>${escapeHtml(reg.name)}</strong></td>
          <td dir="ltr" style="text-align: right;">${escapeHtml(reg.email)}</td>
          <td dir="ltr" style="text-align: right;">${escapeHtml(reg.phone)}</td>
          <td><code style="background: #f1f5f9; padding: 0.25rem 0.5rem; border-radius: 4px; font-weight: bold; color: var(--primary-color);">${escapeHtml(reg.registrationCode)}</code></td>
          <td>${regDate}</td>
        `;
        attendeesTbody.appendChild(tr);
      });

      attendeesTableWrap.style.display = 'block';
    } catch (err) {
      attendeesLoading.style.display = 'none';
      noAttendeesNotice.textContent = 'تعذر الاتصال بالخادم لجلب قائمة الحضور.';
      noAttendeesNotice.className = 'alert alert-error';
      noAttendeesNotice.style.display = 'block';
    }
  }

  // Logout
  logoutBtn.addEventListener('click', async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } catch (e) {}
    window.location.href = '/admin/login';
  });

  function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // Initial Load
  loadEvents();
});
