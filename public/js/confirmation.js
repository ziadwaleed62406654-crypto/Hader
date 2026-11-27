document.addEventListener('DOMContentLoaded', () => {
  const urlParams = new URLSearchParams(window.location.search);
  const code = urlParams.get('code');
  const title = urlParams.get('title');

  const successView = document.getElementById('success-view');
  const noCodeView = document.getElementById('no-code-view');
  const codeEl = document.getElementById('registration-code');
  const infoEl = document.getElementById('event-info');

  if (code && code.trim()) {
    codeEl.textContent = code.trim();
    if (title && title.trim()) {
      infoEl.textContent = `تم تأكيد حجز مقعدك بنجاح في "${title.trim()}".`;
    }
    successView.style.display = 'block';
  } else {
    noCodeView.style.display = 'block';
  }
});
