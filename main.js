const messages = {
  messageSend: 'Pošalji poruku',
  messageSending: 'Šalje se…',
  messageSuccess: 'Poruka je poslata.',
  messageRequired: 'Unesite poruku.',
  messagePreview: 'Za slanje poruke otvorite sajt na hostingu.',
  messageUnavailable: 'Slanje poruka trenutno nije dostupno.',
  messageRate: 'Sačekajte minut pa pokušajte ponovo.',
  messageFailure: 'Poruka nije poslata. Pokušajte ponovo.',
};

const navigation = document.querySelectorAll('.nav a');
const sections = Array.from(navigation, (link) => document.getElementById(link.hash.slice(1)));
const header = document.querySelector('.site-header');
const contactForm = document.querySelector('.contact-form');
const messageField = contactForm.elements.namedItem('message');
const messageButton = contactForm.querySelector('button[type="submit"]');
const messageButtonText = messageButton.querySelector('[data-text]');
const messageStatus = document.getElementById('message-status');

function highlightSection() {
  const marker = header.offsetHeight + 38;
  let active = sections[0];
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= marker) active = section;
  }
  const remaining = document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
  if (window.scrollY > 0 && remaining <= 2) active = sections.at(-1);
  navigation.forEach((link) => {
    if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

highlightSection();

let highlightFrame = 0;
function scheduleHighlight() {
  if (highlightFrame) return;
  highlightFrame = requestAnimationFrame(() => {
    highlightFrame = 0;
    highlightSection();
  });
}

window.addEventListener('scroll', scheduleHighlight, { passive: true });
window.addEventListener('resize', scheduleHighlight);
window.addEventListener('hashchange', scheduleHighlight);
window.addEventListener('load', scheduleHighlight);

messageField.addEventListener('input', () => messageField.setCustomValidity(''));
messageField.addEventListener('invalid', () => {
  messageField.setCustomValidity(messages.messageRequired);
});

function showMessageStatus(key, error = false) {
  messageStatus.dataset.key = key;
  messageStatus.dataset.error = String(error);
  messageStatus.textContent = messages[key] || '';
}

contactForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (messageButton.disabled) return;
  const message = messageField.value.trim();
  if (!message) {
    messageField.setCustomValidity(messages.messageRequired);
    messageField.reportValidity();
    return;
  }
  if (window.location.protocol === 'file:') {
    showMessageStatus('messagePreview', true);
    return;
  }

  const { name, email } = Object.fromEntries(new FormData(contactForm));
  messageButton.disabled = true;
  messageButtonText.dataset.text = 'messageSending';
  messageButtonText.textContent = messages.messageSending;
  showMessageStatus('');
  try {
    const response = await fetch(contactForm.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, message }),
    });
    if (!response.ok) {
      const statuses = { 429: 'messageRate', 503: 'messageUnavailable' };
      showMessageStatus(statuses[response.status] || 'messageFailure', true);
      return;
    }
    const result = await response.json();
    if (result.ok !== true) throw new Error('Unexpected contact response');
    contactForm.reset();
    showMessageStatus('messageSuccess');
  } catch {
    showMessageStatus('messageFailure', true);
  } finally {
    messageButton.disabled = false;
    messageButtonText.dataset.text = 'messageSend';
    messageButtonText.textContent = messages.messageSend;
  }
});
