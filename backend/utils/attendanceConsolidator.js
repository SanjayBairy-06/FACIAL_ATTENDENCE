/**
 * Attendance Consolidator
 * Consolidates records by employee_id and date
 * Auto-updates attendance_summary with proper status
 * Joins shift table for realtime updates
 */

const { db } = require('../database');

/**
 * Consolidate and update attendance_summary for an employee on a date
 * Called every time a record is inserted
 * 
 * @param {number} employeeId - Employee ID from employees table
 * @param {string} dateOnly - Date in YYYY-MM-DD format
 * @returns {Promise<{success: boolean, action: string, message: string}>}
 */
async function consolidateAttendance(employeeId, dateOnly) {
  try {    
    // Validate input - reject empty, null, or invalid employee IDs
    if (!employeeId || String(employeeId).trim() === '' || String(employeeId).trim() === '0') {
      console.log(`\n⚠️ Skipping consolidation: Invalid employee_id '${employeeId}'`);
      return {
        success: true,
        action: 'skip',
        message: `Skipped: Invalid employee_id '${employeeId}'`
      };
    }
        // Prevent consolidation for records older than yesterday
    // This prevents backdated records from updating old attendance_summary entries
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const recordDate = new Date(dateOnly);
    recordDate.setHours(0, 0, 0, 0);
    
    if (recordDate < yesterday) {
      const daysDiff = Math.floor((today - recordDate) / (1000 * 60 * 60 * 24));
      console.log(`\n🔒 Skipping consolidation: Record date ${dateOnly} is ${daysDiff} days old (locked)`);
      return {
        success: true,
        action: 'skip',
        message: `Skipped: Attendance for ${dateOnly} is locked (older than yesterday)`
      };
    }
        console.log(`\n� Consolidating attendance for employee_id: ${employeeId}, date: ${dateOnly}`);

    // STEP 1: Get all records for this employee on this date
    const records = await db.query(`
      SELECT 
        r.id,
        r.enroll_id,
        DATE_FORMAT(r.records_time, '%Y-%m-%d %H:%i:%S') as records_time,
        r.records_time as raw_time
      FROM records r
      INNER JOIN person p ON r.enroll_id = p.id
      INNER JOIN employees e ON p.id = e.person_id
      WHERE DATE(r.records_time) = ? AND e.employee_id = ?
      ORDER BY r.records_time ASC
    `, [dateOnly, employeeId]);

    console.log(`   ├─ Found ${records.length} records for this employee on this date`);

    // Filter out duplicate records (records within 30 seconds of each other)
    const filteredRecords = [];
    const MIN_TIME_DIFF_SECONDS = 30;
    
    for (let i = 0; i < records.length; i++) {
      if (filteredRecords.length === 0) {
        // Always add the first record
        filteredRecords.push(records[i]);
      } else {
        // Check time difference with last added record
        const lastTime = new Date(filteredRecords[filteredRecords.length - 1].raw_time);
        const currentTime = new Date(records[i].raw_time);
        const diffSeconds = (currentTime - lastTime) / 1000;
        
        if (diffSeconds >= MIN_TIME_DIFF_SECONDS) {
          filteredRecords.push(records[i]);
        } else {
          console.log(`   ⏭️  Skipping duplicate record at ${records[i].records_time} (${diffSeconds.toFixed(0)}s after previous)`);
        }
      }
    }

    console.log(`   ├─ After filtering duplicates: ${filteredRecords.length} unique records`);

    // STEP 2: Get shift information
    const employeeInfo = await db.query(`
      SELECT 
        e.shift,
        s.id as shift_id,
        s.start_time,
        s.end_time,
        s.grace_minutes
      FROM employees e
      LEFT JOIN shifts s ON e.shift COLLATE utf8mb4_unicode_ci = s.name COLLATE utf8mb4_unicode_ci
      WHERE e.employee_id = ?
      LIMIT 1
    `, [employeeId]);

    if (employeeInfo.length === 0) {
      console.log(`   ❌ Employee not found: ${employeeId}`);
      return {
        success: false,
        action: 'skip',
        message: `Employee ${employeeId} not found`
      };
    }

    const empInfo = employeeInfo[0];
    const shiftStart = empInfo.start_time || '09:00:00';
    const shiftEnd = empInfo.end_time || '18:00:00';
    // Use grace_minutes from DB, fallback to 15 if not set
    const graceMins = (empInfo.grace_minutes !== null && empInfo.grace_minutes !== undefined) ? empInfo.grace_minutes : 15;
    const minHoursHalf = 4; // Default: 4 hours minimum for full day

    console.log(`   ⏰ Shift: ${shiftStart} - ${shiftEnd}, Grace: ${graceMins}min, Half-day min: ${minHoursHalf}h`);

    // STEP 3: Calculate status
    let status = 'Absent'; // Default
    let lateStatus = 'On-Time';
    let firstIn = null;
    let lastOut = null;
    let totalHours = 0;

    if (filteredRecords.length > 0) {
      firstIn = filteredRecords[0].records_time;
      
      // Only set lastOut if there are multiple records (check-in and check-out)
      if (filteredRecords.length > 1) {
        lastOut = filteredRecords[filteredRecords.length - 1].records_time;
        
        // Calculate total hours only when both check-in and check-out exist
        const firstTime = new Date(`${dateOnly} ${firstIn.split(' ')[1]}`);
        const lastTime = new Date(`${dateOnly} ${lastOut.split(' ')[1]}`);
        totalHours = (lastTime - firstTime) / (1000 * 60 * 60);
        
        console.log(`   ✅ First In: ${firstIn}, Last Out: ${lastOut}, Total Hours: ${totalHours.toFixed(2)}h`);
      } else {
        // Only one record - check-in only, no check-out yet
        lastOut = null;
        totalHours = 0;
        console.log(`   ✅ First In: ${firstIn}, Last Out: NULL (waiting for check-out)`);
      }

      // Check if late
      const [checkInHours, checkInMins] = firstIn.split(' ')[1].split(':').map(Number);
      const [shiftHours, shiftMins] = shiftStart.split(':').map(Number);
      const graceEndMins = (shiftHours * 60 + shiftMins) + graceMins;
      const checkInTotalMins = checkInHours * 60 + checkInMins;

      if (checkInTotalMins > graceEndMins) {
        lateStatus = 'Late';
      }

      // Determine status based on shift time and date
      const now = new Date();
      const todayDateStr = now.toISOString().split('T')[0]; // Get today's date as YYYY-MM-DD
      
      // Check if attendance date is in the past (not today)
      const isPastDate = dateOnly < todayDateStr;
      
      let isShiftEnded = false;
      if (isPastDate) {
        // Past dates: shift has definitely ended
        isShiftEnded = true;
      } else {
        // Today: check if current time is past shift end time
        const [nowHours, nowMins] = [now.getHours(), now.getMinutes()];
        const [endHours, endMins] = shiftEnd.split(':').map(Number);
        const nowTotalMins = nowHours * 60 + nowMins;
        const endTotalMins = endHours * 60 + endMins;
        isShiftEnded = nowTotalMins >= endTotalMins;
      }

      // Status logic
      if (totalHours < minHoursHalf) {
        status = 'Half'; // Less than minimum hours for full day
      } else if (isShiftEnded) {
        status = 'Present'; // Shift has ended, mark as Present
      } else {
        status = 'Pending'; // Shift still ongoing, mark as Pending
      }

      console.log(`   📊 Status: ${status}, Late Status: ${lateStatus}`);
    } else {
      console.log(`   ⚠️ No records found - Status: Absent`);
    }

    // STEP 4: Check if record exists in attendance_summary
    const existing = await db.query(`
      SELECT id, first_in, last_out, status FROM attendance_summary
      WHERE employee_id = ? AND date = ?
      LIMIT 1
    `, [employeeId, dateOnly]);

    let action = 'insert';

    if (existing.length > 0) {
      // UPDATE existing record
      action = 'update';
      
      const firstEnrollId = records.length > 0 ? records[0].enroll_id : existing[0].enroll_id;
      
      const updateData = {
        enroll_id: firstEnrollId, // Use the first enroll_id (consolidate multiple as one)
        first_in: firstIn || null,
        last_out: lastOut || null,
        status: status,
        late_status: lateStatus,
        shift_start: shiftStart,
        shift_end: shiftEnd,
        total_hours: totalHours,
        updated_at: new Date()
      };

      const setClause = Object.keys(updateData)
        .map(key => `${key} = ?`)
        .join(', ');
      
      const values = Object.values(updateData);
      values.push(existing[0].id);

      await db.query(
        `UPDATE attendance_summary SET ${setClause} WHERE id = ?`,
        values
      );

      console.log(`   ├─ Updated attendance_summary ID: ${existing[0].id}`);
    } else {
      // INSERT new record
      if (filteredRecords.length > 0) {
        const firstEnrollId = filteredRecords[0].enroll_id; // Use the first enroll_id (consolidate multiple as one)
        console.log(`   📝 About to INSERT: employee_id='${employeeId}', enroll_id=${firstEnrollId}, date='${dateOnly}'`);
        
        await db.query(`
          INSERT INTO attendance_summary
          (employee_id, enroll_id, date, first_in, last_out, status, late_status, shift_start, shift_end, total_hours, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        `, [employeeId, firstEnrollId, dateOnly, firstIn, lastOut, status, lateStatus, shiftStart, shiftEnd, totalHours]);

        console.log(`   ├─ Created new attendance_summary record`);
      }
    }

    return {
      success: true,
      action: action,
      message: `${action === 'update' ? 'Updated' : 'Created'} attendance_summary for ${employeeId} on ${dateOnly} - Status: ${status}`
    };

  } catch (error) {
    console.error(`   ❌ Consolidation error: ${error.message}`);
    return {
      success: false,
      action: 'error',
      message: error.message
    };
  }
}

/**
 * Trigger consolidation for a record insert
 * Called from attendance.js or faces.js after inserting into records table
 * 
 * @param {number} enrollId - Person ID from records table
 * @param {string} recordsTime - Time from records table in IST format
 * @returns {Promise<void>}
 */
async function triggerConsolidation(enrollId, recordsTime) {
  try {
    // Get employee_id for this person
    const employee = await db.query(`
      SELECT e.employee_id
      FROM employees e
      WHERE e.person_id = ? AND e.status = 'active'
      LIMIT 1
    `, [enrollId]);

    if (employee.length === 0) {
      console.log(`   ⚠️ No active employee found for person_id: ${enrollId}`);
      return;
    }

    const employeeId = employee[0].employee_id;
    const dateOnly = recordsTime.split(' ')[0]; // Extract YYYY-MM-DD

    // Consolidate
    const result = await consolidateAttendance(employeeId, dateOnly);
    
    if (result.success) {
      console.log(`   ✅ ${result.message}`);
    } else {
      console.log(`   ⚠️ ${result.message}`);
    }

  } catch (error) {
    console.error(`❌ Error triggering consolidation:`, error.message);
  }
}

module.exports = {
  consolidateAttendance,
  triggerConsolidation
};
