const express = require('express');
const { db } = require('../database');
const { authenticateEmployee } = require('../auth');

const router = express.Router();

// Get Employee Profile
router.get('/profile', authenticateEmployee, async (req, res) => {
  try {
    console.log('📋 Employee profile request - req.employee:', req.employee);
    
    // Ensure employee ID exists
    if (!req.employee || !req.employee.id) {
      console.error('❌ No employee ID in token');
      return res.status(401).json({ error: 'Invalid authentication token' });
    }
    
    const tokenEmployeeId = req.employee.id; // Token contains employee_id
    console.log('🔍 Token contains employee_id:', tokenEmployeeId);
    
    // Token contains the employee_id (e.g., 'EMP05')
    const sql = `
      SELECT 
        e.*,
        e.department AS departmentname,
        e.role AS rolename,
        p.name
      FROM employees e
      LEFT JOIN person p ON e.person_id = p.id
      WHERE e.employee_id = ? AND e.status = 'active'
      LIMIT 1
    `;
    
    console.log('🔍 Querying employee with employee_id:', tokenEmployeeId);
    
    const employee = await db.query(sql, [tokenEmployeeId]);

    if (!employee.length) {
      console.error('❌ Employee not found for employee_id:', tokenEmployeeId);
      return res.status(404).json({ error: 'Employee not found' });
    }

    const empRow = employee[0];
    console.log('✅ Employee found:', empRow.employee_id, '-', empRow.name);

    // Return profile with employee_id and name
    const profile = {
      ...empRow,
      name: empRow.name || 'Unknown',
      employee_id: empRow.employee_id || empRow.employeeid || tokenEmployeeId
    };

    res.json(profile);
  } catch (error) {
    console.error('Get employee profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get Employee Attendance History
router.get('/attendance', authenticateEmployee, async (req, res) => {
  try {
    const { month, year } = req.query;
    const tokenEmployeeId = req.employee.id;

    console.log('📊 Fetching attendance for token employee_id:', tokenEmployeeId, 'Month:', month, 'Year:', year);

    console.log('🔍 Token contains employee_id:', tokenEmployeeId);

    // The token contains the employee_id (e.g., 'EMP05')
    const empBasicRecord = await db.query(
      `SELECT * FROM employees WHERE employee_id = ? LIMIT 1`,
      [tokenEmployeeId]
    );
    
    if (empBasicRecord.length === 0) {
      console.warn('⚠️ No employee record found for employee_id:', tokenEmployeeId);
      return res.json({ 
        attendance: [], 
        statistics: { total_days: 0, present_days: 0, absent_days: 0, late_days: 0 },
        employeeInfo: null
      });
    }
    
    const empRow = empBasicRecord[0];
    console.log('📋 Employee row found:', empRow);
    
    // Get employee name from person table if person_id exists
    let employeeName = empRow.name || 'Unknown';
    if (empRow.person_id) {
      const personRecord = await db.query(
        'SELECT name FROM person WHERE id = ? LIMIT 1',
        [empRow.person_id]
      );
      if (personRecord.length > 0 && personRecord[0].name) {
        employeeName = personRecord[0].name;
      }
    }
    
    const employeeIdValue = empRow.employee_id || empRow.employeeid || tokenEmployeeId;
    const employeeDepartment = empRow.department || '';
    const employeeRole = empRow.role || '';
    const employeeShift = empRow.shift || '';
    
    console.log('✅ Employee details:', {
      name: employeeName,
      employee_id: employeeIdValue,
      department: employeeDepartment,
      role: employeeRole,
      shift: employeeShift
    });

    // Fetch attendance directly from attendance_summary table using employee_id (same as admin)
    console.log('🔍 Querying attendance_summary with employee_id:', employeeIdValue);
    
    let sql = `
      SELECT 
        ats.date,
        ats.employee_id,
        TIME_FORMAT(ats.first_in, '%h:%i %p') as first_in,
        TIME_FORMAT(ats.last_out, '%h:%i %p') as last_out,
        ats.status,
        ats.late_status,
        ats.total_hours,
        TIME_FORMAT(ats.shift_start, '%h:%i %p') as shift_start,
        TIME_FORMAT(ats.shift_end, '%h:%i %p') as shift_end
      FROM attendance_summary ats
      WHERE ats.employee_id = ?
    `;
    const params = [employeeIdValue];

    if (month && year) {
      sql += ` AND DATE_FORMAT(date, '%Y-%m') = ?`;
      params.push(`${year}-${month.toString().padStart(2, '0')}`);
      console.log('🔍 Filtering by month/year:', `${year}-${month.toString().padStart(2, '0')}`);
    }

    sql += ` ORDER BY date DESC`;

    let attendance = [];
    try {
      attendance = await db.query(sql, params);
      console.log('📥 Query returned', attendance.length, 'attendance records');
      if (attendance.length > 0) {
        console.log('📝 Sample record:', attendance[0]);
      }
    } catch (dbErr) {
      console.error('❌ Error querying attendance_summary:', dbErr.message);
      attendance = [];
    }

    console.log('📥 Fetched attendance records:', attendance.length);

    // Calculate statistics
    let total_days = attendance.length;
    let present_days = 0;
    let absent_days = 0;
    let late_days = 0;

    attendance.forEach(record => {
      const status = (record.status || '').toLowerCase();
      const timeStatus = (record.late_status || '').toLowerCase();
      
      if (status === 'present' || status === 'p') {
        present_days++;
      } else if (status === 'absent' || status === 'a') {
        absent_days++;
      }
      
      if (timeStatus === 'late' || timeStatus === 'l') {
        late_days++;
      }
    });

    console.log('📊 Final response:', {
      attendance_count: attendance.length,
      statistics: { total_days, present_days, absent_days, late_days },
      employeeInfo: {
        name: employeeName,
        employee_id: employeeIdValue,
        department: employeeDepartment,
        role: employeeRole,
        shift: employeeShift
      }
    });

    res.json({
      attendance: attendance,
      statistics: {
        total_days,
        present_days,
        absent_days,
        late_days
      },
      employeeInfo: {
        name: employeeName,
        employee_id: employeeIdValue,
        department: employeeDepartment,
        role: employeeRole,
        shift: employeeShift
      }
    });

  } catch (error) {
    console.error('Get employee attendance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get Public Holidays
router.get('/holidays', authenticateEmployee, async (req, res) => {
  try {
    const { year } = req.query;
    const currentYear = year || new Date().getFullYear();

    const holidays = await db.query(`
      SELECT id, date_from, date_to, description, created_at 
      FROM holidays 
      WHERE YEAR(date_from) = ? OR YEAR(date_to) = ?
      ORDER BY date_from ASC
    `, [currentYear, currentYear]);

    res.json(holidays);
  } catch (error) {
    console.error('Get holidays error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get Employee Notifications
router.get('/notifications', authenticateEmployee, async (req, res) => {
  try {
    const employeeId = req.employee.id;
    const { limit = 50, unreadOnly } = req.query;

    // Detect employee_id column in notifications table
    const dbName = require('../config').DB_CONFIG.database;
    const empIdCol = await db.query(
      `SELECT column_name FROM information_schema.columns 
       WHERE table_schema = ? AND table_name = 'notifications' 
       AND column_name IN ('employee_id','enroll_id','person_id','employeeid') LIMIT 1`,
      [dbName]
    );
    const empCol = empIdCol.length > 0 ? empIdCol[0].column_name : 'employee_id';

    let query = `
      SELECT * FROM notifications 
      WHERE ${empCol} = ?
    `;
    
    if (unreadOnly === 'true') {
      query += ' AND is_read = 0';
    }
    
    query += ' ORDER BY created_at DESC LIMIT ?';

    const notifications = await db.query(query, [employeeId, parseInt(limit)]);

    // Get unread count
    const unreadCountResult = await db.query(
      `SELECT COUNT(*) as count FROM notifications WHERE ${empCol} = ? AND is_read = 0`,
      [employeeId]
    );
    
    const unreadCount = unreadCountResult[0]?.count || 0;

    res.json({
      notifications: notifications,
      unreadCount: unreadCount
    });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Mark Notification as Read
router.put('/notifications/:id/read', authenticateEmployee, async (req, res) => {
  try {
    const { id } = req.params;
    const employeeId = req.employee.id;

    // Detect employee_id column
    const dbName = require('../config').DB_CONFIG.database;
    const empIdCol = await db.query(
      `SELECT column_name FROM information_schema.columns 
       WHERE table_schema = ? AND table_name = 'notifications' 
       AND column_name IN ('employee_id','enroll_id','person_id','employeeid') LIMIT 1`,
      [dbName]
    );
    const empCol = empIdCol.length > 0 ? empIdCol[0].column_name : 'employee_id';

    const result = await db.query(
      `UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = ? AND ${empCol} = ?`,
      [id, employeeId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Record Employee Access (for biometric/facial/barcode tracking)
router.post('/access', authenticateEmployee, async (req, res) => {
  try {
    const { access_type, device_name, device_id } = req.body;
    const employeeId = req.employee.id;

    // Get employee details
    const employee = await db.query(`
      SELECT e.name, d.departmentname, r.rolename
      FROM employees e
      LEFT JOIN departments d ON e.department_id = d.id
      LEFT JOIN roles r ON e.role_id = r.id
      WHERE e.employeeid = ?
    `, [employeeId]);

    if (!employee.length) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const emp = employee[0];

    // Record access
    await db.insert('employee_access', {
      employee_id: employeeId,
      employeeName: emp.name,
      department: emp.departmentname,
      role: emp.rolename,
      access_type,
      device_name,
      device_id
    });

    res.json({ message: 'Access recorded successfully' });
  } catch (error) {
    console.error('Record access error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Clock In/Out (Record Attendance)
router.post('/clockin', authenticateEmployee, async (req, res) => {
  try {
    const { device_accessed, access_type = 'manual' } = req.body;
    const employeeId = req.employee.id;
    const today = new Date().toISOString().split('T')[0];
    const currentTime = new Date().toTimeString().split(' ')[0];

    // Check if already clocked in today
    const existingAttendance = await db.findOne('employee_attendance', {
      employee_id: employeeId,
      date: today
    });

    if (existingAttendance) {
      return res.status(409).json({ error: 'Already clocked in today' });
    }

    // Get employee name
    const employee = await db.findOne('employees', { employeeid: employeeId });
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Determine if late (assuming 9:00 AM is the standard time)
    const standardTime = '09:00:00';
    const timeStatus = currentTime > standardTime ? 'late' : 'on_time';

    // Record attendance
    await db.insert('employee_attendance', {
      employee_id: employeeId,
      employeename: employee.name,
      attendance_status: 'present',
      device_accessed,
      time_status: timeStatus,
      check_in_time: currentTime,
      date: today
    });

    res.json({ 
      message: 'Clocked in successfully',
      time_status: timeStatus,
      check_in_time: currentTime
    });

  } catch (error) {
    console.error('Clock in error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Clock Out
router.post('/clockout', authenticateEmployee, async (req, res) => {
  try {
    const employeeId = req.employee.id;
    const today = new Date().toISOString().split('T')[0];
    const currentTime = new Date().toTimeString().split(' ')[0];

    // Find today's attendance record
    const attendance = await db.findOne('employee_attendance', {
      employee_id: employeeId,
      date: today
    });

    if (!attendance) {
      return res.status(404).json({ error: 'No clock-in record found for today' });
    }

    if (attendance.check_out_time) {
      return res.status(409).json({ error: 'Already clocked out today' });
    }

    // Update with clock out time
    await db.update('employee_attendance', 
      { check_out_time: currentTime }, 
      { sno: attendance.sno }
    );

    res.json({ 
      message: 'Clocked out successfully',
      check_out_time: currentTime
    });

  } catch (error) {
    console.error('Clock out error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get Notifications for Employee
router.get('/notifications', authenticateEmployee, async (req, res) => {
  try {
    const employeeId = req.employee.id;
    const { limit = 50, unreadOnly = false } = req.query;

    let query = `
      SELECT * FROM notifications 
      WHERE employee_id = ?
      ${unreadOnly === 'true' ? 'AND is_read = 0' : ''}
      ORDER BY created_at DESC
      LIMIT ?
    `;

    const notifications = await db.query(query, [employeeId, parseInt(limit)]);

    // Get unread count
    const unreadCount = await db.query(
      'SELECT COUNT(*) as count FROM notifications WHERE employee_id = ? AND is_read = 0',
      [employeeId]
    );

    res.json({
      notifications,
      unreadCount: unreadCount[0]?.count || 0
    });

  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Mark Notification as Read
router.put('/notifications/:id/read', authenticateEmployee, async (req, res) => {
  try {
    const { id } = req.params;
    const employeeId = req.employee.id;

    // Verify notification belongs to this employee
    const notification = await db.query(
      'SELECT * FROM notifications WHERE id = ? AND employee_id = ?',
      [id, employeeId]
    );

    if (notification.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    // Mark as read
    await db.query(
      'UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = ?',
      [id]
    );

    res.json({ message: 'Notification marked as read' });

  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;