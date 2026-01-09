const { db } = require('../database');
const { consolidateAttendance } = require('./attendanceConsolidator');

/**
 * Process raw records and verify attendance_summary is updated
 * Called on startup to re-consolidate all records from last 7 days
 * This is a safety check - actual consolidation happens on record insert via triggerConsolidation
 */
async function processAttendanceRecords() {
  try {
    console.log('🔄 Processing attendance records...');

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 7); // Process last 7 days
    const cutoffDateStr = cutoffDate.toISOString().split('T')[0];

    // STEP 1: Get all records from last 7 days
    const allRecordsQuery = `
      SELECT 
        r.id,
        r.enroll_id,
        DATE_FORMAT(r.records_time, '%Y-%m-%d %H:%i:%S') as records_time,
        r.mode,
        r.name,
        e.employee_id,
        e.person_id
      FROM records r
      LEFT JOIN person p ON r.enroll_id = p.id
      LEFT JOIN employees e ON p.id = e.person_id AND e.status = 'active'
      WHERE DATE(r.records_time) >= ?
      ORDER BY r.records_time ASC
    `;

    const allRecords = await db.query(allRecordsQuery, [cutoffDateStr]);
    console.log(`📥 Total records found: ${allRecords.length}`);

    // STEP 2: Group by employee_id and date to identify unique consolidations needed
    const employeeRecordsMap = {};
    const unprocessedRecords = [];

    for (const record of allRecords) {
      // Skip records without valid employee mapping
      if (!record.employee_id || record.employee_id === 0 || record.employee_id === '0') {
        unprocessedRecords.push(record);
        continue;
      }

      const dateOnly = record.records_time.split(' ')[0];
      const key = `${record.employee_id}|${dateOnly}`;

      if (!employeeRecordsMap[key]) {
        employeeRecordsMap[key] = {
          employee_id: record.employee_id,
          enroll_id: record.enroll_id,
          attendance_date: dateOnly,
          records_time: record.records_time,
          log_count: 1,
          modes: new Set([record.mode])
        };
      } else {
        employeeRecordsMap[key].log_count++;
        employeeRecordsMap[key].modes.add(record.mode);
      }
    }

    if (unprocessedRecords.length > 0) {
      console.log(`⚠️ ${unprocessedRecords.length} records cannot be processed (no employee mapping):`);
      unprocessedRecords.slice(0, 5).forEach(rec => {
        console.log(`   - Record ${rec.id}: enroll_id=${rec.enroll_id}, name="${rec.name}", mode=${rec.mode}`);
      });
    }

    const recordsToProcess = Object.values(employeeRecordsMap);
    console.log(`📋 Found ${recordsToProcess.length} consolidated attendance records to process`);

    let consolidatedCount = 0;

    for (const record of recordsToProcess) {
      const { employee_id, enroll_id, attendance_date, records_time, log_count, modes } = record;
      const modesStr = Array.from(modes).join(',');
      
      console.log(`✅ Processing employee_id: ${employee_id} for date: ${attendance_date} (${log_count} records from modes: ${modesStr})`);
      
      // Directly consolidate since we already have employee_id
      const result = await consolidateAttendance(employee_id, attendance_date);
      if (result && result.success) {
        console.log(`   ${result.message}`);
      }
      consolidatedCount++;
    }

    console.log(`✅ Attendance processing complete: ${consolidatedCount} consolidated`);
    return { success: true, consolidated: consolidatedCount };

  } catch (error) {
    console.error('❌ Error processing attendance records:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Process attendance for a specific employee and date
 * @param {number} personId - The person_id (not face_id) of the employee
 * @param {string} date - Date in YYYY-MM-DD format
 */
async function processEmployeeAttendance(personId, date) {
  try {
    console.log(`🔄 Processing attendance for employee ${personId} on ${date}`);

    // First, get the local_id (face_id) for this person
    const personQuery = `SELECT local_id FROM person WHERE id = ?`;
    const personResult = await db.query(personQuery, [personId]);
    
    if (personResult.length === 0 || !personResult[0].local_id) {
      console.log(`⚠️ No local_id found for person ${personId}`);
      return { success: false, message: 'Person not registered with face recognition' };
    }

    const faceId = personResult[0].local_id;

    // Get all records for this employee on this date using face_id (stored as enroll_id)
    const recordsQuery = `
      SELECT 
        DATE_FORMAT(MIN(records_time), '%Y-%m-%d %H:%i:%S') as first_in_time,
        DATE_FORMAT(MAX(records_time), '%Y-%m-%d %H:%i:%S') as last_out_time,
        COUNT(*) as log_count
      FROM records
      WHERE enroll_id = ? AND DATE(records_time) = ?
    `;

    const records = await db.query(recordsQuery, [faceId, date]);
    
    if (records.length === 0 || records[0].log_count === 0) {
      console.log(`⚠️ No records found for employee ${personId} (face_id ${faceId}) on ${date}`);
      return { success: false, message: 'No records found' };
    }

    const { first_in_time, last_out_time, log_count } = records[0];

    // Get shift information using person_id
    const shiftQuery = `
      SELECT s.start_time, s.grace_minutes
      FROM employees e
      LEFT JOIN shifts s ON e.shift COLLATE utf8mb4_unicode_ci = s.name COLLATE utf8mb4_unicode_ci
      WHERE e.person_id = ?
      LIMIT 1
    `;
    
    const shiftInfo = await db.query(shiftQuery, [personId]);
    const shiftStart = shiftInfo.length > 0 && shiftInfo[0].start_time 
      ? shiftInfo[0].start_time 
      : '09:00:00';
    // Use grace_minutes from DB, fallback to 15 if not set
    const graceMinutes = shiftInfo.length > 0 && shiftInfo[0].grace_minutes !== null && shiftInfo[0].grace_minutes !== undefined
      ? shiftInfo[0].grace_minutes 
      : 15;

    // Calculate late status
    const firstInTime = new Date(first_in_time);
    const shiftStartDateTime = new Date(date + ' ' + shiftStart);
    const graceEndTime = new Date(shiftStartDateTime.getTime() + graceMinutes * 60000);
    
    const isLate = firstInTime > graceEndTime;
    const lateStatus = isLate ? 'Late' : 'On-Time';
    const status = 'Present';

    // Check if record exists (use person_id as enroll_id in attendance_summary)
    const existingQuery = `
      SELECT id FROM attendance_summary 
      WHERE enroll_id = ? AND date = ?
    `;
    const existing = await db.query(existingQuery, [personId, date]);

    if (existing.length > 0) {
      // Update
      const updateQuery = `
        UPDATE attendance_summary 
        SET first_in = ?, 
            last_out = ?, 
            status = ?, 
            late_status = ?,
            shift_start = ?
        WHERE enroll_id = ? AND date = ?
      `;
      await db.query(updateQuery, [
        first_in_time,
        last_out_time,
        status,
        lateStatus,
        shiftStart,
        personId,
        date
      ]);
      console.log(`✅ Updated attendance for employee ${personId}`);
    } else {
      // Insert (use person_id as enroll_id)
      const insertQuery = `
        INSERT INTO attendance_summary 
        (enroll_id, date, first_in, last_out, status, late_status, shift_start)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      await db.query(insertQuery, [
        personId,
        date,
        first_in_time,
        last_out_time,
        status,
        lateStatus,
        shiftStart
      ]);
      console.log(`✅ Inserted attendance for employee ${personId}`);
    }

    return { success: true };

  } catch (error) {
    console.error(`❌ Error processing employee ${personId} attendance:`, error);
    return { success: false, error: error.message };
  }
}

module.exports = {
  processAttendanceRecords,
  processEmployeeAttendance
};
