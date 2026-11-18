/**
 * Slowloris Attack Detector — детекция в реальном времени
 *
 * Slowloris атака:
 *  1. Открывается много соединений с одного IP
 *  2. Заголовки отправляются частично или не отправляются вовсе
 *  3. Соединения держатся открытыми долгое время
 *
 * Детекция по трём метрикам:
 *  - incompleteRequests: кол-во незавершённых запросов с IP
 *  - connectionDuration: длительность соединения
 *  - connectionRate: скорость открытия новых соединений
 */

const CONFIG = {
  // Максимум незавершённых запросов с одного IP
  maxIncompleteRequests: 10,
  // Время жизни записи о IP (мс)
  ipRecordTTL: 60_000,
  // Время, через которое запрос считается "повисшим" (мс)
  requestTimeout: 30_000,
  // Максимум соединений с одного IP за окно
  maxConnectionsPerWindow: 20,
  // Окно для подсчёта соединений (мс)
  connectionWindowMs: 10_000,
  // Интервал очистки старых записей (мс)
  cleanupInterval: 30_000,
  // Уровни тревоги
  thresholds: {
    warning: 0.6,   // 60% от порога — warning
    critical: 0.9,  // 90% от порога — critical
    attack: 1.0,    // 100% — attack
  },
};

class SlowlorisDetector {
  constructor() {
    // Map<ip, { incomplete: number, connections: number[], startTime: number, lastRequest: number }
    this.ipRecords = new Map();
    // Активные соединения: Map<socketId, { ip, startTime, requestStart }>
    this.activeConnections = new Map();
    // Логи событий
    this.alerts = [];
    // Статистика
    this.stats = {
      totalConnections: 0,
      totalBlocked: 0,
      totalAlerts: 0,
    };
    // ID для сокетов
    this.socketIdCounter = 0;

    // Периодическая очистка
    this.cleanupTimer = setInterval(() => this.cleanup(), CONFIG.cleanupInterval);
    this.cleanupTimer.unref?.();
  }

  /**
   * Вызывается при каждом новом соединении
   */
  onConnection(socket) {
    const ip = socket.remoteAddress || socket.ip || 'unknown';
    const socketId = ++this.socketIdCounter;

    this.activeConnections.set(socketId, {
      ip,
      startTime: Date.now(),
      requestStart: null,
    });

    this.stats.totalConnections++;

    // Инициализируем запись IP если нет
    if (!this.ipRecords.has(ip)) {
      this.ipRecords.set(ip, {
        incomplete: 0,
        connections: [],
        startTime: Date.now(),
        lastRequest: Date.now(),
        blocked: false,
      });
    }

    const record = this.ipRecords.get(ip);
    record.connections.push(Date.now());

    // Слушаем завершение/разрыв запроса
    const onEnd = () => {
      this.onRequestComplete(ip, socketId);
    };

    socket.on('close', onEnd);
    socket.on('error', onEnd);

    // Слушаем получение заголовков запроса
    socket.once('data', (data) => {
      try {
        const str = data.toString('utf8', 0, 2048);
        if (str.includes('\r\n\r\n') || str.includes('\n\n')) {
          // Полный заголовок получен — запрос завершён
          this.onRequestComplete(ip, socketId);
        } else if (str.startsWith('GET ') || str.startsWith('POST ') || str.startsWith('PUT ') || str.startsWith('DELETE') || str.startsWith('HEAD') || str.startsWith('PATCH')) {
          // Запрос начался, но заголовки не завершены
          const conn = this.activeConnections.get(socketId);
          if (conn) conn.requestStart = Date.now();
          this.increaseIncomplete(ip, socketId);
        }
      } catch {}
    });
  }

  /**
   * Увеличиваем счётчик незавершённых запросов
   */
  increaseIncomplete(ip, socketId) {
    const record = this.ipRecords.get(ip);
    if (!record) return;

    record.incomplete++;
    record.lastRequest = Date.now();

    const level = this.checkLevel(ip);
    if (level) {
      this.emitAlert(ip, level, record);
    }
  }

  /**
   * Запрос завершён — чистим счётчики
   */
  onRequestComplete(ip, socketId) {
    const record = this.ipRecords.get(ip);
    if (record) {
      record.incomplete = Math.max(0, record.incomplete - 1);
    }

    this.activeConnections.delete(socketId);
  }

