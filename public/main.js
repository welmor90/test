const STORAGE_KEY = 'plexWatchlistToken';

const tokenPanel = document.getElementById('tokenPanel');
const tokenToggle = document.getElementById('tokenToggle');
const saveTokenButton = document.getElementById('saveToken');
const tokenInput = document.getElementById('plexToken');
const checkButton = document.getElementById('checkButton');
const availableBody = document.getElementById('availableBody');
const missingBody = document.getElementById('missingBody');
const statusMessage = document.getElementById('statusMessage');
const rowTemplate = document.getElementById('rowTemplate');

let isLoading = false;

function loadToken() {
  const saved = localStorage.getItem(STORAGE_KEY) ?? '';
  if (saved) {
    tokenInput.value = saved;
  }
  return saved;
}

function saveToken(value) {
  if (value) {
    localStorage.setItem(STORAGE_KEY, value);
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function toggleTokenPanel(force) {
  const shouldOpen = typeof force === 'boolean' ? force : tokenPanel.hasAttribute('hidden');

  if (shouldOpen) {
    tokenPanel.removeAttribute('hidden');
    tokenToggle.setAttribute('aria-expanded', 'true');
    tokenInput.focus();
  } else {
    tokenPanel.setAttribute('hidden', '');
    tokenToggle.setAttribute('aria-expanded', 'false');
  }
}

function setStatus(message, type = 'info') {
  statusMessage.textContent = message;
  statusMessage.dataset.type = type;
}

function setLoading(state) {
  isLoading = state;
  checkButton.disabled = state;
  checkButton.classList.toggle('is-loading', state);
  if (state) {
    checkButton.dataset.label = checkButton.textContent;
    checkButton.textContent = 'Lade Watchlist…';
    setStatus('Watchlist wird aktualisiert …', 'info');
  } else {
    if (checkButton.dataset.label) {
      checkButton.textContent = checkButton.dataset.label;
    }
  }
}

function formatImdbCell(imdbId, rating) {
  if (!imdbId) {
    return '—';
  }

  const link = document.createElement('a');
  link.href = `https://www.imdb.com/title/${imdbId}/`;
  link.target = '_blank';
  link.rel = 'noreferrer';
  const ratingValue = typeof rating === 'number' && Number.isFinite(rating) ? rating : null;
  link.textContent = ratingValue ? `${ratingValue.toFixed(1)} ★` : imdbId;
  return link;
}

function renderTable(tbody, items) {
  tbody.innerHTML = '';

  if (!items.length) {
    const placeholder = document.createElement('tr');
    placeholder.className = 'placeholder';
    const cell = document.createElement('td');
    cell.colSpan = 4;
    cell.textContent = 'Keine Einträge vorhanden.';
    placeholder.appendChild(cell);
    tbody.appendChild(placeholder);
    return;
  }

  const fragment = document.createDocumentFragment();

  items.forEach((item) => {
    const row = rowTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector('.title').textContent = item.title;
    row.querySelector('.year').textContent = item.year ?? '—';
    row.querySelector('.genre').textContent = item.genre || '—';

    const imdbCell = row.querySelector('.imdb');
    const imdbContent = formatImdbCell(item.imdbId, item.rating);
    if (imdbContent instanceof HTMLElement) {
      imdbCell.appendChild(imdbContent);
    } else {
      imdbCell.textContent = imdbContent;
    }

    fragment.appendChild(row);
  });

  tbody.appendChild(fragment);
}

async function fetchWatchlist(token) {
  const response = await fetch(`/api/watchlist?token=${encodeURIComponent(token)}`);

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    const message = detail?.message || 'Unbekannter Fehler bei der Plex Anfrage.';
    const extra = detail?.detail ? ` (${detail.detail})` : '';
    throw new Error(`${message}${extra}`);
  }

  return response.json();
}

async function handleCheck() {
  if (isLoading) {
    return;
  }

  const token = tokenInput.value.trim() || loadToken();

  if (!token) {
    toggleTokenPanel(true);
    setStatus('Bitte gib deinen Plex Token ein.', 'error');
    return;
  }

  saveToken(token);
  setLoading(true);

  try {
    const result = await fetchWatchlist(token);
    renderTable(availableBody, result.available ?? []);
    renderTable(missingBody, result.missing ?? []);
    const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    setStatus(`Watchlist aktualisiert • ${time}`, 'success');
  } catch (error) {
    console.error(error);
    setStatus(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

loadToken();
setStatus('Bereit. Starte eine Abfrage, um deine Watchlist zu prüfen.', 'info');

tokenToggle.addEventListener('click', () => {
  toggleTokenPanel();
});

saveTokenButton.addEventListener('click', () => {
  const value = tokenInput.value.trim();
  saveToken(value);
  setStatus(value ? 'Token gespeichert.' : 'Token entfernt.', 'success');
  if (value) {
    toggleTokenPanel(false);
  }
});

checkButton.addEventListener('click', () => {
  handleCheck();
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && document.activeElement === tokenInput) {
    event.preventDefault();
    handleCheck();
  }
});
