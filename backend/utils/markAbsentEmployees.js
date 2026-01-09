/**
 * Mark Absent Employees
 * Automatically marks employees as absent if they have no attendance record
 * and their shift has ended for the day
 */

const { db } = require('../database');

/**
 * Mark employees as absent if they have no attendance and shift has ended
 * Should run at the end of each day or periodically throughout the day
 */
async function markAbsentEmployees() {
  try {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTotalMins = currentHour * 60 + currentMinute;

    console.log(`\n🔍 Checking for absent employees - ${today} ${currentHour}:${currentMinute}`);

    // Get all active employees with their shifts
    const activeEmployees = await db.query(`
      SELECT DISTINCT 
        e.employee_id,
        p.name as employee_name,
        e.shift,
        s.end_time as shift_end
      FROM employees e
      LEFT JOIN person p ON e.person_id = p.id
      LEFT JOIN shifts s ON e.shift = s.name COLLATE utf8mb4_general_ci
      WHERE e.status = 'active'
    `);

    if (activeEmployees.length === 0) {
      console.log('   ℹ️  No active employees found');
      return { success: true, marked: 0 };
    }

    console.log(`   📋 Found ${activeEmployees.length} active employees`);

    // Get employees who already have attendance records for today
    const attendanceToday = await db.query(`
      SELECT DISTINCT employee_id 
      FROM attendance_summary 
      WHERE DATE(date) = ?
    `, [today]);

    const employeesWithAttendance = new Set(attendanceToday.map(a => a.employee_id));
    console.log(`   ✅ ${employeesWithAttendance.size} employees have attendance records`);

    let markedAbsent = 0;

    // Check each employee
    for (const emp of activeEmployees) {
      // Skip if employee already has attendance record
      if (employeesWithAttendance.has(emp.employee_id)) {
        continue;
      }

      // Check if shift has ended
      let shiftEnd = emp.shift_end || '18:00:00'; // Default end time
      const [endHours, endMins] = shiftEnd.split(':').map(Number);
      const shiftEndTotalMins = endHours * 60 + endMins;

      // Mark as absent if current time is past shift end time
      if (currentTotalMins >= shiftEndTotalMins) {
        try {
          // Insert absent record (or update if exists)
          await db.query(`
            INSERT INTO attendance_summary
            (employee_id, employee_name, date, status, shift_start, shift_end, updated_at)
            SELECT ?, ?, ?, 'Absent', s.start_time, s.end_time, NOW()
            FROM shifts s
            WHERE s.name COLLATE utf8mb4_general_ci = ?
            LIMIT 1
            ON DUPLICATE KEY UPDATE 
              status = IF(status = 'Absent', 'Absent', status),
              employee_name = VALUES(employee_name),
              updated_at = NOW()
          `, [emp.employee_id, emp.employee_name || '', today, emp.shift || 'General Shift']);

          console.log(`   ❌ Marked ${emp.employee_id} (${emp.employee_name}) as ABSENT (shift ended at ${shiftEnd})`);
          markedAbsent++;
        } catch (err) {
          // If insert fails (e.g., record already exists), skip
          console.log(`   ⚠️  Could not mark ${emp.employee_id} as absent: ${err.message}`);
        }
      }
    }

    console.log(`   ✅ Marked ${markedAbsent} employees as absent\n`);

    return {
      success: true,
      marked: markedAbsent,
      totalChecked: activeEmployees.length
    };

  } catch (error) {
    console.error('❌ Error marking absent employees:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

module.exports = { markAbsentEmployees };
