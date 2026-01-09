/**
 * Attendance Routes
 * Handles attendance logging from mobile devices
 */

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { db } = require('../database');
const { getPersonAndEmployeeInfo } = require('../utils/attendanceSummaryHelper');
const { triggerConsolidation } = require('../utils/attendanceConsolidator');

// Helper: Strip base64 prefix
function stripBase64Prefix(base64) {
  if (!base64) return base64;
  const commaIndex = base64.indexOf(',');
  if (base64.startsWith('data:') && commaIndex !== -1) {
    return base64.slice(commaIndex + 1);
  }
  return base64;
}

// Helper: Save base64 image to disk
async function saveBase64Image(base64, name) {
  if (!base64) return null;
  try {
    const cleanBase64 = stripBase64Prefix(base64);
    const buffer = Buffer.from(cleanBase64, 'base64');
    const safeName = (name || 'img').toString().replace(/[^a-zA-Z0-9_\-]/g, '_');
    const filename = `${Date.now()}_${safeName}.jpg`;

    const dir = path.join(__dirname, '..', 'uploads', 'faces');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const filePath = path.join(dir, filename);
    await fs.promises.writeFile(filePath, buffer);
    return `uploads/faces/${filename}`;
  } catch (e) {
    console.warn('Failed to save image:', e && e.message);
    return null;
  }
}

