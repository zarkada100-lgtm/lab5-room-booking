// Данные учебного сервера. В настоящем проекте они будут приходить из backend.
const MOCK_DB = {
  rooms: [
    { id: 1, name: 'Переговорная «Север»', building: 'Главный корпус', floor: 2, capacity: 8, equipment: ['Экран', 'Wi-Fi'], active: true },
    { id: 2, name: 'Переговорная «Вектор»', building: 'Главный корпус', floor: 3, capacity: 12, equipment: ['Проектор', 'Wi-Fi', 'Доска'], active: true },
    { id: 3, name: 'Конференц-зал', building: 'Корпус А', floor: 1, capacity: 30, equipment: ['Проектор', 'Акустика', 'Видеосвязь'], active: true },
    { id: 4, name: 'Переговорная «Маяк»', building: 'Корпус Б', floor: 2, capacity: 6, equipment: ['Wi-Fi', 'Доска'], active: true },
    { id: 5, name: 'Учебная аудитория 204', building: 'Учебный корпус', floor: 2, capacity: 20, equipment: ['Проектор', 'Компьютер', 'Wi-Fi'], active: true },
    { id: 6, name: 'Малый зал', building: 'Главный корпус', floor: 1, capacity: 10, equipment: ['Экран', 'Видеосвязь'], active: true }
  ],
  bookings: [
    { id: 101, roomId: 2, roomName: 'Переговорная «Вектор»', date: '2027-01-12', startTime: '10:00', endTime: '11:00', participants: 10, purpose: 'Совещание отдела продаж', comment: 'Подготовить отчёт за неделю', author: 'Иван Петров', status: 'pending' },
    { id: 102, roomId: 3, roomName: 'Конференц-зал', date: '2027-01-12', startTime: '13:00', endTime: '15:00', participants: 22, purpose: 'Презентация нового проекта', comment: 'Нужна видеосвязь', author: 'Мария Соколова', status: 'approved' },
    { id: 103, roomId: 1, roomName: 'Переговорная «Север»', date: '2027-01-13', startTime: '09:00', endTime: '10:00', participants: 6, purpose: 'Планирование недели', comment: '', author: 'Иван Петров', status: 'approved' },
    { id: 104, roomId: 4, roomName: 'Переговорная «Маяк»', date: '2027-01-14', startTime: '14:00', endTime: '15:00', participants: 5, purpose: 'Встреча с партнёрами', comment: 'Нужна доска для заметок', author: 'Алексей Орлов', status: 'pending' },
    { id: 105, roomId: 5, roomName: 'Учебная аудитория 204', date: '2027-01-15', startTime: '11:00', endTime: '13:00', participants: 18, purpose: 'Обучающий семинар', comment: '', author: 'Мария Соколова', status: 'rejected' },
    { id: 106, roomId: 6, roomName: 'Малый зал', date: '2027-01-16', startTime: '15:00', endTime: '16:00', participants: 8, purpose: 'Обсуждение макета', comment: '', author: 'Иван Петров', status: 'cancelled' }
  ]
};

function filterList(items, query) {
  let result = items.slice();
  if (query.status) {
    result = result.filter((item) => item.status === query.status);
  }
  if (query.q) {
    const search = query.q.toLocaleLowerCase('ru-RU');
    result = result.filter((item) => Object.values(item).some((value) => {
      if (Array.isArray(value)) return value.join(' ').toLocaleLowerCase('ru-RU').includes(search);
      return String(value).toLocaleLowerCase('ru-RU').includes(search);
    }));
  }
  return result;
}

class MockApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'MockApiError';
    this.status = status;
  }
}

function getMockLocalDateString() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function hasTimeConflict(roomId, date, startTime, endTime, ignoreId) {
  return MOCK_DB.bookings.some((booking) => {
    if (booking.id === ignoreId || booking.roomId !== Number(roomId) || booking.date !== date) return false;
    if (!['pending', 'approved'].includes(booking.status)) return false;
    return startTime < booking.endTime && endTime > booking.startTime;
  });
}

const ROUTES = {
  'GET /api/rooms': ({ query }) => {
    const activeRooms = MOCK_DB.rooms.filter((room) => room.active);
    if (query.q) {
      const q = query.q.toLocaleLowerCase('ru-RU');
      return activeRooms.filter((room) => `${room.name} ${room.building} ${room.equipment.join(' ')}`.toLocaleLowerCase('ru-RU').includes(q));
    }
    return activeRooms;
  },

  'GET /api/bookings': ({ query }) => filterList(MOCK_DB.bookings, query),

  'POST /api/bookings': ({ body }) => {
    const room = MOCK_DB.rooms.find((item) => item.id === Number(body.roomId) && item.active);
    if (!room) throw new MockApiError('Выбранное помещение не найдено.', 422);
    if (!body.date || body.date < getMockLocalDateString() || !body.startTime || !body.endTime || body.endTime <= body.startTime) {
      throw new MockApiError('Проверьте дату и время мероприятия. Дата не может быть в прошлом, а окончание должно быть позже начала.', 422);
    }
    const participants = Number(body.participants);
    if (!Number.isInteger(participants) || participants < 1 || participants > room.capacity) {
      throw new MockApiError(`Для этого помещения допустимо от 1 до ${room.capacity} участников.`, 422);
    }
    if (!body.purpose || body.purpose.trim().length < 3) {
      throw new MockApiError('Укажите цель мероприятия (не менее 3 символов).', 422);
    }
    if (hasTimeConflict(room.id, body.date, body.startTime, body.endTime)) {
      throw new MockApiError('На это время уже есть заявка или подтверждённое бронирование. Выберите другое время.', 409);
    }

    const booking = {
      id: Math.max(100, ...MOCK_DB.bookings.map((item) => item.id)) + 1,
      roomId: room.id,
      roomName: room.name,
      date: body.date,
      startTime: body.startTime,
      endTime: body.endTime,
      participants,
      purpose: body.purpose.trim(),
      comment: String(body.comment || '').trim(),
      author: 'Иван Петров',
      status: 'pending'
    };
    MOCK_DB.bookings.unshift(booking);
    return { message: 'Заявка создана.', booking };
  },

  'PATCH /api/bookings/:id': ({ params, body }) => {
    const booking = MOCK_DB.bookings.find((item) => item.id === Number(params.id));
    if (!booking) throw new MockApiError('Заявка не найдена.', 404);
    if (!['pending', 'approved', 'rejected', 'cancelled'].includes(body.status)) {
      throw new MockApiError('Неизвестный статус заявки.', 422);
    }
    if (booking.status !== 'pending') {
      throw new MockApiError('Изменить можно только заявку на рассмотрении.', 409);
    }
    booking.status = body.status;
    return { message: 'Статус заявки обновлён.', booking };
  },

  'DELETE /api/bookings/:id': ({ params }) => {
    const index = MOCK_DB.bookings.findIndex((item) => item.id === Number(params.id));
    if (index === -1) throw new MockApiError('Заявка не найдена.', 404);
    const removed = MOCK_DB.bookings.splice(index, 1)[0];
    return { message: 'Заявка удалена.', booking: removed };
  }
};
