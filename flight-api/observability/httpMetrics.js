const HISTOGRAM_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];
const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);

const escapeLabel = (value) => String(value)
  .replaceAll('\\', '\\\\')
  .replaceAll('\n', '\\n')
  .replaceAll('"', '\\"');

const labelsToString = (labels) => Object.entries(labels)
  .map(([name, value]) => `${name}="${escapeLabel(value)}"`)
  .join(',');

export const createHttpMetrics = () => {
  const series = new Map();

  const record = (method, route, status, durationSeconds) => {
    const labels = { method, route, status: String(status) };
    const key = JSON.stringify(labels);
    let metric = series.get(key);

    if (!metric) {
      metric = { labels, count: 0, sum: 0, buckets: HISTOGRAM_BUCKETS.map(() => 0) };
      series.set(key, metric);
    }

    metric.count += 1;
    metric.sum += durationSeconds;
    HISTOGRAM_BUCKETS.forEach((bucket, index) => {
      if (durationSeconds <= bucket) metric.buckets[index] += 1;
    });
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
      const lines = [
        '# HELP http_requests_total Total HTTP requests completed.',
        '# TYPE http_requests_total counter',
        ...[...series.values()].map(({ labels, count }) =>
          `http_requests_total{${labelsToString(labels)}} ${count}`),
        '# HELP http_request_duration_seconds HTTP request duration in seconds.',
        '# TYPE http_request_duration_seconds histogram'
      ];

      for (const { labels, count, sum, buckets } of series.values()) {
        HISTOGRAM_BUCKETS.forEach((bucket, index) => {
          lines.push(`http_request_duration_seconds_bucket{${labelsToString({
            ...labels,
            le: bucket
          })}} ${buckets[index]}`);
        });
        lines.push(`http_request_duration_seconds_bucket{${labelsToString({
          ...labels,
          le: '+Inf'
        })}} ${count}`);
        lines.push(`http_request_duration_seconds_sum{${labelsToString(labels)}} ${sum}`);
        lines.push(`http_request_duration_seconds_count{${labelsToString(labels)}} ${count}`);
      }

      return `${lines.join('\n')}\n`;
    }
  };
};