// POST /api/attendance/log
router.post('/log', async (req, res) => {
  const { faceId, name, imageBase64, latitude, longitude, method, timestamp } = req.body;

  console.log('📱 Mobile attendance log received:', { 
    faceId, 
    name, 
    method: method || 'facial', 
    timestamp: timestamp,
    hasImage: !!imageBase64,
    latitude,
    longitude
  });

  if (!name || typeof timestamp === 'undefined') {
    console.log('❌ Missing required fields');
    return res.status(400).json({ success: false, message: 'Missing required fields: name, timestamp' });
  }

  // Handle both Unix timestamp (number) and date string formats
  let clientTime;
  if (typeof timestamp === 'number') {
    clientTime = timestamp;
  } else if (typeof timestamp === 'string') {
    // Try to parse as number first
    const numTime = Number(timestamp);
    if (!Number.isNaN(numTime) && numTime > 0) {
      clientTime = numTime;
    } else {
      // Parse as date string
      const parsedDate = new Date(timestamp);
      if (parsedDate.toString() !== 'Invalid Date') {
        clientTime = parsedDate.getTime();
      } else {
        console.log('❌ Invalid timestamp format:', timestamp);
        return res.status(400).json({ success: false, message: 'Invalid timestamp format' });
      }
    }
  } else {
    clientTime = Number(timestamp);
  }

  if (Number.isNaN(clientTime) || clientTime <= 0) {
    console.log('❌ Invalid timestamp:', timestamp, '-> clientTime:', clientTime);
    return res.status(400).json({ success: false, message: 'Invalid timestamp' });
  }

  console.log('✅ Parsed timestamp:', timestamp, '->', new Date(clientTime).toLocaleString());

  if (typeof latitude !== 'undefined') {
    const lat = Number(latitude);
    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      return res.status(400).json({ success: false, message: 'Invalid latitude' });
    }
  }
  if (typeof longitude !== 'undefined') {
    const lon = Number(longitude);
    if (Number.isNaN(lon) || lon < -180 || lon > 180) {
      return res.status(400).json({ success: false, message: 'Invalid longitude' });
    }
  }

  try {
    // Duplicate check
    if (typeof faceId !== 'undefined' && faceId !== null) {
      const existing = await db.query(
        'SELECT id FROM records WHERE face_id = ? AND log_time = ? LIMIT 1',
        [faceId, clientTime]
      );
      if (existing.length > 0) {
        console.log('⚠️ Duplicate attendance detected');
        return res.status(409).json({ success: false, message: 'Duplicate attendance log', data: { existingId: existing[0].id } });
      }
    } else {
      const existing = await db.query(
        'SELECT id FROM records WHERE name = ? AND log_time = ? LIMIT 1',
        [name, clientTime]
      );
      if (existing.length > 0) {
        console.log('⚠️ Duplicate attendance detected');
        return res.status(409).json({ success: false, message: 'Duplicate attendance log', data: { existingId: existing[0].id } });
      }
    }

    let imagePath = null;
    if (imageBase64) {
      imagePath = await saveBase64Image(imageBase64, `attendance_${name}`);
    }

    const now = Date.now();
    const logDate = new Date(clientTime);
    
    // Convert epoch (UTC) to IST (UTC+5:30) for storage
    // Add 5:30 hours to UTC time, then format using UTC components
    const istTime = new Date(logDate.getTime() + (5.5 * 60 * 60 * 1000)); // Add 5:30 hours
    
    // Format using UTC components of the adjusted time
    const year = istTime.getUTCFullYear();
    const month = String(istTime.getUTCMonth() + 1).padStart(2, '0');
    const day = String(istTime.getUTCDate()).padStart(2, '0');
    const hours = String(istTime.getUTCHours()).padStart(2, '0');
    const minutes = String(istTime.getUTCMinutes()).padStart(2, '0');
    const seconds = String(istTime.getUTCSeconds()).padStart(2, '0');
    const recordsTime = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    
    console.log(`📅 Timestamp conversion: UTC: ${logDate.toISOString()} → IST: ${recordsTime}`);

    // Get enroll_id (person.id) and employee_id using common helper
    const { enrollId, employeeId } = await getPersonAndEmployeeInfo(name, faceId);
    
    if (!enrollId) {
      console.log('❌ Cannot determine enrollId - person not found in system');
      return res.status(400).json({ success: false, message: 'Person not found in system' });
    }

    const result = await db.query(
      `INSERT INTO records
        (enroll_id, records_time, mode, intOut, event, face_id, name, method, image_path, latitude, longitude, log_time, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        enrollId,
        recordsTime,
        1,  // mode: 1 for face recognition
        0,  // intOut: 0 for check-in, 1 for check-out
        0,  // event: 0 for normal attendance
        faceId ?? null,
        name,
        method ?? 'facial',
        imagePath,
        typeof latitude !== 'undefined' ? latitude : null,
        typeof longitude !== 'undefined' ? longitude : null,
        clientTime,
        now
      ]
    );

    const serverId = result.insertId.toString();
    console.log('✅ Attendance logged successfully - serverId:', serverId, 'enrollId:', enrollId, 'name:', name, 'method:', method || 'facial');

    // Trigger attendance consolidation (auto-updates attendance_summary)
    try {
      console.log(`🔄 Triggering attendance consolidation for enrollId: ${enrollId}`);
      const consolidationResult = await triggerConsolidation(enrollId, recordsTime);
      console.log(`✅ Consolidation completed: ${consolidationResult?.message || 'attendance_summary updated'}`);
    } catch (err) {
      console.error('⚠️ Warning: Consolidation failed:', err.message);
      // Don't fail the response, just log the warning
    }

    return res.json({
      success: true,
      message: 'Attendance logged successfully',
      data: { serverId, timestamp: clientTime }
    });
  } catch (err) {
    console.error('❌ Error in /api/attendance/log:', err && err.message);
    console.error('❌ Error stack:', err.stack);
    return res.status(500).json({ success: false, message: err.message || 'Server error' });
  }
});

// GET /api/attendance/recent
router.get('/recent', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 50, 500);
  const withImages = req.query.withImages === 'true' || req.query.withImages === '1';
  
  try {
    const rows = await db.query(
      'SELECT id, face_id, name, method, image_path, latitude, longitude, log_time FROM records WHERE log_time IS NOT NULL ORDER BY log_time DESC LIMIT ?',
      [limit]
    );

    const logs = [];
    for (const row of rows) {
      let imageBase64 = null;
      if (withImages && row.image_path) {
        try {
          const p = path.join(__dirname, '..', row.image_path);
          const buf = await fs.promises.readFile(p);
          imageBase64 = `data:image/jpeg;base64,${buf.toString('base64')}`;
        } catch (err) {
          // ignore read errors
        }
      }
      logs.push({
        id: row.id.toString(),
        faceId: row.face_id,
        name: row.name,
        method: row.method,
        imageBase64,
        latitude: row.latitude,
        longitude: row.longitude,
        logTime: row.log_time
      });
    }

    return res.json({ success: true, data: { logs } });
  } catch (err) {
    console.error('Error in /api/attendance/recent:', err && err.message);
    return res.status(500).json({ success: false, message: err.message || 'Server error' });
  }
});

/**
 * POST /api/attendance/consolidate
 * Consolidation API endpoint for device (PHP) integration
 * Called by device after inserting records to trigger consolidation
 * 
 * @param {string} employeeId - Employee ID to consolidate
 * @param {string} dateOnly - Date in YYYY-MM-DD format
 * @returns {json} Consolidation result
 */
router.post('/consolidate', async (req, res) => {
  try {
    const { employeeId, dateOnly } = req.body;

    if (!employeeId || !dateOnly) {
      return res.status(400).json({
        success: false,
        message: 'Missing employeeId or dateOnly'
      });
    }

    // Import consolidateAttendance function
    const { consolidateAttendance } = require('../utils/attendanceConsolidator');

    console.log(`\n📱 Device consolidation request: employee_id=${employeeId}, date=${dateOnly}`);

    // Trigger consolidation
    const result = await consolidateAttendance(employeeId, dateOnly);

    if (result.success) {
      console.log(`✅ Device consolidation completed: ${result.message}`);
      return res.json({
        success: true,
        message: result.message,
        action: result.action
      });
    } else {
      console.log(`⚠️ Device consolidation skipped: ${result.message}`);
      return res.json({
        success: true,
        message: result.message,
        action: result.action
      });
    }

  } catch (err) {
    console.error('❌ Error in /api/attendance/consolidate:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Consolidation failed: ' + err.message
    });
  }
});

module.exports = router;
