const STATUS_NAMES = {
  pending: 'На рассмотрении',
  approved: 'Подтверждена',
  rejected: 'Отклонена',
  cancelled: 'Отменена'
};

const bookingBody = document.getElementById('booking-body');
const bookingForm = document.getElementById('booking-form');
const statusFilter = document.getElementById('status-filter');
const searchInput = document.getElementById('search-input');
const reloadButton = document.getElementById('reload-button');
const submitButton = document.getElementById('submit-button');
const tableWrap = document.getElementById('table-wrap');
const emptyState = document.getElementById('empty-state');
const pageMessage = document.getElementById('page-message');
const roomSelect = document.getElementById('room-select');
const roomsGrid = document.getElementById('rooms-grid');

let searchTimer = null;
let latestRequestId = 0;
let roomsCache = [];

function showMessage(message, isError = false) {
  pageMessage.textContent = message;
  pageMessage.classList.toggle('error', isError);
  pageMessage.hidden = false;
}

function hideMessage() {
  pageMessage.textContent = '';
  pageMessage.hidden = true;
  pageMessage.classList.remove('error');
}

function getLocalDateString() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function showFieldError(id, message) {
  document.getElementById(id).textContent = message;
}

function clearFieldErrors() {
  ['room-error', 'date-error', 'time-error', 'participants-error', 'purpose-error'].forEach((id) => showFieldError(id, ''));
}

async function readResponse(response) {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || `Ошибка сервера: ${response.status}`);
  }
  return data;
}

async function loadBookings(filters = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.q) params.set('q', filters.q);
  const query = params.toString();
  const response = await fetch(`/api/bookings${query ? `?${query}` : ''}`);
  return readResponse(response);
}

