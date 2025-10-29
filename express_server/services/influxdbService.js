const { InfluxDBClient, Point } = require('@influxdata/influxdb3-client');

const MAX_QUERY_LIMIT = parseInt(process.env.INFLUX_QUERY_MAX_LIMIT || '500', 10);
const DEFAULT_QUERY_LIMIT = parseInt(process.env.INFLUX_QUERY_LIMIT || '50', 10);

const DEFAULT_REQUIRED_FIELDS = ['device_id', 'time'];
const ALLOWED_FIELD_MAP = {
  device_id: 'device_id',
  soil_mv: 'soil_mv',
  soil_pct: 'soil_pct',
  light_mv: 'light_mv',
  light_pct: 'light_pct',
  temp_c: 'temp_c',
  humidity_pct: 'humidity_pct',
  pump_running: 'pump_running',
  pump: 'pump',
  fw_version: 'fw_version',
  time: 'time'
};

const RESOLUTION_INTERVALS = {
  '15m': "INTERVAL '15 minutes'",
  '30m': "INTERVAL '30 minutes'",
  '1h': "INTERVAL '1 hour'",
  '3h': "INTERVAL '3 hours'",
  '6h': "INTERVAL '6 hours'",
  '12h': "INTERVAL '12 hours'",
  '1d': "INTERVAL '1 day'",
  '7d': "INTERVAL '7 days'"
};

const DATE_BIN_ORIGIN = "TIMESTAMP '1970-01-01 00:00:00+00:00'";

function clampLimit(limit, max = MAX_QUERY_LIMIT, fallback = DEFAULT_QUERY_LIMIT) {
  const parsed = parseInt(limit, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return Math.min(fallback, max);
  }
  return Math.min(parsed, max);
}

function clampPage(page) {
  const parsed = parseInt(page, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return 1;
  }
  return parsed;
}

function sanitizeLiteral(value) {
  if (value === undefined || value === null) {
    return '';
  }
  return String(value).replace(/'/g, "''");
}

function normalizeOrder(order = 'desc') {
  return String(order).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
}

function determineDefaultResolution(hours) {
  if (hours <= 24) return '15m';
  if (hours <= 24 * 7) return '1h';
  if (hours <= 24 * 30) return '6h';
  if (hours <= 24 * 90) return '12h';
  return '1d';
}

function normalizeResolution(hours, resolution) {
  const key = String(resolution || '').toLowerCase();
  if (RESOLUTION_INTERVALS[key]) {
    return key;
  }
  return determineDefaultResolution(hours);
}

function getTimeBucketExpression(resolution) {
  const interval = RESOLUTION_INTERVALS[resolution] || RESOLUTION_INTERVALS['1h'];
  return `DATE_BIN(${interval}, time, ${DATE_BIN_ORIGIN})`;
}

function buildFieldSelection(fields = []) {
  if (!Array.isArray(fields) || fields.length === 0) {
    const defaults = new Set([
      ...DEFAULT_REQUIRED_FIELDS,
      'soil_mv',
      'soil_pct',
      'light_mv',
      'light_pct',
      'temp_c',
      'humidity_pct',
      'pump_running',
      'pump'
    ]);
    return Array.from(defaults).join(', ');
  }

  const selected = new Set(DEFAULT_REQUIRED_FIELDS);
  fields.forEach(field => {
    const key = String(field || '').trim().toLowerCase();
    if (ALLOWED_FIELD_MAP[key]) {
      selected.add(ALLOWED_FIELD_MAP[key]);
    }
  });


  selected.add('time');
  selected.add('device_id');

  return Array.from(selected).join(', ');
}

function coerceNumeric(value) {
  if (typeof value === 'bigint') {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return parseFloat(value.toString());
    }
    return numeric;
  }
  return value;
}

class InfluxDBService {
  constructor() {
    this.client = null;
    this.bucket = process.env.INFLUXDB_BUCKET || 'plantcare-telemetry';
    this.host = process.env.INFLUXDB_HOST || 'https://us-east-1-1.aws.cloud2.influxdata.com';
    this.token = process.env.INFLUXDB_TOKEN;
    this.isConnected = false;
  }

  async connect() {
    try {
      if (!this.token) {
        console.error('INFLUXDB_TOKEN not found in environment variables');
        return false;
      }

      this.client = new InfluxDBClient({
        host: this.host,
        token: this.token
      });

      this.isConnected = true;
      console.log('InfluxDB client connected successfully');
      console.log(`Bucket: ${this.bucket}`);
      console.log(`Host: ${this.host}`);
      
      return true;
    } catch (error) {
      console.error('InfluxDB connection error:', error);
      this.isConnected = false;
      return false;
    }
  }

