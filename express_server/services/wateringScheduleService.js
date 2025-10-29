const cron = require('node-cron');
const mqttService = require('./mqtt');
const { createClient } = require('@supabase/supabase-js');

class WateringScheduleService {
  constructor() {
    this.schedules = new Map();
    this.isInitialized = false;

    // Supabase client for database operations
    this.supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );
  }

  async initialize() {
    if (this.isInitialized) return;

    console.log('Initializing Watering Schedule Service...');

    try {
      await this.loadSchedules();
      this.startScheduler();
      this.isInitialized = true;
      console.log('Watering Schedule Service initialized');
    } catch (error) {
      console.error(
        'Failed to initialize Watering Schedule Service:',
        error
      );
      throw error;
    }
  }

  async loadSchedules() {
    try {
      const { data: schedules, error } = await this.supabase
        .from('watering_schedules')
        .select('*')
        .eq('is_active', true);

      if (error) throw error;

      if (schedules) {
        schedules.forEach((row) => {
          const normalized = this.normalizeSchedule(row);
          this.schedules.set(normalized.id, normalized);
        });
      }

      console.log(
        `Loaded ${
          schedules ? schedules.length : 0
        } active watering schedules`
      );
    } catch (error) {
      console.error('Error loading schedules:', error);
    }
  }


  normalizeSchedule(row) {
    if (!row) return row;
    return {
      ...row,
      frequency: row.frequency ?? row.interval,
      frequency_unit: row.frequency_unit ?? row.unit,
      is_active: row.is_active ?? (row.isPaused === false),
      last_executed: row.last_executed,
    };
  }

  startScheduler() {
    // Check every 30 seconds 
    cron.schedule('*/30 * * * * *', async () => {
      const startTime = new Date();
      console.log(`Cron job triggered at ${startTime.toISOString()}`);
      await this.checkAndExecuteSchedules();
      const endTime = new Date();
      console.log(`Cron job completed in ${endTime - startTime}ms`);
    });

    console.log('Watering scheduler started (checking every 30 seconds)');
  }

  async checkAndExecuteSchedules() {
    const now = new Date();

    try {
      const { data, error } = await this.supabase
        .from('watering_schedules')
        .select('id, device_id, interval, unit, duration, is_active, last_executed, updated_at, created_at')
        .eq('is_active', true);

      if (error) {
        console.error('Failed to fetch active schedules:', error);
        return;
      }

      const active = (data || []).map((row) => this.normalizeSchedule(row));
      
      console.log(`Scheduler tick at ${now.toISOString()}: Found ${active.length} active schedules`);

      this.schedules.clear();
      for (const s of active) this.schedules.set(s.id, s);

      for (const schedule of active) {
        const isDue = this.isScheduleDue(schedule, now);
        console.log(`Schedule ${schedule.id.substring(0, 8)}... - Due: ${isDue}, Last executed: ${schedule.last_executed}, Frequency: ${schedule.frequency} ${schedule.frequency_unit}`);
        
        if (isDue) {
          await this.executeSchedule(schedule);
          
          // Wait for pump to finish before sending next command
          // This prevents the device from ignoring the second command while pump is running
          const pumpDuration = schedule.duration * 1000; // Convert to milliseconds
          const safetyBuffer = 1000; // Extra 1 second buffer
          const waitTime = pumpDuration + safetyBuffer;
          
          console.log(`Waiting ${waitTime/1000}s for pump to complete before next schedule...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
        }
      }
    } catch (err) {
      console.error('Error in scheduler tick:', err);
    }
  }

  isScheduleDue(schedule, currentTime) {
    const { frequency, frequency_unit, last_executed, is_active } = schedule;

    if (!is_active) return false;

    if (!last_executed) {
      console.log(`New schedule - due immediately`);
      return true;
    }

    const lastExec = new Date(last_executed);
    
    const unitRaw = String(frequency_unit || '').toLowerCase();
    const unit = unitRaw.endsWith('s') ? unitRaw.slice(0, -1) : unitRaw;

    let frequencyMs;
    switch (unit) {
      case 'minute':
        frequencyMs = frequency * 60 * 1000;
        break;
      case 'hour':
        frequencyMs = frequency * 60 * 60 * 1000;
        break;
      case 'day':
        frequencyMs = frequency * 24 * 60 * 60 * 1000;
        break;
      case 'week':
        frequencyMs = frequency * 7 * 24 * 60 * 60 * 1000;
        break;
      default:
        console.warn(`Unknown frequency unit: ${unit}`);
        return false;
    }

    // Calculate the next due time based on last execution
    const nextDueTime = new Date(lastExec.getTime() + frequencyMs);
    
    // Check if current time has passed the next due time
    const isDue = currentTime >= nextDueTime;
    
    console.log(`Schedule ${schedule.id.substring(0, 8)}... - Last: ${lastExec.toISOString()}, Next due: ${nextDueTime.toISOString()}, Current: ${currentTime.toISOString()}, Due: ${isDue}`);
    
    return isDue;
  }

  async executeSchedule(schedule) {
    const { device_id, duration, id } = schedule;

    console.log(`Executing watering schedule ${id.substring(0, 8)}... for device ${device_id.substring(0, 8)}...`);
    console.log(`   Duration: ${duration}s`);

    try {
      // Get device code from Supabase
      const { data: device, error: deviceError } = await this.supabase
        .from('devices')
        .select('code')
        .eq('id', device_id)
        .single();

      if (deviceError || !device) {
        console.error(`Device not found for schedule ${id}:`, deviceError);
        return;
      }

     
      const commandTopic = `irrig/${device.code}/cmd`;
      const commandMessage = JSON.stringify({ water_ms: duration * 1000 });
      
      console.log(`Publishing MQTT to: ${commandTopic}`);
      console.log(`Payload: ${commandMessage}`);

      const success = mqttService.publish(commandTopic, commandMessage);

      if (success) {
        const now = new Date().toISOString();
        
        
        const { error } = await this.supabase
          .from('watering_schedules')
          .update({ 
            last_executed: now,
            updated_at: now,
          })
          .eq('id', id);

        if (error) {
          console.error(`Could not update schedule timestamp:`, error.message);
        }

        // Update local cache with current execution time
        schedule.last_executed = now;
        schedule.updated_at = now;
        this.schedules.set(id, schedule);

        console.log(`Watering schedule ${id} executed successfully at ${now}`);
      } else {
        console.error(`Failed to publish MQTT command for schedule ${id}`);
      }
    } catch (error) {
      console.error(`Error executing watering schedule ${id}:`, error);
    }
  }

  async addSchedule(scheduleData) {
    try {
      // Validations
      if (!scheduleData.device_id) throw new Error('device_id is required')
      if (!scheduleData.duration) throw new Error('duration is required')
      if (!scheduleData.frequency && !scheduleData.interval) throw new Error('frequency is required')
      if (!scheduleData.frequency_unit && !scheduleData.unit) throw new Error('frequency_unit is required')

     
      const toDbUnit = (u) => {
        if (!u) return u;
        const allowed = ['minute','hour','day','week','month'];
        const lower = String(u).toLowerCase();
        if (allowed.includes(lower)) return lower;
       
        if (lower.endsWith('s')) {
          const singular = lower.slice(0, -1);
          if (allowed.includes(singular)) return singular;
        }
        return lower;
      };

      const dbPayload = {
        device_id: scheduleData.device_id,
        duration: scheduleData.duration,
        interval: scheduleData.frequency ?? scheduleData.interval,
        unit: toDbUnit(scheduleData.frequency_unit ?? scheduleData.unit),
        is_active: scheduleData.is_active ?? scheduleData.isActive ?? true,
      };

      const { data, error } = await this.supabase
        .from('watering_schedules')
        .insert([dbPayload])
        .select()
        .single();

      if (error) throw error;

      const normalized = this.normalizeSchedule(data);
      this.schedules.set(normalized.id, normalized);
      console.log(`Added watering schedule ${normalized.id}`);
      return normalized;
    } catch (error) {
      console.error('Error adding schedule:', error);
      throw error;
    }
  }

  async updateSchedule(scheduleId, updateData) {
    try {
      // Map flexible fields to DB columns
      const dbUpdate = { ...updateData };
      if (Object.prototype.hasOwnProperty.call(updateData, 'frequency')) {
        dbUpdate.interval = updateData.frequency;
        delete dbUpdate.frequency;
      }
      if (Object.prototype.hasOwnProperty.call(updateData, 'frequency_unit')) {
        const lower = String(updateData.frequency_unit).toLowerCase();
        dbUpdate.unit = lower.endsWith('s') ? lower.slice(0, -1) : lower;
        delete dbUpdate.frequency_unit;
      }
      if (Object.prototype.hasOwnProperty.call(updateData, 'isActive')) {
        dbUpdate.is_active = updateData.isActive;
        delete dbUpdate.isActive;
      }

      const { data, error } = await this.supabase
        .from('watering_schedules')
        .update(dbUpdate)
        .eq('id', scheduleId)
        .select()
        .single();

      if (error) throw error;

      const normalized = this.normalizeSchedule(data);
      this.schedules.set(scheduleId, normalized);
      console.log(`Updated watering schedule ${scheduleId}`);
      return normalized;
    } catch (error) {
      console.error('Error updating schedule:', error);
      throw error;
    }
  }

  async deleteSchedule(scheduleId) {
    try {
      const { error } = await this.supabase
        .from('watering_schedules')
        .delete()
        .eq('id', scheduleId);

      if (error) throw error;

      this.schedules.delete(scheduleId);
      console.log(`Deleted watering schedule ${scheduleId}`);
      return true;
    } catch (error) {
      console.error('Error deleting schedule:', error);
      throw error;
    }
  }

  async getSchedulesForDevice(deviceId) {
    try {
      const { data, error } = await this.supabase
        .from('watering_schedules')
        .select('*')
        .eq('device_id', deviceId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data || []).map((row) => this.normalizeSchedule(row));
    } catch (error) {
      console.error('Error getting schedules for device:', error);
      return [];
    }
  }

  getAllSchedules() {
    return Array.from(this.schedules.values());
  }

  getScheduleStats() {
    const total = this.schedules.size;
    const active = Array.from(this.schedules.values()).filter(
      (s) => s.is_active
    ).length;
    const inactive = total - active;

    return { total, active, inactive, lastChecked: new Date().toISOString() };
  }
}

module.exports = new WateringScheduleService();
