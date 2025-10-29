const express = require('express');
const router = express.Router();
const influxdbService = require('../services/influxdbService');

// Helper function to convert range to hours
function convertRangeToHours(range) {
  switch (range) {
    case '1h':
    case '1hour':
      return 1;
    case '24h':
    case '24hours':
    case '1d':
    case '1day':
      return 24;
    case '1w':
    case '1week':
    case '7d':
    case '7days':
      return 24 * 7;
    case '1m':
    case '1month':
    case '30d':
    case '30days':
      return 24 * 30;
    case '3m':
    case '90d':
    case '90days':
      return 24 * 90;
    default:
      return parseInt(range) || 24;
  }
}

// Get telemetry time series data
router.get('/:deviceId/telemetry', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const {
      range = '30d',
      page = '1',
      limit = '50',
      aggregated = 'auto',
      resolution,
      order = 'desc',
      fields,
      hybrid = 'false',
      before
    } = req.query;

    const hoursRaw = convertRangeToHours(range);
    const hours = Math.min(hoursRaw, 24 * 180); 
    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const parsedLimit = Math.max(Math.min(parseInt(limit, 10) || 50, 500), 1);
    const normalizedOrder = String(order).toLowerCase() === 'asc' ? 'asc' : 'desc';
    const normalizedFields = Array.isArray(fields)
      ? fields
      : typeof fields === 'string' && fields.length
        ? fields.split(',').map(field => field.trim()).filter(Boolean)
        : [];

    const aggregatedParam = String(aggregated).toLowerCase();
    const isHybrid = String(hybrid).toLowerCase() === 'true';
    let requestedResolution = resolution ? String(resolution).toLowerCase() : undefined;
    let shouldAggregate = false;

    if (isHybrid) {
      shouldAggregate = parsedPage > 1;
      if (shouldAggregate && (!requestedResolution || requestedResolution === 'raw')) {
        requestedResolution = '3h';
      }
    } else {
      shouldAggregate = aggregatedParam === 'true';
      if (aggregatedParam === 'false') {
        shouldAggregate = false;
      } else if (aggregatedParam !== 'true') {
      
        shouldAggregate = hours > 24 || (!!requestedResolution && requestedResolution !== 'raw');
      }

      if (!shouldAggregate || requestedResolution === 'raw') {
        requestedResolution = undefined;
      }
    }

    const beforeValue = before ? new Date(before) : null;
    const beforeIso = beforeValue && !Number.isNaN(beforeValue.getTime()) ? beforeValue.toISOString() : null;

    const telemetryOptions = {
      order: normalizedOrder,
      fields: normalizedFields,
      ...(shouldAggregate && requestedResolution ? { resolution: requestedResolution } : {}),
      ...(beforeIso ? { before: beforeIso } : {})
    };

  
    const cacheKey = [
      'telemetry',
      deviceId,
      hours,
      parsedPage,
      parsedLimit,
      shouldAggregate ? 'agg' : 'raw',
      telemetryOptions.resolution || 'default',
      normalizedOrder,
      normalizedFields.join('-') || 'all',
      isHybrid ? 'hybrid' : 'standard',
      beforeIso || 'none'
    ].join('_');
    
    // Check cache first
    const cached = req.app.locals.cache.get(cacheKey);
    if (cached) {
      console.log(`📦 Cache hit for telemetry: ${deviceId}`);
      return res.json(cached);
    }
    
    // Fetch data from database
    let result;
    if (shouldAggregate) {
      result = await influxdbService.queryTelemetryAggregated(
        deviceId,
        hours,
        parsedPage,
        parsedLimit,
        telemetryOptions
      );
    } else {
      result = await influxdbService.queryTelemetry(
        deviceId,
        hours,
        parsedPage,
        parsedLimit,
        telemetryOptions
      );
    }
    
    const response = {
      success: true,
      deviceId,
      range,
      hours,
      page: parsedPage,
      limit: parsedLimit,
      aggregated: shouldAggregate,
      resolution: shouldAggregate
        ? (result?.meta?.resolution || telemetryOptions.resolution || null)
        : null,
      hybrid: isHybrid,
      order: normalizedOrder,
      count: result.data.length,
      data: result.data,
      pagination: result.pagination,
      meta: {
        ...(result.meta || {}),
        aggregated: shouldAggregate,
        resolution: shouldAggregate
          ? (result?.meta?.resolution || telemetryOptions.resolution || null)
          : null,
        hybrid: isHybrid
      },
      timestamp: new Date().toISOString()
    };
    
    // Cache the result
    req.app.locals.cache.set(cacheKey, response);
    console.log(`💾 Cached telemetry data for: ${deviceId}`);
    
    res.json(response);
  } catch (error) {
    console.error('Error getting telemetry:', error);
    res.status(500).json({ error: 'Failed to get telemetry data' });
  }
});

// Get device status time series data
router.get('/:deviceId/status', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { range = '30d' } = req.query;
    const hours = convertRangeToHours(range);
    
    const status = await influxdbService.queryDeviceStatus(deviceId, hours);
    
    res.json({
      deviceId,
      range,
      hours,
      count: status.length,
      data: status,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error getting status:', error);
    res.status(500).json({ error: 'Failed to get status data' });
  }
});

// Get pump events time series data
router.get('/:deviceId/pump-events', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { range = '30d' } = req.query;
    const hours = convertRangeToHours(range);
    
    const pumpEvents = await influxdbService.queryPumpEvents(deviceId, hours);
    
    res.json({
      deviceId,
      range,
      hours,
      count: pumpEvents.length,
      data: pumpEvents,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error getting pump events:', error);
    res.status(500).json({ error: 'Failed to get pump events data' });
  }
});

// Debug endpoint to check InfluxDB
router.get('/debug', async (req, res) => {
  try {
    const result = await influxdbService.debugQuery();
    res.json({
      message: 'Debug query results',
      count: result.count,
      data: result.data,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error in debug endpoint:', error);
    res.status(500).json({ error: 'Failed to run debug query' });
  }
});

// Debug endpoint to test time range query
router.get('/debug/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { hours = 720 } = req.query;
    const result = await influxdbService.debugQueryWithTimeRange(deviceId, parseInt(hours));
    res.json({
      message: `Debug query results for device ${deviceId}`,
      deviceId,
      hours: parseInt(hours),
      count: result.count,
      data: result.data,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error in debug endpoint:', error);
    res.status(500).json({ error: 'Failed to run debug query' });
  }
});

module.exports = router;
