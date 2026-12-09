const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);
const DURATION_WINDOW_MS = 5 * 60 * 1000;
const MAX_DURATION_SAMPLES = 10000;

const escapeLabel = (value) => String(value)
  .replaceAll('\\', '\\\\')
  .replaceAll('\n', '\\n')
  .replaceAll('"', '\\"');

const labelsToString = (labels) => Object.entries(labels)
  .map(([name, value]) => `${name}="${escapeLabel(value)}"`)
  .join(',');

export const createHttpMetrics = () => {
  const series = new Map();
  const durationSamples = [];

  const pruneDurationSamples = (now) => {
    while (durationSamples.length && now - durationSamples[0].timestamp > DURATION_WINDOW_MS) {
      durationSamples.shift();
    }
  };

  const record = (method, route, status, durationSeconds) => {
    const labels = { method, route, status: String(status) };
    const key = JSON.stringify(labels);
    let metric = series.get(key);

    if (!metric) {
      metric = { labels, count: 0 };
      series.set(key, metric);
    }

    metric.count += 1;
    const now = Date.now();
    durationSamples.push({ timestamp: now, durationSeconds });
    pruneDurationSamples(now);
    if (durationSamples.length > MAX_DURATION_SAMPLES) {
      durationSamples.splice(0, durationSamples.length - MAX_DURATION_SAMPLES);
    }
  };

  return {
    middleware(req, res, next) {
      if (req.path === '/metrics') return next();

      const startedAt = process.hrtime.bigint();
      res.once('finish', () => {
        const method = HTTP_METHODS.has(req.method) ? req.method : 'OTHER';
        const route = req.route
          ? `${req.baseUrl || ''}${req.route.path}` || '/'
          : req.path === '/health' ? '/health' : 'unmatched';
        const durationSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
        record(method, route, res.statusCode, durationSeconds);
      });

      next();
    },

    render() {
      const now = Date.now();
      pruneDurationSamples(now);
      const sortedDurations = durationSamples
        .map(({ durationSeconds }) => durationSeconds)
        .sort((a, b) => a - b);
      const p95Index = Math.max(0, Math.ceil(sortedDurations.length * 0.95) - 1);
      const p95 = sortedDurations[p95Index] ?? 0;
      const lines = [
        '# HELP http_requests_total Cantidad total de solicitudes HTTP completadas.',
        '# TYPE http_requests_total counter',
        ...[...series.values()].map(({ labels, count }) =>
          `http_requests_total{${labelsToString(labels)}} ${count}`),
        '# HELP ctv_http_request_duration_p95_seconds Percentil 95 de latencia HTTP de los últimos cinco minutos, en segundos.',
        '# TYPE ctv_http_request_duration_p95_seconds gauge',
        `ctv_http_request_duration_p95_seconds ${p95}`
      ];

      return `${lines.join('\n')}\n`;
    }
  };
};