  /**
   * Проверяет уровень угрозы для IP
   */
  checkLevel(ip) {
    const record = this.ipRecords.get(ip);
    if (!record) return null;

    const now = Date.now();
    const incompleteRatio = record.incomplete / CONFIG.maxIncompleteRequests;
    const connectionCount = this.countRecentConnections(record, now);
    const connectionRatio = connectionCount / CONFIG.maxConnectionsPerWindow;

    // Проверяем "повисшие" соединения
    let hangingConnections = 0;
    for (const [sid, conn] of this.activeConnections) {
      if (conn.ip === ip && conn.requestStart) {
        if (now - conn.requestStart > CONFIG.requestTimeout) {
          hangingConnections++;
        }
      }
    }

    const maxScore = Math.max(incompleteRatio, connectionRatio, hangingConnections / CONFIG.maxIncompleteRequests);

    if (maxScore >= CONFIG.thresholds.attack) return 'attack';
    if (maxScore >= CONFIG.thresholds.critical) return 'critical';
    if (maxScore >= CONFIG.thresholds.warning) return 'warning';

    return null;
  }

  countRecentConnections(record, now) {
    const cutoff = now - CONFIG.connectionWindowMs;
    return record.connections.filter(t => t >= cutoff).length;
  }

  emitAlert(ip, level, record) {
    const now = Date.now();
    const msg = {
      ip,
      level,
      incomplete: record.incomplete,
      connections: this.countRecentConnections(record, now),
      timestamp: new Date(now).toISOString(),
    };

    this.alerts.push(msg);
    this.stats.totalAlerts++;

    // Ограничиваем историю алертов
    if (this.alerts.length > 100) {
      this.alerts = this.alerts.slice(-50);
    }

    console.warn(
      `[Slowloris ${level.toUpperCase()}] IP: ${ip} | ` +
      `incomplete: ${record.incomplete} | ` +
      `connections: ${msg.connections}`
    );
  }

  /**
   * Получить текущий статус детекции
   */
  getStatus() {
    const now = Date.now();
    const ips = [];

    for (const [ip, record] of this.ipRecords) {
      const level = this.checkLevel(ip);
      const connCount = this.countRecentConnections(record, now);
      const hanging = this.countHangingConnections(ip, now);

      ips.push({
        ip,
        incomplete: record.incomplete,
        connections: connCount,
        hanging: hanging,
        level: level || 'ok',
        blocked: record.blocked,
      });
    }

    // Сортируем по уровню угрозы
    const priority = { attack: 0, critical: 1, warning: 2, ok: 3 };
    ips.sort((a, b) => priority[a.level] - priority[b.level]);

    return {
      stats: { ...this.stats },
      alerts: this.alerts.slice(-20),
      suspiciousIPs: ips.filter(ip => ip.level !== 'ok'),
      allIPs: ips,
      timestamp: new Date(now).toISOString(),
    };
  }

  countHangingConnections(ip, now) {
    let count = 0;
    for (const [, conn] of this.activeConnections) {
      if (conn.ip === ip && conn.requestStart) {
        if (now - conn.requestStart > CONFIG.requestTimeout) {
          count++;
        }
      }
    }
    return count;
  }

  /**
   * Очистка старых записей
   */
  cleanup() {
    const now = Date.now();

    for (const [ip, record] of this.ipRecords) {
      // Фильтруем старые соединения
      const cutoff = now - CONFIG.connectionWindowMs;
      record.connections = record.connections.filter(t => t >= cutoff);

      // Удаляем неактивные IP
      if (record.connections.length === 0 && record.incomplete === 0) {
        this.ipRecords.delete(ip);
      }
    }

    // Чистим activeConnections
    for (const [sid, conn] of this.activeConnections) {
      if (now - conn.startTime > CONFIG.ipRecordTTL) {
        this.activeConnections.delete(sid);
      }
    }
  }

  /**
   * Остановка детектора
   */
  destroy() {
    clearInterval(this.cleanupTimer);
    this.ipRecords.clear();
    this.activeConnections.clear();
  }
}

// Singleton
export const detector = new SlowlorisDetector();

export default SlowlorisDetector;
