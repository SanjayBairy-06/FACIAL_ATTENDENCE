const express = require('express');
const { db } = require('../database');
const { authenticateEmployee, authenticateAdmin, authenticateManager, authenticateManagerOrAdmin } = require('../auth');
const { sendEmail } = require('../utils/emailService');

const router = express.Router();

// Test email endpoint
router.post('/test-email', authenticateAdmin, async (req, res) => {
  try {
    const { email } = req.body;
    
    console.log('📧 Testing email to:', email);
    
    await sendEmail({
      to: email || 'sanjaybairy2001@gmail.com',
      subject: 'Test Email - Leave System',
      html: `
        <h2>Test Email</h2>
        <p>This is a test email from the Leave Management System.</p>
        <p>If you received this, the email system is working correctly!</p>
        <p>Time: ${new Date().toISOString()}</p>
      `
    });
    
    res.json({ success: true, message: 'Test email sent successfully!' });
  } catch (error) {
    console.error('❌ Test email failed:', error);
    res.status(500).json({ error: error.message });
  }
});

// Employee: Submit leave request
router.post('/request', authenticateEmployee, async (req, res) => {
  try {
    const employeeId = req.employee.id; // This is employee_id like 'EMP01'
    const { leave_type, start_date, end_date, reason } = req.body;

    // Validate dates
    if (new Date(start_date) > new Date(end_date)) {
      return res.status(400).json({ error: 'End date must be after start date' });
    }

    // Get employee details
    const employee = await db.query(
      `SELECT e.employee_id, p.name, e.department, e.email 
       FROM employees e 
       LEFT JOIN person p ON e.person_id = p.id 
       WHERE e.employee_id = ? LIMIT 1`,
      [employeeId]
    );

    if (employee.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const emp = employee[0];

    // Insert leave request
    await db.query(
      `INSERT INTO leave_requests 
       (employee_id, employee_name, department, leave_type, start_date, end_date, reason, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
      [emp.employee_id, emp.name, emp.department, leave_type, start_date, end_date, reason]
    );

    // Send notification to managers and admins
    try {
      // Notify managers
      await db.query(
        `INSERT INTO notifications (employee_id, message, type, is_read) 
         SELECT employee_id, ?, 'leave_request', 0 
         FROM employees WHERE role = 'Manager'`,
        [`Leave request from ${emp.name} for ${leave_type} leave from ${start_date} to ${end_date}`]
      );

      // Notify admins
      await db.query(
        `INSERT INTO notifications (employee_id, message, type, is_read)
         VALUES ('admin', ?, 'leave_request', 0)`,
        [`Leave request from ${emp.name} for ${leave_type} leave from ${start_date} to ${end_date}`]
      );

      // Send email to admins
      const admins = await db.query('SELECT email FROM admins WHERE email IS NOT NULL');
      for (const admin of admins) {
        if (admin.email) {
          await sendEmail({
            to: admin.email,
            subject: 'New Leave Request',
            html: `
              <h2>New Leave Request</h2>
              <p><strong>Employee:</strong> ${emp.name}</p>
              <p><strong>Department:</strong> ${emp.department}</p>
              <p><strong>Leave Type:</strong> ${leave_type}</p>
              <p><strong>From:</strong> ${start_date}</p>
              <p><strong>To:</strong> ${end_date}</p>
              <p><strong>Reason:</strong> ${reason}</p>
            `
          }).catch(err => console.error('Email send failed:', err));
        }
      }
    } catch (notifErr) {
      console.error('Notification error:', notifErr);
    }

    res.json({ 
      success: true, 
      message: 'Leave request submitted successfully' 
    });
  } catch (error) {
    console.error('Leave request error:', error);
    res.status(500).json({ error: 'Failed to submit leave request' });
  }
});

// Employee: Get own leave requests
router.get('/my-requests', authenticateEmployee, async (req, res) => {
  try {
    const employeeId = req.employee.id;

    const requests = await db.query(
      `SELECT * FROM leave_requests 
       WHERE employee_id = ? 
       ORDER BY applied_at DESC`,
      [employeeId]
    );

    res.json({ leaveRequests: requests });
  } catch (error) {
    console.error('Get leave requests error:', error);
    res.status(500).json({ error: 'Failed to fetch leave requests' });
  }
});

// Manager/Admin: Get all pending leave requests
router.get('/pending', authenticateManagerOrAdmin, async (req, res) => {
  try {
    const isManager = req.manager ? true : false;
    
    let query;
    let params = [];
    
    if (isManager && req.manager.department) {
      // Manager: show only their department
      query = `SELECT * FROM leave_requests 
               WHERE status = 'PENDING' 
               AND department = ? 
               ORDER BY applied_at DESC`;
      params = [req.manager.department];
    } else {
      // Admin: show all pending
      query = `SELECT * FROM leave_requests 
               WHERE status = 'PENDING' 
               ORDER BY applied_at DESC`;
    }
    
    const requests = await db.query(query, params);
    res.json({ leaveRequests: requests });
  } catch (error) {
    console.error('Get pending requests error:', error);
    res.status(500).json({ error: 'Failed to fetch pending requests' });
  }
});

// Admin: Get all leave requests
router.get('/all', authenticateManagerOrAdmin, async (req, res) => {
  try {
    const { status } = req.query;
    
    let query = 'SELECT * FROM leave_requests';
    const params = [];
    
    if (status) {
      query += ' WHERE status = ?';
      params.push(status);
    }
    
    query += ' ORDER BY applied_at DESC';
    
    const requests = await db.query(query, params);
    res.json({ leaveRequests: requests });
  } catch (error) {
    console.error('Get all requests error:', error);
    res.status(500).json({ error: 'Failed to fetch requests' });
  }
});

// Manager: Approve/Reject leave request
router.put('/manager/action/:id', authenticateManager, async (req, res) => {
  try {
    const { id } = req.params;
    const { action, comment } = req.body; // action: 'approve' or 'reject'

    // Get leave request
    const request = await db.query('SELECT * FROM leave_requests WHERE id = ?', [id]);
    if (request.length === 0) {
      return res.status(404).json({ error: 'Leave request not found' });
    }

    const leaveReq = request[0];
    const newStatus = action === 'approve' ? 'MANAGER_APPROVED' : 'REJECTED';

    // Update status
    await db.query(
      'UPDATE leave_requests SET status = ?, manager_comment = ? WHERE id = ?',
      [newStatus, comment, id]
    );

    // Notify employee - wrapped in try-catch
    try {
      await db.query(
        `INSERT INTO notifications (employee_id, message, type, is_read) 
         VALUES (?, ?, 'leave_response', 0)`,
        [leaveReq.employee_id, `Your leave request has been ${action === 'approve' ? 'approved by manager' : 'rejected'}`]
      );
    } catch (notifErr) {
      console.error('Failed to create notification:', notifErr);
    }

    // Send email to employee - wrapped in try-catch
    try {
      const emp = await db.query('SELECT email FROM employees WHERE employee_id = ?', [leaveReq.employee_id]);
      if (emp.length > 0 && emp[0].email) {
        await sendEmail({
          to: emp[0].email,
          subject: `Leave Request ${action === 'approve' ? 'Approved' : 'Rejected'}`,
          html: `
            <h2>Leave Request ${action === 'approve' ? 'Approved by Manager' : 'Rejected'}</h2>
            <p><strong>Leave Type:</strong> ${leaveReq.leave_type}</p>
            <p><strong>From:</strong> ${leaveReq.start_date}</p>
            <p><strong>To:</strong> ${leaveReq.end_date}</p>
            ${comment ? `<p><strong>Comment:</strong> ${comment}</p>` : ''}
          `
        }).catch(err => console.error('Email send failed:', err));
      }
    } catch (emailErr) {
      console.error('Failed to send email:', emailErr);
    }

    res.json({ success: true, message: `Leave request ${action}d successfully` });
  } catch (error) {
    console.error('Manager action error:', error);
    res.status(500).json({ error: 'Failed to process request' });
  }
});

// Admin: Approve/Reject leave request
router.put('/admin/action/:id', authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { action, comment } = req.body; // action: 'approve' or 'reject'

    // Get leave request
    const request = await db.query('SELECT * FROM leave_requests WHERE id = ?', [id]);
    if (request.length === 0) {
      return res.status(404).json({ error: 'Leave request not found' });
    }

    const leaveReq = request[0];
    const newStatus = action === 'approve' ? 'ADMIN_APPROVED' : 'REJECTED';

    // Update status
    await db.query(
      'UPDATE leave_requests SET status = ?, admin_comment = ? WHERE id = ?',
      [newStatus, comment, id]
    );

    // If approved, create leave entries in attendance_summary
    if (action === 'approve') {
      try {
        // Get employee name
        const empInfo = await db.query(
          `SELECT p.name FROM employees e 
           LEFT JOIN person p ON e.person_id = p.id 
           WHERE e.employee_id = ? LIMIT 1`,
          [leaveReq.employee_id]
        );
        const employeeName = empInfo.length > 0 && empInfo[0].name ? empInfo[0].name : '';
        
        // Parse dates properly (use DATE only, not datetime)
        const startDate = new Date(leaveReq.start_date);
        const endDate = new Date(leaveReq.end_date);
        
        // Adjust for timezone - set to noon to avoid timezone issues
        startDate.setHours(12, 0, 0, 0);
        endDate.setHours(12, 0, 0, 0);
        
        for (let date = new Date(startDate); date <= endDate; date.setDate(date.getDate() + 1)) {
          const dateStr = date.toISOString().split('T')[0];
          
          // Check if record already exists
          const existing = await db.query(
            'SELECT id FROM attendance_summary WHERE employee_id = ? AND DATE(date) = ?',
            [leaveReq.employee_id, dateStr]
          );

          if (existing.length === 0) {
            await db.query(
              `INSERT INTO attendance_summary (employee_id, employee_name, date, status, updated_at) 
               VALUES (?, ?, ?, 'Leave', NOW())`,
              [leaveReq.employee_id, employeeName, dateStr]
            );
          } else {
            await db.query(
              'UPDATE attendance_summary SET status = "Leave", employee_name = ? WHERE id = ?',
              [employeeName, existing[0].id]
            );
          }
        }
      } catch (attendanceErr) {
        console.error('Failed to update attendance records:', attendanceErr);
        // Don't fail the request if attendance update fails
      }
    }

    // Notify employee - wrapped in try-catch
    try {
      await db.query(
        `INSERT INTO notifications (employee_id, message, type, is_read) 
         VALUES (?, ?, 'leave_response', 0)`,
        [leaveReq.employee_id, `Your leave request has been ${action === 'approve' ? 'approved by admin' : 'rejected'}`]
      );
    } catch (notifErr) {
      console.error('Failed to create notification:', notifErr);
    }

    // Send email to employee - wrapped in try-catch
    try {
      console.log('🔍 Attempting to send email for leave request:', leaveReq.employee_id);
      
      // Simplified query - get directly from employees table
      const emp = await db.query(
        'SELECT email, employee_id FROM employees WHERE employee_id = ?', 
        [leaveReq.employee_id]
      );
      
      console.log('📊 Employee query result:', emp);
      
      if (emp.length > 0 && emp[0].email) {
        const employeeName = leaveReq.employee_name || emp[0].employee_id;
        const statusColor = action === 'approve' ? '#10b981' : '#ef4444';
        const statusText = action === 'approve' ? 'APPROVED' : 'REJECTED';
        
        console.log('📧 Sending email to:', emp[0].email, 'Employee:', employeeName);
        
        const emailResult = await sendEmail({
          to: emp[0].email,
          subject: `Leave Request ${action === 'approve' ? 'Approved ✅' : 'Rejected ❌'} - Action Required`,
          html: `
            <!DOCTYPE html>
            <html>
            <head>
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                .content { background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none; }
                .status-badge { display: inline-block; padding: 10px 20px; background: ${statusColor}; color: white; border-radius: 20px; font-weight: bold; margin: 20px 0; }
                .details { background: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0; }
                .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
                .detail-row:last-child { border-bottom: none; }
                .label { font-weight: bold; color: #6b7280; }
                .value { color: #1f2937; }
                .comment-box { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0; border-radius: 4px; }
                .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 14px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1 style="margin: 0; font-size: 28px;">Leave Request Update</h1>
                  <p style="margin: 10px 0 0 0; opacity: 0.9;">Admin Decision Notification</p>
                </div>
                <div class="content">
                  <p>Dear ${employeeName},</p>
                  
                  <p>Your leave request has been reviewed by the admin team.</p>
                  
                  <div style="text-align: center;">
                    <span class="status-badge">${statusText}</span>
                  </div>
                  
                  <div class="details">
                    <h3 style="margin-top: 0; color: #374151;">Leave Request Details</h3>
                    <div class="detail-row">
                      <span class="label">Leave Type:</span>
                      <span class="value">${leaveReq.leave_type}</span>
                    </div>
                    <div class="detail-row">
                      <span class="label">Start Date:</span>
                      <span class="value">${new Date(leaveReq.start_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                    </div>
                    <div class="detail-row">
                      <span class="label">End Date:</span>
                      <span class="value">${new Date(leaveReq.end_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                    </div>
                    <div class="detail-row">
                      <span class="label">Duration:</span>
                      <span class="value">${Math.ceil((new Date(leaveReq.end_date) - new Date(leaveReq.start_date)) / (1000 * 60 * 60 * 24)) + 1} day(s)</span>
                    </div>
                    ${leaveReq.reason ? `
                    <div class="detail-row">
                      <span class="label">Your Reason:</span>
                      <span class="value">${leaveReq.reason}</span>
                    </div>
                    ` : ''}
                  </div>
                  
                  ${comment ? `
                  <div class="comment-box">
                    <strong style="color: #92400e;">📝 Admin Comment:</strong>
                    <p style="margin: 10px 0 0 0; color: #78350f;">${comment}</p>
                  </div>
                  ` : ''}
                  
                  ${action === 'approve' ? `
                  <p style="background: #d1fae5; padding: 15px; border-radius: 8px; color: #065f46;">
                    ✅ <strong>Your leave has been approved!</strong> Please ensure to mark your calendar and inform your team members about your absence.
                  </p>
                  ` : `
                  <p style="background: #fee2e2; padding: 15px; border-radius: 8px; color: #991b1b;">
                    ❌ <strong>Your leave request has been rejected.</strong> ${comment ? 'Please review the admin comment above.' : 'Please contact HR or your manager for more information.'}
                  </p>
                  `}
                  
                  <p>If you have any questions, please contact your HR department or system administrator.</p>
                  
                  <div class="footer">
                    <p style="margin: 0;">This is an automated notification from the Attendance Management System.</p>
                    <p style="margin: 5px 0 0 0;">Please do not reply to this email.</p>
                  </div>
                </div>
              </div>
            </body>
            </html>
          `
        });
        
        console.log('✅ Email sent successfully to:', emp[0].email);
        console.log('📧 Email result:', emailResult);
      } else {
        console.log('⚠️ No email found for employee:', leaveReq.employee_id);
        console.log('📊 Employee data:', emp);
      }
    } catch (emailErr) {
      console.error('❌ Failed to send email:', emailErr.message);
      console.error('📊 Full error:', emailErr);
      console.error('📊 Stack trace:', emailErr.stack);
    }

    res.json({ success: true, message: `Leave request ${action}d successfully` });
  } catch (error) {
    console.error('Admin action error:', error);
    res.status(500).json({ error: 'Failed to process request' });
  }
});

module.exports = router;