  async writeTelemetryData(deviceId, telemetryData) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return false;
    }

    try {
      const point = new Point('irrigation_telemetry')
        .setTag('device_id', deviceId)
        .setFloatField('soil_mv', telemetryData.soil_mv)
        .setFloatField('soil_pct', telemetryData.soil_pct)
        .setFloatField('light_mv', telemetryData.light_mv)
        .setFloatField('light_pct', telemetryData.light_pct)
        .setFloatField('temp_c', telemetryData.temp_c)
        .setFloatField('humidity_pct', telemetryData.humidity_pct)
        .setBooleanField('pump_running', telemetryData.pump_running)
        .setTimestamp(new Date(telemetryData.timestamp));

      await this.client.write(point, this.bucket);
      
      console.log(`Telemetry data written to InfluxDB for ${deviceId}:`, {
        soil: `${telemetryData.soil_pct}%`,
        temp: `${telemetryData.temp_c}°C`,
        humidity: `${telemetryData.humidity_pct}%`,
        pump: telemetryData.pump_running ? 'ON' : 'OFF'
      });

      return true;
    } catch (error) {
      console.error('Error writing telemetry data to InfluxDB:', error);
      return false;
    }
  }

  async writeDeviceStatus(deviceId, status, timestamp = new Date()) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return false;
    }

    try {
      const point = new Point('device_status')
        .setTag('device_id', deviceId)
        .setStringField('status', status)
        .setTimestamp(timestamp);

      await this.client.write(point, this.bucket);
      
      console.log(`Device status written to InfluxDB: ${deviceId} = ${status}`);
      return true;
    } catch (error) {
      console.error('Error writing device status to InfluxDB:', error);
      return false;
    }
  }

  async writePumpEvent(deviceId, action, duration = null, timestamp = new Date()) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return false;
    }

    try {
      const point = new Point('pump_events')
        .setTag('device_id', deviceId)
        .setTag('action', action)
        .setStringField('action', action)
        .setTimestamp(timestamp);

      if (duration !== null) {
        point.setIntField('duration_ms', duration);
      }

      await this.client.write(point, this.bucket);
      
      console.log(`Pump event written to InfluxDB: ${deviceId} ${action}${duration ? ` (${duration}ms)` : ''}`);
      return true;
    } catch (error) {
      console.error('Error writing pump event to InfluxDB:', error);
      return false;
    }
  }

  async queryTelemetry(deviceId = null, hours = 24, page = 1, limit = 50, options = {}) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return { data: [], pagination: { page, limit, total: 0, hasMore: false } };
    }

    try {
      const safePage = clampPage(page);
      const safeLimit = clampLimit(limit);
      const safeHours = (() => {
        const parsed = parseInt(hours, 10);
        return Number.isNaN(parsed) || parsed <= 0 ? 24 : parsed;
      })();
      const offset = (safePage - 1) * safeLimit;
      const order = normalizeOrder(options.order);
      const fieldSelection = buildFieldSelection(options.fields);

      const whereClauses = [`time >= now() - interval '${safeHours} hours'`];
      if (deviceId) {
        whereClauses.push(`"device_id" = '${sanitizeLiteral(deviceId)}'`);
      }

      if (options.since instanceof Date && !Number.isNaN(options.since.getTime())) {
        whereClauses.push(`time >= '${options.since.toISOString()}'`);
      }

      if (options.before) {
        const beforeDate = new Date(options.before);
        if (!Number.isNaN(beforeDate.getTime())) {
          whereClauses.push(`time < '${beforeDate.toISOString()}'`);
        }
      }

      let query = `SELECT ${fieldSelection}
                   FROM "irrigation_telemetry"
                   WHERE ${whereClauses.join(' AND ')}
                   ORDER BY time ${order}
                   LIMIT ${safeLimit + 1} OFFSET ${offset}`;

      const rows = await this.client.query(query, this.bucket);
      const results = [];

      for await (const row of rows) {
        const dataPoint = {
          device_id: row.device_id,
          time: row.time instanceof Date ? row.time : new Date(row.time)
        };

        ['soil_mv', 'soil_pct', 'light_mv', 'light_pct', 'temp_c', 'humidity_pct', 'pump_running', 'pump', 'fw_version'].forEach(field => {
          if (row[field] !== undefined) {
            dataPoint[field] = coerceNumeric(row[field]);
          }
        });

        results.push(dataPoint);

        if (results.length > safeLimit) {
          break;
        }
      }

      const hasMore = results.length > safeLimit;
      if (hasMore) {
        results.pop();
      }

      const totalEstimate = hasMore ? offset + safeLimit + 1 : offset + results.length;

      console.log(`Retrieved ${results.length} telemetry records from InfluxDB (page ${safePage})${hasMore ? ' – more available' : ''}`);
      
      return {
        data: results,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total: totalEstimate,
          hasMore
        },
        meta: {
          order,
          fields: fieldSelection.split(',').map(field => field.trim())
        }
      };
    } catch (error) {
      console.error('Error querying telemetry data from InfluxDB:', error);
      const safeLimit = clampLimit(limit);
      return { data: [], pagination: { page: clampPage(page), limit: safeLimit, total: 0, hasMore: false } };
    }
  }

  async queryTelemetryAggregated(deviceId = null, hours = 24, page = 1, limit = 50, options = {}) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return { data: [], pagination: { page, limit, total: 0, hasMore: false } };
    }

    try {
      const safePage = clampPage(page);
      const safeLimit = clampLimit(limit);
      const safeHours = (() => {
        const parsed = parseInt(hours, 10);
        return Number.isNaN(parsed) || parsed <= 0 ? 24 : parsed;
      })();
      const offset = (safePage - 1) * safeLimit;
      const order = normalizeOrder(options.order);
      const resolution = normalizeResolution(safeHours, options.resolution);
      const timeBucketExpr = getTimeBucketExpression(resolution);

      let query = `SELECT 
                     ${timeBucketExpr} AS bucket_time,
                     device_id,
                     AVG(temp_c) AS temp_c,
                     AVG(humidity_pct) AS humidity_pct,
                     AVG(light_pct) AS light_pct,
                     AVG(soil_pct) AS soil_pct,
                     AVG(soil_mv) AS soil_mv,
                     AVG(light_mv) AS light_mv,
                     SUM(CASE WHEN pump_running = true THEN 1 ELSE 0 END) AS pump_events_count,
                     MAX(pump_running) AS pump_running,
                     COUNT(*) AS sample_count
                   FROM "irrigation_telemetry"
                   WHERE time >= now() - interval '${safeHours} hours'
                     AND (
                       temp_c IS NOT NULL OR 
                       soil_pct IS NOT NULL OR 
                       pump_running IS NOT NULL OR 
                       light_pct IS NOT NULL OR 
                       humidity_pct IS NOT NULL
                     )`;

      if (deviceId) {
        query += ` AND "device_id" IN ('${sanitizeLiteral(deviceId)}')`;
      }

      if (options.before) {
        const beforeDate = new Date(options.before);
        if (!Number.isNaN(beforeDate.getTime())) {
          query += ` AND time < '${beforeDate.toISOString()}'`;
        }
      }

      query += ` GROUP BY bucket_time, device_id
                 ORDER BY bucket_time ${order}
                 LIMIT ${safeLimit + 1} OFFSET ${offset}`;

      const rows = await this.client.query(query, this.bucket);
      const results = [];

      for await (const row of rows) {
        const dataPoint = {
          device_id: row.device_id,
          soil_mv: coerceNumeric(row.soil_mv),
          soil_pct: coerceNumeric(row.soil_pct),
          light_mv: coerceNumeric(row.light_mv),
          light_pct: coerceNumeric(row.light_pct),
          temp_c: coerceNumeric(row.temp_c),
          humidity_pct: coerceNumeric(row.humidity_pct),
          pump_running: row.pump_running,
          pump_events_count: coerceNumeric(row.pump_events_count),
          sample_count: coerceNumeric(row.sample_count),
          time: row.bucket_time instanceof Date ? row.bucket_time : new Date(row.bucket_time),
          aggregated: true,
          resolution
        };

        results.push(dataPoint);

        if (results.length > safeLimit) {
          break;
        }
      }

      const hasMore = results.length > safeLimit;
      if (hasMore) {
        results.pop();
      }

      const totalEstimate = hasMore ? offset + safeLimit + 1 : offset + results.length;

      console.log(`Retrieved ${results.length} aggregated telemetry records from InfluxDB (page ${safePage}, resolution ${resolution})${hasMore ? ' – more available' : ''}`);
      
      return {
        data: results,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total: totalEstimate,
          hasMore
        },
        meta: {
          order,
          resolution
        }
      };
    } catch (error) {
      console.error('Error querying aggregated telemetry data from InfluxDB:', error);
      const safeLimit = clampLimit(limit);
      return { data: [], pagination: { page: clampPage(page), limit: safeLimit, total: 0, hasMore: false } };
    }
  }

  async queryDeviceStatus(deviceId = null, hours = 24) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return [];
    }

    try {
      let query = `SELECT *
                   FROM "device_status"
                   WHERE time >= now() - interval '${hours} hours'`;

      if (deviceId) {
        query += ` AND "device_id" IN ('${deviceId}')`;
      }

      query += ` ORDER BY time DESC`;

      const rows = await this.client.query(query, this.bucket);
      const results = [];

      for await (const row of rows) {
        results.push({
          device_id: row.device_id,
          status: row.status,
          time: new Date(row.time)
        });
      }

      console.log(`Retrieved ${results.length} status records from InfluxDB`);
      return results;
    } catch (error) {
      console.error('Error querying device status from InfluxDB:', error);
      return [];
    }
  }

  async queryPumpEvents(deviceId = null, hours = 24) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return [];
    }

    try {
      let query = `SELECT *
                   FROM "pump_events"
                   WHERE time >= now() - interval '${hours} hours'`;

      if (deviceId) {
        query += ` AND device_id = '${deviceId}'`;
      }

      query += ` ORDER BY time DESC`;

      const rows = await this.client.query(query, this.bucket);
      const results = [];

      for await (const row of rows) {
        results.push({
          device_id: row.device_id,
          action: row.action,
          duration_ms: row.duration_ms !== undefined && row.duration_ms !== null
            ? coerceNumeric(row.duration_ms)
            : null,
          time: new Date(row.time)
        });
      }

      console.log(`Retrieved ${results.length} pump event records from InfluxDB`);
      return results;
    } catch (error) {
      console.error('Error querying pump events from InfluxDB:', error);
      return [];
    }
  }

  async getLatestTelemetry(deviceId = null) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return [];
    }

    try {
      let query = `SELECT * FROM 'irrigation_telemetry'`;

      if (deviceId) {
        query += ` WHERE device_id = '${deviceId}'`;
      }

      query += ` ORDER BY time DESC LIMIT 1`;

      const rows = await this.client.query(query, this.bucket);
      const results = [];

      for await (const row of rows) {
        results.push({
          device_id: row.device_id,
          soil_mv: row.soil_mv,
          soil_pct: row.soil_pct,
          light_mv: row.light_mv,
          light_pct: row.light_pct,
          temp_c: row.temp_c,
          humidity_pct: row.humidity_pct,
          pump_running: row.pump_running,
          time: new Date(row.time)
        });
      }

      return results;
    } catch (error) {
      console.error('Error querying latest telemetry from InfluxDB:', error);
      return [];
    }
  }

  async debugQuery() {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return { data: [], count: 0 };
    }

    try {
      // Check if there's any data at all in the database
      const query = `SELECT * FROM "irrigation_telemetry" LIMIT 10`;
      const rows = await this.client.query(query, this.bucket);
      const results = [];

      for await (const row of rows) {
        results.push({
          device_id: row.device_id,
          time: row.time,
          temp_c: row.temp_c,
          soil_pct: row.soil_pct,
          pump_running: row.pump_running
        });
      }

      console.log(`Debug query found ${results.length} records in InfluxDB`);
      return { data: results, count: results.length };
    } catch (error) {
      console.error('Error in debug query:', error);
      return { data: [], count: 0 };
    }
  }

  async debugQueryWithTimeRange(deviceId, hours = 720) {
    if (!this.client || !this.isConnected) {
      console.error('InfluxDB client not connected');
      return { data: [], count: 0 };
    }

    try {
      const query = `SELECT * FROM "irrigation_telemetry" 
                     WHERE time >= now() - interval '${hours} hours' 
                     AND "device_id" = '${deviceId}' 
                     ORDER BY time DESC LIMIT 5`;
      
      console.log(`Debug query: ${query}`);
      
      const rows = await this.client.query(query, this.bucket);
      const results = [];

      for await (const row of rows) {
        results.push({
          device_id: row.device_id,
          time: row.time,
          temp_c: row.temp_c,
          soil_pct: row.soil_pct,
          pump_running: row.pump_running
        });
      }

      console.log(`Debug query with time range found ${results.length} records for device ${deviceId}`);
      return { data: results, count: results.length };
    } catch (error) {
      console.error('Error in debug query with time range:', error);
      return { data: [], count: 0 };
    }
  }

  getStatus() {
    return {
      connected: this.isConnected,
      bucket: this.bucket,
      host: this.host,
      hasToken: !!this.token
    };
  }

  async close() {
    if (this.client) {
      await this.client.close();
      this.isConnected = false;
      console.log('InfluxDB client disconnected');
    }
  }
}

// Create singleton instance
const influxdbService = new InfluxDBService();

module.exports = influxdbService;