async function loadRooms() {
  const response = await fetch('/api/rooms');
  return readResponse(response);
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('ru-RU', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

function addCell(row, value, className = '') {
  const cell = document.createElement('td');
  if (className) cell.className = className;
  cell.textContent = value;
  row.appendChild(cell);
  return cell;
}

function makeActionButton(text, className, action, bookingId) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `small-button ${className}`.trim();
  button.textContent = text;
  button.dataset.action = action;
  button.dataset.id = String(bookingId);
  return button;
}

function createBookingRow(booking) {
  const row = document.createElement('tr');
  row.dataset.id = String(booking.id);
  row.setAttribute('data-status', booking.status);

  const titleCell = document.createElement('td');
  const title = document.createElement('span');
  title.className = 'booking-title';
  title.textContent = booking.purpose;
  const subtitle = document.createElement('span');
  subtitle.className = 'booking-subtitle';
  subtitle.textContent = `${booking.roomName} · ${booking.author}`;
  titleCell.append(title, subtitle);
  row.appendChild(titleCell);

  const dateCell = document.createElement('td');
  dateCell.className = 'date-cell';
  const dateText = document.createElement('span');
  dateText.textContent = formatDate(booking.date);
  const timeText = document.createElement('small');
  timeText.textContent = `${booking.startTime}–${booking.endTime}`;
  dateCell.append(dateText, timeText);
  row.appendChild(dateCell);

  addCell(row, `${booking.participants} чел.`);

  const statusCell = document.createElement('td');
  const status = document.createElement('span');
  status.className = `status status-${booking.status}`;
  status.textContent = STATUS_NAMES[booking.status] || booking.status;
  statusCell.appendChild(status);
  row.appendChild(statusCell);

  const actionsCell = document.createElement('td');
  const actions = document.createElement('div');
  actions.className = 'action-buttons';
  if (booking.status === 'pending') {
    actions.append(
      makeActionButton('Принять', 'approve', 'approve', booking.id),
      makeActionButton('Отклонить', 'reject', 'reject', booking.id)
    );
  } else {
    actions.appendChild(makeActionButton('Удалить', '', 'delete', booking.id));
  }
  actionsCell.appendChild(actions);
  row.appendChild(actionsCell);
  return row;
}

function updateCounter(count) {
  const word = count === 1 ? 'заявка' : count >= 2 && count <= 4 ? 'заявки' : 'заявок';
  document.getElementById('booking-counter').textContent = `${count} ${word}`;
}

async function updateStatistics() {
  const [allBookings, rooms] = await Promise.all([loadBookings(), loadRooms()]);
  document.getElementById('stat-rooms').textContent = rooms.length;
  document.getElementById('stat-pending').textContent = allBookings.filter((item) => item.status === 'pending').length;
  document.getElementById('stat-approved').textContent = allBookings.filter((item) => item.status === 'approved').length;
  document.getElementById('rooms-counter').textContent = `${rooms.length} помещений`;
}

async function refreshList() {
  const requestId = ++latestRequestId;
  const filters = {
    status: statusFilter.value,
    q: searchInput.value.trim()
  };
  reloadButton.disabled = true;
  reloadButton.textContent = 'Загрузка…';
  tableWrap.hidden = false;
  emptyState.hidden = true;
  bookingBody.replaceChildren();
  const loadingRow = document.createElement('tr');
  const loadingCell = document.createElement('td');
  loadingCell.colSpan = 5;
  loadingCell.className = 'loading-cell';
  loadingCell.textContent = 'Загрузка заявок…';
  loadingRow.appendChild(loadingCell);
  bookingBody.appendChild(loadingRow);
  hideMessage();

  try {
    const bookings = await loadBookings(filters);
    if (requestId !== latestRequestId) return;
    bookingBody.replaceChildren();
    bookings.forEach((booking) => bookingBody.appendChild(createBookingRow(booking)));
    updateCounter(bookings.length);
    document.getElementById('results-caption').textContent = filters.q || filters.status
      ? 'Результаты с учётом выбранных условий'
      : 'Все заявки, доступные в учебной базе';
    tableWrap.hidden = bookings.length === 0;
    emptyState.hidden = bookings.length !== 0;
    await updateStatistics();
  } catch (error) {
    if (requestId !== latestRequestId) return;
    bookingBody.replaceChildren();
    tableWrap.hidden = false;
    const errorRow = document.createElement('tr');
    const errorCell = document.createElement('td');
    errorCell.colSpan = 5;
    errorCell.className = 'loading-cell';
    errorCell.textContent = 'Не удалось загрузить данные.';
    errorRow.appendChild(errorCell);
    bookingBody.appendChild(errorRow);
    showMessage(error.message, true);
  } finally {
    if (requestId === latestRequestId) {
      reloadButton.disabled = false;
      reloadButton.textContent = '↻ Обновить список';
    }
  }
}

async function populateRooms() {
  try {
    roomsCache = await loadRooms();
    roomSelect.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Выберите помещение';
    roomSelect.appendChild(placeholder);

    roomsCache.forEach((room) => {
      const option = document.createElement('option');
      option.value = String(room.id);
      option.textContent = `${room.name} — до ${room.capacity} чел.`;
      roomSelect.appendChild(option);
    });

    renderRooms(roomsCache);
    updateCapacityHint();
  } catch (error) {
    roomSelect.replaceChildren();
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Не удалось загрузить помещения';
    roomSelect.appendChild(option);
    showMessage(error.message, true);
  }
}

function renderRooms(rooms) {
  roomsGrid.replaceChildren();
  rooms.forEach((room) => {
    const card = document.createElement('article');
    card.className = 'room-card';
    const top = document.createElement('div');
    top.className = 'room-card-top';
    const symbol = document.createElement('span');
    symbol.className = 'room-symbol';
    symbol.textContent = '⌂';
    const available = document.createElement('span');
    available.className = 'room-available';
    available.textContent = 'Доступно для заявок';
    top.append(symbol, available);

    const title = document.createElement('h3');
    title.textContent = room.name;
    const location = document.createElement('p');
    location.className = 'room-location';
    location.textContent = `${room.building}, ${room.floor} этаж`;
    const specs = document.createElement('div');
    specs.className = 'room-specs';
    const capacity = document.createElement('span');
    capacity.className = 'room-spec';
    capacity.textContent = `До ${room.capacity} человек`;
    specs.appendChild(capacity);
    room.equipment.forEach((item) => {
      const tag = document.createElement('span');
      tag.className = 'room-spec';
      tag.textContent = item;
      specs.appendChild(tag);
    });
    const equipment = document.createElement('p');
    equipment.className = 'room-equipment';
    equipment.textContent = `Оборудование: ${room.equipment.join(', ')}`;
    card.append(top, title, location, specs, equipment);
    roomsGrid.appendChild(card);
  });
}

function updateCapacityHint() {
  const room = roomsCache.find((item) => item.id === Number(roomSelect.value));
  document.getElementById('capacity-hint').textContent = room
    ? `Вместимость помещения — до ${room.capacity} человек.`
    : 'Укажите количество человек.';
}

function validateForm() {
  clearFieldErrors();
  let valid = true;
  const room = roomsCache.find((item) => item.id === Number(roomSelect.value));
  const date = document.getElementById('booking-date').value;
  const startTime = document.getElementById('start-time').value;
  const endTime = document.getElementById('end-time').value;
  const participants = Number(document.getElementById('participants').value);
  const purpose = document.getElementById('purpose').value.trim();

  if (!room) { showFieldError('room-error', 'Выберите помещение из списка.'); valid = false; }
  if (!date) {
    showFieldError('date-error', 'Укажите дату мероприятия.');
    valid = false;
  } else if (date < getLocalDateString()) {
    showFieldError('date-error', 'Дата мероприятия не может быть в прошлом.');
    valid = false;
  }
  if (!startTime || !endTime) {
    showFieldError('time-error', 'Укажите время начала и окончания.');
    valid = false;
  } else if (endTime <= startTime) {
    showFieldError('time-error', 'Время окончания должно быть позже начала.');
    valid = false;
  }
  if (!Number.isInteger(participants) || participants < 1) {
    showFieldError('participants-error', 'Количество участников должно быть не меньше 1.'); valid = false;
  } else if (room && participants > room.capacity) {
    showFieldError('participants-error', `В помещении максимум ${room.capacity} мест.`); valid = false;
  }
  if (purpose.length < 3) { showFieldError('purpose-error', 'Введите цель мероприятия (минимум 3 символа).'); valid = false; }
  return valid;
}

async function onFormSubmit(event) {
  event.preventDefault();
  if (!validateForm()) return;

  const formData = new FormData(bookingForm);
  const payload = {
    roomId: Number(formData.get('roomId')),
    date: formData.get('date'),
    startTime: formData.get('startTime'),
    endTime: formData.get('endTime'),
    participants: Number(formData.get('participants')),
    purpose: String(formData.get('purpose')).trim(),
    comment: String(formData.get('comment') || '').trim()
  };

  submitButton.disabled = true;
  submitButton.textContent = 'Отправка…';
  hideMessage();
  try {
    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await readResponse(response);
    bookingForm.reset();
    document.getElementById('start-time').value = '10:00';
    document.getElementById('end-time').value = '11:00';
    document.getElementById('participants').value = '6';
    clearFieldErrors();
    updateCapacityHint();
    statusFilter.value = '';
    searchInput.value = '';
    await refreshList();
    showMessage(result.message || 'Заявка создана.');
  } catch (error) {
    showMessage(error.message, true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Отправить заявку →';
  }
}

async function onRowAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const bookingId = button.dataset.id;
  const action = button.dataset.action;
  if (action === 'delete' && !window.confirm('Удалить эту заявку из учебного списка?')) return;

  const actionButtons = button.closest('.action-buttons').querySelectorAll('button');
  actionButtons.forEach((item) => { item.disabled = true; });
  hideMessage();
  try {
    let response;
    if (action === 'approve' || action === 'reject') {
      response = await fetch(`/api/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: action === 'approve' ? 'approved' : 'rejected' })
      });
    } else {
      response = await fetch(`/api/bookings/${bookingId}`, { method: 'DELETE' });
    }
    const result = await readResponse(response);
    await refreshList();
    showMessage(result.message || 'Изменения сохранены.');
  } catch (error) {
    showMessage(error.message, true);
    actionButtons.forEach((item) => { item.disabled = false; });
  }
}

function setActiveView(viewName) {
  document.querySelectorAll('.nav-link').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.view === viewName);
  });
  document.getElementById('bookings-view').classList.toggle('is-visible', viewName === 'bookings');
  document.getElementById('bookings-view').hidden = viewName !== 'bookings';
  document.getElementById('rooms-view').classList.toggle('is-visible', viewName === 'rooms');
  document.getElementById('rooms-view').hidden = viewName !== 'rooms';
}

function setDefaultDate() {
  const today = new Date();
  const localDate = getLocalDateString();
  const dateInput = document.getElementById('booking-date');
  dateInput.min = localDate;
  dateInput.value = localDate;
  document.getElementById('today-label').textContent = today.toLocaleDateString('ru-RU', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
}

// Обработчики пользовательских событий.
bookingForm.addEventListener('submit', onFormSubmit);
statusFilter.addEventListener('change', refreshList);
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(refreshList, 300);
});
reloadButton.addEventListener('click', refreshList);
bookingBody.addEventListener('click', onRowAction);
roomSelect.addEventListener('change', updateCapacityHint);
document.querySelectorAll('.nav-link').forEach((button) => {
  button.addEventListener('click', () => setActiveView(button.dataset.view));
});

// Первичная загрузка данных при открытии страницы.
setDefaultDate();
Promise.all([populateRooms(), refreshList()]).catch((error) => showMessage(error.message, true));
