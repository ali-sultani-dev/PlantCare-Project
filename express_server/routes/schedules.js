const express = require('express');
const router = express.Router();
const wateringScheduleService = require('../services/wateringScheduleService');

// Get all schedules
router.get('/', async (req, res) => {
  try {
    const schedules = wateringScheduleService.getAllSchedules();
    res.json({
      message: 'Watering schedules',
      count: schedules.length,
      schedules: schedules,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get schedules for specific device
router.get('/device/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const schedules = await wateringScheduleService.getSchedulesForDevice(deviceId);
    
    res.json({
      message: `Schedules for device ${deviceId}`,
      count: schedules.length,
      schedules: schedules,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new schedule
router.post('/', async (req, res) => {
  try {
    const scheduleData = req.body;
    const schedule = await wateringScheduleService.addSchedule(scheduleData);
    
    res.status(201).json({
      message: 'Schedule created successfully',
      schedule: schedule,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update schedule
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const schedule = await wateringScheduleService.updateSchedule(id, updateData);
    
    res.json({
      message: 'Schedule updated successfully',
      schedule: schedule,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete schedule
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await wateringScheduleService.deleteSchedule(id);
    
    res.json({
      message: 'Schedule deleted successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get schedule statistics
router.get('/stats', (req, res) => {
  const stats = wateringScheduleService.getScheduleStats();
  res.json({
    message: 'Schedule statistics',
    stats: stats,
    timestamp: new Date().toISOString()
  });
});

//  Manually trigger a schedule (for testing)
router.post('/:id/execute', async (req, res) => {
  try {
    const { id } = req.params;
    const schedules = wateringScheduleService.getAllSchedules();
    const schedule = schedules.find((s) => s.id === id);

    if (!schedule) {
      return res.status(404).json({ error: 'Schedule not found' });
    }

    console.log('🧪 Manual schedule execution requested via API');
    await wateringScheduleService.executeSchedule(schedule);

    res.json({
      message: 'Schedule executed manually',
      schedule: schedule,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error executing schedule:', error);
    res.status(500).json({
      error: 'Failed to execute schedule',
      details: error.message
    });
  }
});

module.exports = router;