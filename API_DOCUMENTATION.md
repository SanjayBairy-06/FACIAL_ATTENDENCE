# Facial Recognition Employee Management System - Complete API Documentation

## 📋 Table of Contents
1. [Overview](#overview)
2. [Base URL & Setup](#base-url--setup)
3. [Authentication](#authentication)
4. [Admin APIs](#admin-apis)
5. [Employee APIs](#employee-apis)
6. [Manager APIs](#manager-apis)
7. [Attendance APIs](#attendance-apis)
8. [Leave Management APIs](#leave-management-apis)
9. [Face Recognition APIs](#face-recognition-apis)
10. [PHP Proxy APIs](#php-proxy-apis)
11. [System APIs](#system-apis)
12. [Response Codes](#response-codes)
13. [Error Handling](#error-handling)

---

## Overview

This is a comprehensive facial recognition-based employee management system with real-time attendance tracking, leave management, and administrative controls.

**Technology Stack:**
- Backend: Node.js + Express
- Database: MySQL (realtime database)
- Authentication: JWT (JSON Web Tokens)
- File Upload: Multer
- Real-time Sync: Periodic background jobs

**Key Features:**
- ✅ Face recognition attendance
- ✅ Real-time attendance tracking
- ✅ Leave management with approval workflow
- ✅ Multi-level user roles (Admin, Manager, Employee)
- ✅ Notification system with file attachments
- ✅ Department & shift management
- ✅ Attendance reports and analytics

---

## Base URL & Setup

### Development
```
http://localhost:5000/api
```

### Production
```
https://your-domain.com/api
```

### Environment Configuration
Create a `.env` file in the backend directory:
```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=realtime
JWT_SECRET=your_jwt_secret_key
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password
```

---

## Authentication

All APIs (except login and public endpoints) require JWT authentication.

### How Authentication Works

1. **User logs in** → Receives JWT token
2. **Include token** in Authorization header for subsequent requests
3. **Token expires** after 24 hours (configurable)
4. **Automatic logout** if token is invalid/expired

### Login Endpoints

#### 1. Admin Login
**POST** `/auth/admin/login`

**Request Body:**
```json
{
  "email": "admin@example.com",
  "password": "admin123"
}
```

**Response:**
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "email": "admin@example.com",
    "name": "Admin User",
    "role": "admin"
  }
}
```

**How It Works:**
1. System checks if email exists in `employees` table
2. Verifies password hash using bcrypt
3. Checks if user has admin role
4. Generates JWT token with user info
5. Returns token + user details

---

#### 2. Manager Login
**POST** `/auth/manager/login`

**Request Body:**
```json
{
  "email": "manager@example.com",
  "password": "manager123"
}
```

**Response:** Same as admin login with role = "manager"

---

#### 3. Employee Login
**POST** `/auth/employee/login`

**Request Body:**
```json
{
  "email": "employee@example.com",
  "password": "emp123"
}
```

**Response:** Same structure with role = "employee"

---

#### 4. Change Password
**POST** `/auth/employee/change-password`

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "currentPassword": "oldpass123",
  "newPassword": "newpass456"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Password changed successfully"
}
```

**How It Works:**
1. Verifies current password
2. Hashes new password with bcrypt
3. Updates password in database
4. Returns success message

---

## Admin APIs

Admin APIs require `role: "admin"` in JWT token.

### Dashboard & Statistics

#### 1. Get Dashboard Stats
**GET** `/admin/dashboard/stats`

**Headers:**
```
Authorization: Bearer <admin_token>
```

**Response:**
```json
{
  "success": true,
  "totalEmployees": 100,
  "presentToday": 85,
  "absentToday": 10,
  "lateToday": 5,
  "leave": 2,
  "contactsByStatus": {
    "active": 95,
    "pending": 3,
    "inactive": 2
  },
  "recentAttendance": [
    {
      "date": "2026-01-02",
      "present": 85,
      "absent": 10,
      "halfday": 3,
      "leave": 2
    }
  ]
}
```

**How It Works:**
1. Queries today's attendance from `attendance_summary` table
2. Counts employees by status from `employees` table
3. Fetches recent 7 days attendance data
4. Aggregates all statistics
5. Returns combined dashboard data

---

### Employee Management

#### 2. Get All Employees
**GET** `/admin/employees`

**Query Parameters:**
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 50)
- `department`: Filter by department
- `status`: active, pending, inactive

**Response:**
```json
{
  "success": true,
  "employees": [
    {
      "id": 1,
      "employee_id": "EMP001",
      "person_id": 147288,
      "name": "John Doe",
      "email": "john@example.com",
      "mobile_number": "9876543210",
      "department": "IT",
      "role": "Developer",
      "shift": "General Shift",
      "status": "active",
      "created_at": "2026-01-01T00:00:00.000Z"
    }
  ],
  "pagination": {
    "total": 100,
    "page": 1,
    "limit": 50,
    "pages": 2
  }
}
```

**How It Works:**
1. Joins `employees`, `person`, `departments`, `roles`, `shifts` tables
2. Applies filters (department, status)
3. Implements pagination
4. Returns employee list with full details

---

#### 3. Get Employee by ID
**GET** `/admin/employee-by-id/:employeeId`

**Example:** `/admin/employee-by-id/EMP001`

**Response:**
```json
{
  "success": true,
  "employee": {
    "employee_id": "EMP001",
    "person_id": 147288,
    "name": "John Doe",
    "email": "john@example.com",
    "mobile_number": "9876543210",
    "department_id": 2,
    "department": "IT",
    "role_id": 3,
    "role": "Developer",
    "shift_id": 1,
    "shift": "General Shift",
    "status": "active"
  }
}
```

---

#### 4. Create Employee
**POST** `/admin/employees`

**Request Body:**
```json
{
  "employee_id": "EMP001",
  "person_id": 147288,
  "email": "john@example.com",
  "mobile_number": "9876543210",
  "password": "temp123",
  "department_id": 2,
  "role_id": 3,
  "shift_id": 1,
  "send_email": true
}
```

**Response:**
```json
{
  "success": true,
  "message": "Employee created successfully",
  "employee_id": "EMP001",
  "emailSent": true
}
```

**How It Works:**
1. Validates required fields
2. Checks if employee_id/email already exists
3. Hashes password using bcrypt
4. Inserts into `employees` table
5. Sends welcome email with credentials (if send_email=true)
6. Returns success with employee ID

---

#### 5. Update Employee
**PUT** `/admin/employees/:id`

**Request Body:**
```json
{
  "email": "newemail@example.com",
  "mobile_number": "9876543211",
  "department_id": 3,
  "role_id": 4,
  "shift_id": 2,
  "status": "active"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Employee updated successfully"
}
```

---

#### 6. Delete Employee
**DELETE** `/admin/employees/:id`

**Response:**
```json
{
  "success": true,
  "message": "Employee deleted successfully"
}
```

**How It Works:**
1. Checks if employee exists
2. Soft delete (sets status='inactive') OR hard delete
3. Returns success message

---

### Pending Approvals

#### 7. Get Pending Persons
**GET** `/admin/pending-persons`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 147288,
      "name": "Sanjay",
      "local_id": 4,
      "face_id": 4,
      "status": 0,
      "created_at": "2026-01-02T10:00:00.000Z"
    }
  ]
}
```

**How It Works:**
1. Queries `person` table for status=0 (pending)
2. Checks if person is NOT already in employees table
3. Returns list of pending face registrations
4. Admin can approve these to create employee accounts

---

#### 8. Approve Person
**POST** `/admin/approve-person/:personId`

**Example:** `/admin/approve-person/147288`

**Request Body:**
```json
{
  "email": "sanjay@example.com",
  "employee_id": "EMP006",
  "mobile_number": "9876543210",
  "department_id": 2,
  "role_id": 3,
  "shift_id": 1,
  "password": "temp123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Person approved successfully",
  "employee_id": "EMP006",
  "emailSent": true,
  "emailMessage": "Welcome email sent to sanjay@example.com"
}
```

**How It Works:**
1. Validates person exists and is pending
2. Creates employee record with provided details
3. Updates person status to approved (status=1)
4. Generates and hashes password
5. Sends welcome email with login credentials
6. Returns success with employee details

---

### Department Management

#### 9. Get All Departments
**GET** `/admin/departments`

**Response:**
```json
{
  "success": true,
  "departments": [
    {
      "id": 1,
      "departmentname": "IT Department",
      "created_at": "2026-01-01T00:00:00.000Z"
    },
    {
      "id": 2,
      "departmentname": "HR Department",
      "created_at": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

---

#### 10. Create Department
**POST** `/admin/departments`

**Request Body:**
```json
{
  "departmentname": "Finance Department"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Department created successfully",
  "department_id": 3
}
```

---

#### 11. Update Department
**PUT** `/admin/departments/:id`

**Request Body:**
```json
{
  "departmentname": "Updated Department Name"
}
```

---

#### 12. Delete Department
**DELETE** `/admin/departments/:id`

**Response:**
```json
{
  "success": true,
  "message": "Department deleted successfully"
}
```

**Note:** Cannot delete department if employees are assigned to it.

---

### Role Management

#### 13. Get All Roles
**GET** `/admin/roles`

**Response:**
```json
{
  "success": true,
  "roles": [
    {
      "id": 1,
      "rolename": "Manager",
      "created_at": "2026-01-01T00:00:00.000Z"
    },
    {
      "id": 2,
      "rolename": "Developer",
      "created_at": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

---

#### 14. Create Role
**POST** `/admin/roles`

**Request Body:**
```json
{
  "rolename": "Senior Developer"
}
```

---

#### 15. Update Role
**PUT** `/admin/roles/:id`

---

#### 16. Delete Role
**DELETE** `/admin/roles/:id`

---

### Shift Management

#### 17. Get All Shifts
**GET** `/admin/shifts`

**Response:**
```json
{
  "success": true,
  "shifts": [
    {
      "id": 1,
      "name": "General Shift",
      "code": "GEN",
      "start_time": "09:00:00",
      "end_time": "18:00:00",
      "lunch_start_time": "12:30:00",
      "lunch_end_time": "13:00:00",
      "grace_period": 15
    }
  ]
}
```

**How It Works:**
1. Queries `shifts` table
2. Returns all defined shifts
3. Used for assigning shifts to employees
4. Attendance system uses shift times to calculate late arrivals

---

#### 18. Create Shift
**POST** `/admin/shifts`

**Request Body:**
```json
{
  "name": "Night Shift",
  "code": "NIGHT",
  "start_time": "22:00:00",
  "end_time": "06:00:00",
  "lunch_start_time": "02:00:00",
  "lunch_end_time": "02:30:00",
  "grace_period": 15
}
```

**Response:**
```json
{
  "success": true,
  "message": "Shift created successfully",
  "shift_id": 2
}
```

---

#### 19. Update Shift
**PUT** `/admin/shifts/:id`

---

#### 20. Delete Shift
**DELETE** `/admin/shifts/:id`

---

### Attendance Reports

#### 21. Get Attendance Report
**GET** `/admin/attendance-report`

**Query Parameters:**
- `startDate`: YYYY-MM-DD (required)
- `endDate`: YYYY-MM-DD (required)
- `employee_id`: Filter by specific employee (optional)
- `department_id`: Filter by department (optional)
- `status`: Present, Absent, Late, Leave (optional)

**Example:** `/admin/attendance-report?startDate=2026-01-01&endDate=2026-01-31&department_id=2`

**Response:**
```json
{
  "success": true,
  "attendance": [
    {
      "date": "2026-01-02",
      "employee_id": "EMP001",
      "name": "John Doe",
      "department": "IT",
      "status": "Present",
      "clock_in": "09:00:00",
      "clock_out": "18:00:00",
      "total_hours": "09:00:00",
      "late": false,
      "late_duration": null
    },
    {
      "date": "2026-01-02",
      "employee_id": "EMP002",
      "name": "Jane Smith",
      "department": "IT",
      "status": "Late",
      "clock_in": "09:45:00",
      "clock_out": "18:00:00",
      "total_hours": "08:15:00",
      "late": true,
      "late_duration": "00:45:00"
    }
  ],
  "summary": {
    "total_records": 100,
    "present": 85,
    "absent": 10,
    "late": 5,
    "leave": 2,
    "avg_attendance_rate": 87.5
  }
}
```

**How It Works:**
1. Joins `attendance_summary` with `employees` and `person` tables
2. Filters by date range, employee, department, status
3. Calculates total hours worked
4. Identifies late arrivals based on shift times
5. Aggregates summary statistics
6. Returns detailed attendance records + summary

---

#### 22. Download Attendance Report
**GET** `/admin/attendance-report/download`

**Query Parameters:** Same as Get Attendance Report

**Response:** CSV or Excel file download

**Content-Type:** `application/vnd.ms-excel` or `text/csv`

---

### Leave Management

#### 23. Get Leave Requests
**GET** `/admin/leave-requests`

**Query Parameters:**
- `status`: pending, approved, rejected, all (default: all)
- `employee_id`: Filter by employee
- `startDate`: Filter by leave start date
- `endDate`: Filter by leave end date

**Response:**
```json
{
  "success": true,
  "leaveRequests": [
    {
      "id": 1,
      "employee_id": "EMP001",
      "employee_name": "John Doe",
      "leave_type": "Sick Leave",
      "from_date": "2026-01-10",
      "to_date": "2026-01-12",
      "total_days": 3,
      "reason": "Medical appointment",
      "status": "pending",
      "applied_date": "2026-01-05T10:00:00.000Z",
      "manager_status": null,
      "admin_status": null
    }
  ]
}
```

---

#### 24. Approve Leave (Admin)
**PUT** `/admin/leave-requests/:id/approve`

**Response:**
```json
{
  "success": true,
  "message": "Leave request approved successfully"
}
```

**How It Works:**
1. Updates leave status to "approved"
2. Records admin approval timestamp
3. Sends notification to employee
4. Marks those dates as "Leave" in attendance
5. Returns success message

---

#### 25. Reject Leave (Admin)
**PUT** `/admin/leave-requests/:id/reject`

**Request Body:**
```json
{
  "rejection_reason": "Insufficient leave balance"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Leave request rejected"
}
```

**How It Works:**
1. Updates status to "rejected"
2. Stores rejection reason
3. Sends notification to employee with reason
4. Returns success

---

### Holiday Management

#### 26. Get All Holidays
**GET** `/admin/holidays`

**Response:**
```json
{
  "success": true,
  "holidays": [
    {
      "id": 1,
      "date_from": "2026-01-26",
      "date_to": "2026-01-26",
      "description": "Republic Day",
      "created_at": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

---

#### 27. Add Holiday
**POST** `/admin/holidays`

**Request Body:**
```json
{
  "date_from": "2026-08-15",
  "date_to": "2026-08-15",
  "description": "Independence Day"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Holiday added successfully",
  "holiday_id": 2
}
```

**How It Works:**
1. Validates date format
2. Checks for overlapping holidays
3. Inserts into `holidays` table
4. Attendance system automatically marks these dates as holidays
5. Returns success

---

#### 28. Delete Holiday
**DELETE** `/admin/holidays/:id`

---

### Notification System

#### 29. Send Notification
**POST** `/admin/notifications/send`

**Content-Type:** `multipart/form-data`

**Form Fields:**
- `subject`: Notification subject (required)
- `message`: Notification message (required)
- `signature`: Email signature (optional)
- `urlLink`: Link URL (optional)
- `departments`: JSON array of department IDs (optional)
- `roles`: JSON array of role IDs (optional)
- `employeeId`: Single employee ID (optional)
- `images`: Image files (max 5, up to 10MB each)
- `video`: Video file (max 1, up to 10MB)
- `audio`: Audio file (max 1, up to 10MB)
- `document`: Document file (max 1, up to 10MB)

**Example Request (JavaScript):**
```javascript
const formData = new FormData();
formData.append('subject', 'Important Update');
formData.append('message', 'Please read the attached document');
formData.append('departments', JSON.stringify([1, 2]));
formData.append('document', fileInput.files[0]);

fetch('/api/admin/notifications/send', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ' + token
  },
  body: formData
});
```

**Response:**
```json
{
  "success": true,
  "message": "Notifications sent successfully",
  "count": 25,
  "recipients": [
    {
      "employee_id": "EMP001",
      "email": "john@example.com"
    }
  ]
}
```

**How It Works:**
1. Accepts multipart form data with files
2. Validates required fields (subject, message)
3. Uploads files to `/uploads/notifications/` directory
4. Determines recipient list:
   - By departments: Gets all employees in selected departments
   - By roles: Gets all employees with selected roles
   - By employee: Sends to specific employee
5. Creates notification record for each recipient
6. Stores file URLs in database (image_urls, video_url, audio_url, document_url)
7. Returns success with recipient count

**File Storage:**
- Files saved as: `notification-{timestamp}-{random}.{ext}`
- Accessible via: `http://localhost:5000/uploads/notifications/filename`

---

#### 30. Get All Notifications (Admin View)
**GET** `/admin/notifications`

**Query Parameters:**
- `page`: Page number
- `limit`: Items per page

**Response:**
```json
{
  "success": true,
  "notifications": [
    {
      "id": 1,
      "subject": "Important Update",
      "message": "Please read...",
      "sent_to_count": 25,
      "created_at": "2026-01-02T10:00:00.000Z"
    }
  ]
}
```

---

### Email Configuration

#### 31. Check Email Config Status
**GET** `/admin/email-config-status`

**Response:**
```json
{
  "configured": true,
  "ready": true,
  "config": {
    "host": "smtp.gmail.com",
    "port": 587,
    "secure": false,
    "from": "noreply@example.com"
  }
}
```

---

#### 32. Test Email
**POST** `/admin/test-email`

**Request Body:**
```json
{
  "to": "test@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Test email sent successfully to test@example.com"
}
```

---

## Employee APIs

Employee APIs require `role: "employee"` in JWT token.

### Profile Management

#### 33. Get Employee Profile
**GET** `/employee/profile`

**Headers:**
```
Authorization: Bearer <employee_token>
```

**Response:**
```json
{
  "success": true,
  "employee": {
    "employee_id": "EMP001",
    "person_id": 147288,
    "name": "John Doe",
    "email": "john@example.com",
    "mobile_number": "9876543210",
    "department": "IT",
    "departmentname": "IT Department",
    "role": "Developer",
    "rolename": "Developer",
    "shift": "General Shift",
    "shift_start": "09:00:00",
    "shift_end": "18:00:00",
    "status": "active"
  }
}
```

**How It Works:**
1. Extracts employee_id from JWT token
2. Joins employees, person, departments, roles, shifts tables
3. Returns complete profile information
4. Used for profile page display

---

#### 34. Update Profile
**PUT** `/employee/profile`

**Request Body:**
```json
{
  "mobile_number": "9876543211",
  "emergency_contact": "9876543212"
}
```

**Note:** Employees can only update limited fields (mobile, emergency contact)

---

### Attendance

#### 35. Get Own Attendance
**GET** `/employee/attendance`

**Query Parameters:**
- `startDate`: YYYY-MM-DD (optional, default: 30 days ago)
- `endDate`: YYYY-MM-DD (optional, default: today)
- `month`: MM (optional, filter by month)
- `year`: YYYY (optional, filter by year)

**Example:** `/employee/attendance?month=01&year=2026`

**Response:**
```json
{
  "success": true,
  "attendance": [
    {
      "id": 1,
      "date": "2026-01-02",
      "day": "Thursday",
      "status": "Present",
      "clock_in": "09:00:00",
      "clock_out": "18:00:00",
      "total_hours": "09:00:00",
      "late": false,
      "late_duration": null,
      "shift": "General Shift"
    },
    {
      "id": 2,
      "date": "2026-01-03",
      "day": "Friday",
      "status": "Late",
      "clock_in": "09:45:00",
      "clock_out": "18:00:00",
      "total_hours": "08:15:00",
      "late": true,
      "late_duration": "00:45:00",
      "shift": "General Shift"
    }
  ],
  "summary": {
    "total_days": 31,
    "present": 25,
    "absent": 3,
    "late": 2,
    "leave": 1,
    "attendance_percentage": 80.6
  }
}
```

**How It Works:**
1. Gets employee_id from JWT
2. Queries attendance_summary for date range
3. Calculates total hours worked
4. Identifies late arrivals
5. Aggregates statistics
6. Returns attendance records + summary

---

### Leave Requests

#### 36. Apply for Leave
**POST** `/employee/leave-request`

**Request Body:**
```json
{
  "leave_type": "Sick Leave",
  "from_date": "2026-01-15",
  "to_date": "2026-01-17",
  "reason": "Medical treatment",
  "total_days": 3
}
```

**Response:**
```json
{
  "success": true,
  "message": "Leave request submitted successfully",
  "leave_request_id": 15
}
```

**How It Works:**
1. Validates employee_id from token
2. Checks if dates are valid (future dates)
3. Calculates total days (excluding weekends/holidays)
4. Checks leave balance
5. Inserts into leave_requests table
6. Sends notification to manager
7. Returns success with request ID

---

#### 37. Get Own Leave Requests
**GET** `/employee/leave-requests`

**Query Parameters:**
- `status`: pending, approved, rejected, all (default: all)
- `year`: Filter by year

**Response:**
```json
{
  "success": true,
  "leaveRequests": [
    {
      "id": 15,
      "leave_type": "Sick Leave",
      "from_date": "2026-01-15",
      "to_date": "2026-01-17",
      "total_days": 3,
      "reason": "Medical treatment",
      "status": "pending",
      "applied_date": "2026-01-10T08:00:00.000Z",
      "manager_status": null,
      "manager_approved_date": null,
      "admin_status": null,
      "admin_approved_date": null,
      "rejection_reason": null
    }
  ],
  "leaveBalance": {
    "sick_leave": 8,
    "casual_leave": 10,
    "earned_leave": 15
  }
}
```

---

#### 38. Cancel Leave Request
**DELETE** `/employee/leave-requests/:id`

**Response:**
```json
{
  "success": true,
  "message": "Leave request cancelled successfully"
}
```

**Note:** Can only cancel pending requests

---

### Notifications

#### 39. Get Notifications
**GET** `/employee/notifications`

**Query Parameters:**
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 20)
- `unread`: true/false (filter unread only)

**Response:**
```json
{
  "success": true,
  "notifications": [
    {
      "id": 1,
      "subject": "Important Update",
      "message": "Please check the new policy document...",
      "notification_type": "note",
      "url_link": "https://example.com/policy",
      "image_urls": [
        "http://localhost:5000/uploads/notifications/notification-123-456.jpg"
      ],
      "video_url": "http://localhost:5000/uploads/notifications/notification-123-457.mp4",
      "audio_url": null,
      "document_url": "http://localhost:5000/uploads/notifications/notification-123-458.pdf",
      "is_read": false,
      "created_at": "2026-01-02T10:00:00.000Z",
      "read_at": null
    }
  ],
  "pagination": {
    "current_page": 1,
    "total_pages": 5,
    "total_notifications": 95,
    "unread_count": 12
  }
}
```

**How It Works:**
1. Gets employee_id from JWT
2. Queries notifications table filtered by employee_id
3. Implements pagination
4. Returns notifications with file URLs
5. Frontend displays images, embeds video/audio, shows document download link

---

#### 40. Mark Notification as Read
**PUT** `/employee/notifications/:id/read`

**Response:**
```json
{
  "success": true,
  "message": "Notification marked as read"
}
```

**How It Works:**
1. Updates is_read = 1
2. Sets read_at timestamp
3. Returns success

---

### Holidays

#### 41. Get Holidays
**GET** `/employee/holidays`

**Query Parameters:**
- `year`: Filter by year (default: current year)

**Response:**
```json
{
  "success": true,
  "holidays": [
    {
      "id": 1,
      "date_from": "2026-01-26",
      "date_to": "2026-01-26",
      "description": "Republic Day",
      "day": "Monday"
    }
  ]
}
```

---

## Manager APIs

Manager APIs require `role: "manager"` in JWT token.

### Dashboard

#### 42. Get Manager Dashboard
**GET** `/manager/dashboard`

**Headers:**
```
Authorization: Bearer <manager_token>
```

**Response:**
```json
{
  "success": true,
  "teamStats": {
    "total_employees": 20,
    "present_today": 18,
    "absent_today": 2,
    "late_today": 3,
    "on_leave": 1
  },
  "pending_leaves": 5,
  "department": "IT Department"
}
```

**How It Works:**
1. Gets manager's department from JWT
2. Counts team members
3. Queries today's attendance for team
4. Counts pending leave requests
5. Returns dashboard statistics

---

### Team Attendance

#### 43. Get Team Attendance
**GET** `/manager/team-attendance`

**Query Parameters:**
- `date`: YYYY-MM-DD (default: today)
- `status`: Present, Absent, Late (optional filter)

**Response:**
```json
{
  "success": true,
  "date": "2026-01-02",
  "attendance": [
    {
      "employee_id": "EMP001",
      "name": "John Doe",
      "status": "Present",
      "clock_in": "09:00:00",
      "clock_out": "18:00:00",
      "late": false,
      "total_hours": "09:00:00"
    },
    {
      "employee_id": "EMP002",
      "name": "Jane Smith",
      "status": "Absent",
      "clock_in": null,
      "clock_out": null,
      "late": false,
      "total_hours": null
    }
  ],
  "summary": {
    "total": 20,
    "present": 18,
    "absent": 2,
    "late": 3,
    "attendance_rate": 90.0
  }
}
```

**How It Works:**
1. Gets manager's department
2. Fetches all employees in that department
3. Gets attendance for specified date
4. Calculates statistics
5. Returns team attendance data

---

### Team Leave Management

#### 44. Get Team Leave Requests
**GET** `/manager/team-leaves`

**Query Parameters:**
- `status`: pending, approved, rejected (default: pending)

**Response:**
```json
{
  "success": true,
  "leaveRequests": [
    {
      "id": 15,
      "employee_id": "EMP001",
      "employee_name": "John Doe",
      "leave_type": "Sick Leave",
      "from_date": "2026-01-15",
      "to_date": "2026-01-17",
      "total_days": 3,
      "reason": "Medical treatment",
      "status": "pending",
      "applied_date": "2026-01-10T08:00:00.000Z"
    }
  ]
}
```

---

#### 45. Approve Leave (Manager)
**PUT** `/manager/leave-requests/:id/approve`

**Response:**
```json
{
  "success": true,
  "message": "Leave request approved successfully"
}
```

**How It Works:**
1. Validates manager has permission (same department)
2. Updates manager_status to "approved"
3. Records manager approval timestamp
4. Sends notification to admin for final approval
5. Notifies employee
6. Returns success

---

#### 46. Reject Leave (Manager)
**PUT** `/manager/leave-requests/:id/reject`

**Request Body:**
```json
{
  "rejection_reason": "Team workload is high"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Leave request rejected"
}
```

---

## Attendance APIs

These APIs handle real-time attendance logging from face recognition devices.

### Attendance Logging

#### 47. Log Attendance (From Device)
**POST** `/attendance/log`

**Request Body:**
```json
{
  "employee_id": "EMP001",
  "face_id": 4,
  "person_id": 147288,
  "timestamp": "2026-01-02T09:00:00",
  "type": "in",
  "device_id": "DEVICE_001",
  "confidence": 0.95
}
```

**Response:**
```json
{
  "success": true,
  "message": "Clock in recorded successfully",
  "attendance": {
    "id": 123,
    "employee_id": "EMP001",
    "date": "2026-01-02",
    "clock_in": "09:00:00",
    "status": "Present"
  }
}
```

**How It Works:**
1. Receives attendance log from device
2. Maps face_id to employee_id
3. Determines if clock-in or clock-out
4. Checks shift times to determine late status
5. Updates/creates attendance record in database
6. Returns success with attendance details

---

#### 48. Clock In (Manual/Web)
**POST** `/attendance/clock-in`

**Headers:**
```
Authorization: Bearer <employee_token>
```

**Request Body:**
```json
{
  "location": "Office",
  "ip_address": "192.168.1.100"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Clocked in successfully",
  "clock_in_time": "09:00:00",
  "status": "Present"
}
```

---

#### 49. Clock Out (Manual/Web)
**POST** `/attendance/clock-out`

**Request Body:**
```json
{
  "location": "Office",
  "ip_address": "192.168.1.100"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Clocked out successfully",
  "clock_out_time": "18:00:00",
  "total_hours": "09:00:00"
}
```

---

#### 50. Get Today's Attendance
**GET** `/attendance/today`

**Headers:**
```
Authorization: Bearer <employee_token>
```

**Response:**
```json
{
  "success": true,
  "attendance": {
    "date": "2026-01-02",
    "status": "Present",
    "clock_in": "09:00:00",
    "clock_out": null,
    "is_late": false,
    "hours_worked": "03:45:00"
  }
}
```

---

## Leave Management APIs

### Leave Balance

#### 51. Get Leave Balance
**GET** `/leaves/balance`

**Headers:**
```
Authorization: Bearer <employee_token>
```

**Response:**
```json
{
  "success": true,
  "employee_id": "EMP001",
  "leave_balance": {
    "sick_leave": {
      "total": 10,
      "used": 2,
      "remaining": 8
    },
    "casual_leave": {
      "total": 12,
      "used": 3,
      "remaining": 9
    },
    "earned_leave": {
      "total": 15,
      "used": 5,
      "remaining": 10
    }
  },
  "year": 2026
}
```

**How It Works:**
1. Gets employee_id from JWT
2. Queries leave_balance table
3. Calculates used leaves from approved requests
4. Returns remaining balance

---

#### 52. Get Leave Types
**GET** `/leaves/types`

**Response:**
```json
{
  "success": true,
  "leave_types": [
    {
      "id": 1,
      "name": "Sick Leave",
      "code": "SL",
      "max_days": 10
    },
    {
      "id": 2,
      "name": "Casual Leave",
      "code": "CL",
      "max_days": 12
    },
    {
      "id": 3,
      "name": "Earned Leave",
      "code": "EL",
      "max_days": 15
    }
  ]
}
```

---

## Face Recognition APIs

### Face Data Management

#### 53. Sync Face Data
**POST** `/faces/sync`

**Request Body:**
```json
{
  "faces": [
    {
      "face_id": 4,
      "person_id": 147288,
      "name": "Sanjay",
      "image_base64": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "message": "Face data synced successfully",
  "synced_count": 1
}
```

**How It Works:**
1. Receives face data from device
2. Decodes base64 image
3. Saves image to `/uploads/faces/`
4. Updates face mapping in database
5. Links face_id to person_id
6. Returns sync status

---

#### 54. Get All Faces
**GET** `/faces`

**Response:**
```json
{
  "success": true,
  "faces": [
    {
      "face_id": 4,
      "person_id": 147288,
      "employee_id": "EMP001",
      "name": "Sanjay",
      "image_url": "/uploads/faces/face_4.jpg",
      "created_at": "2026-01-02T00:00:00.000Z"
    }
  ]
}
```

---

#### 55. Upload Face Image
**POST** `/faces/upload`

**Content-Type:** `multipart/form-data`

**Form Fields:**
- `face_id`: Face ID from device
- `employee_id`: Employee ID
- `image`: Image file

**Response:**
```json
{
  "success": true,
  "message": "Face image uploaded successfully",
  "image_url": "/uploads/faces/face_4.jpg"
}
```

---

#### 56. Delete Face
**DELETE** `/faces/:faceId`

**Response:**
```json
{
  "success": true,
  "message": "Face deleted successfully"
}
```

---

## PHP Proxy APIs

These endpoints proxy requests to the realtime PHP device system to avoid CORS issues.

### Device Communication

#### 57. Get Persons from Device
**GET** `/php/persons`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 147288,
      "name": "Sanjay",
      "local_id": 4,
      "status": 0
    }
  ]
}
```

**How It Works:**
1. Forwards request to PHP device API
2. Returns persons list from device database
3. Used for syncing face registrations

---

#### 58. Get Attendance Records from Device
**GET** `/php/attendance`

**Query Parameters:**
- `startDate`: YYYY-MM-DD
- `endDate`: YYYY-MM-DD

**Response:**
```json
{
  "success": true,
  "attendance": [
    {
      "person_id": 147288,
      "timestamp": "2026-01-02T09:00:00",
      "type": "in"
    }
  ]
}
```

---

#### 59. Enroll Face (Device)
**POST** `/php/enroll`

**Request Body:**
```json
{
  "name": "New Employee",
  "image_base64": "data:image/jpeg;base64,..."
}
```

**Response:**
```json
{
  "success": true,
  "person_id": 147289,
  "face_id": 5,
  "message": "Face enrolled successfully"
}
```

---

## System APIs

### Health & Monitoring

#### 60. Health Check
**GET** `/health`

**Response:**
```json
{
  "status": "OK",
  "message": "Server is running",
  "uptime": 3600,
  "timestamp": "2026-01-02T10:00:00.000Z"
}
```

**Use Case:** Load balancer health checks, monitoring systems

---

#### 61. Test Connection
**GET** `/test`

**Response:**
```json
{
  "message": "Backend is working! Frontend and backend are connected successfully.",
  "timestamp": "2026-01-02T10:00:00.000Z",
  "database": "connected",
  "version": "1.0.0"
}
```

---

#### 62. Test Managers Table
**GET** `/test/managers`

**Response:**
```json
{
  "success": true,
  "count": 5,
  "managers": [
    {
      "id": 1,
      "name": "Manager Name",
      "email": "manager@example.com",
      "department_id": 2,
      "statusflag": "active"
    }
  ]
}
```

---

#### 63. Process Attendance (Manual Trigger)
**GET** `/process-attendance`

**Response:**
```json
{
  "success": true,
  "message": "Attendance batch processing triggered successfully",
  "processed_records": 150
}
```

**How It Works:**
1. Manually triggers attendance processing
2. Syncs face_id mapping
3. Processes pending attendance records
4. Marks absent employees
5. Returns processing status

**Use Case:** Manual sync when automatic sync fails

---

## Response Codes

| Code | Status | Description |
|------|--------|-------------|
| 200 | OK | Request successful |
| 201 | Created | Resource created successfully |
| 400 | Bad Request | Invalid request data |
| 401 | Unauthorized | Missing or invalid token |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource not found |
| 409 | Conflict | Resource already exists |
| 422 | Unprocessable Entity | Validation failed |
| 500 | Internal Server Error | Server error |

---

## Error Handling

### Error Response Format

All errors follow this structure:

```json
{
  "success": false,
  "error": "Error message",
  "message": "User-friendly message",
  "details": {
    "field": "email",
    "issue": "Email already exists"
  }
}
```

### Common Errors

#### 1. Authentication Error (401)
```json
{
  "success": false,
  "error": "Unauthorized",
  "message": "Invalid or expired token"
}
```

**Solution:** Re-login to get new token

---

#### 2. Validation Error (400)
```json
{
  "success": false,
  "error": "Validation failed",
  "message": "Required fields missing",
  "fields": ["email", "password"]
}
```

---

#### 3. Not Found (404)
```json
{
  "success": false,
  "error": "Not found",
  "message": "Employee not found"
}
```

---

#### 4. Duplicate Entry (409)
```json
{
  "success": false,
  "error": "Conflict",
  "message": "Email already exists"
}
```

---

## Background Jobs

The system runs automatic background jobs every 5 minutes:

### 1. Face ID Mapping Sync
- Syncs face_id to employee_id mapping from device
- Updates local mapping table
- Ensures attendance records are correctly attributed

### 2. Attendance Processing
- Processes raw attendance logs from device
- Creates/updates attendance_summary records
- Calculates late arrivals based on shift times

### 3. Mark Absent Employees
- Identifies employees who didn't clock in
- Marks them as absent for ended shifts
- Runs after shift end time + grace period

**Manual Trigger:** Use `/api/process-attendance` to run immediately

---

## Rate Limiting

Currently no rate limiting is implemented. For production, consider:

```javascript
const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});

app.use('/api/', limiter);
```

---

## Security Best Practices

### 1. Token Security
- Store JWT in httpOnly cookies (not localStorage)
- Use HTTPS in production
- Set short expiration times

### 2. Password Security
- All passwords hashed with bcrypt (10 rounds)
- Enforce strong password policy
- Implement password reset flow

### 3. Input Validation
- Sanitize all user inputs
- Use parameterized queries (prevents SQL injection)
- Validate file uploads (type, size)

### 4. CORS Configuration
```javascript
const cors = require('cors');

app.use(cors({
  origin: 'https://your-frontend-domain.com',
  credentials: true
}));
```

---

## Testing

### Using cURL

#### Login
```bash
curl -X POST http://localhost:5000/api/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"admin123"}'
```

#### Get Attendance Report
```bash
curl -X GET "http://localhost:5000/api/admin/attendance-report?startDate=2026-01-01&endDate=2026-01-31" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

#### Apply Leave
```bash
curl -X POST http://localhost:5000/api/employee/leave-request \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "leave_type":"Sick Leave",
    "from_date":"2026-01-15",
    "to_date":"2026-01-17",
    "reason":"Medical treatment",
    "total_days":3
  }'
```

#### Send Notification with File
```bash
curl -X POST http://localhost:5000/api/admin/notifications/send \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "subject=Important Update" \
  -F "message=Please check attachment" \
  -F "departments=[1,2]" \
  -F "document=@/path/to/file.pdf"
```

---

### Using Postman

1. **Create Environment Variables:**
   - `base_url`: `http://localhost:5000/api`
   - `admin_token`: (Set after login)
   - `employee_token`: (Set after login)

2. **Login Request:**
   - Method: POST
   - URL: `{{base_url}}/auth/admin/login`
   - Body: JSON with email/password
   - Save token from response to environment

3. **Authenticated Request:**
   - Add header: `Authorization: Bearer {{admin_token}}`

---

## Database Schema Reference

### Key Tables

#### employees
```sql
- id (PK)
- employee_id (unique)
- person_id (FK)
- email (unique)
- password (hashed)
- mobile_number
- department_id (FK)
- role_id (FK)
- shift_id (FK)
- status (active/inactive/pending)
- created_at
- updated_at
```

#### attendance_summary
```sql
- id (PK)
- employee_id (FK)
- date
- status (Present/Absent/Late/Leave)
- clock_in
- clock_out
- total_hours
- late_duration
- created_at
```

#### leave_requests
```sql
- id (PK)
- employee_id (FK)
- leave_type
- from_date
- to_date
- total_days
- reason
- status (pending/approved/rejected)
- manager_status
- admin_status
- rejection_reason
- applied_date
- approved_date
```

#### notifications
```sql
- id (PK)
- employee_id (FK)
- subject
- message
- notification_type
- url_link
- image_urls (JSON)
- video_url
- audio_url
- document_url
- is_read
- created_at
- read_at
```

---

## Deployment Guide

### Production Checklist

1. **Environment Variables:**
   ```env
   NODE_ENV=production
   PORT=5000
   DB_HOST=your-db-host
   DB_USER=your-db-user
   DB_PASSWORD=secure-password
   JWT_SECRET=long-random-string
   ```

2. **Database:**
   - Backup existing data
   - Run migrations
   - Set up read replicas if needed

3. **Security:**
   - Enable HTTPS
   - Configure CORS properly
   - Set up firewall rules
   - Enable rate limiting

4. **Monitoring:**
   - Set up logging (Winston, Morgan)
   - Configure error tracking (Sentry)
   - Set up uptime monitoring

5. **Performance:**
   - Enable gzip compression
   - Set up Redis caching
   - Optimize database queries
   - Configure CDN for static files

---

## Support & Troubleshooting

### Common Issues

#### 1. "Unauthorized" Error
- Check if token is expired
- Verify Authorization header format
- Re-login to get fresh token

#### 2. "Database connection failed"
- Verify database credentials in .env
- Check if MySQL service is running
- Test connection with mysql client

#### 3. "File upload failed"
- Check file size limit
- Verify uploads directory exists and is writable
- Check file type restrictions

#### 4. "Attendance not syncing"
- Check face_id mapping
- Verify device communication
- Run `/api/process-attendance` manually

---

## API Versioning

Currently using v1 (implicit). For future versions:

```
/api/v1/...  (current)
/api/v2/...  (future)
```

---

## Contributing

### API Development Guidelines

1. **Naming Conventions:**
   - Use kebab-case for endpoints: `/employee-by-id`
   - Use camelCase for JSON properties: `employeeId`
   - Use descriptive names

2. **Response Format:**
   - Always include `success: true/false`
   - Include `message` for user feedback
   - Use consistent error format

3. **Documentation:**
   - Update this file when adding new endpoints
   - Include request/response examples
   - Document error cases

---

## License

Proprietary - All rights reserved

---

## Contact

For API support:
- Email: support@example.com
- Documentation: https://docs.example.com
- Issues: https://github.com/your-repo/issues

---

**Last Updated:** January 2, 2026
**API Version:** 1.0.0
**Server:** Node.js v18+
**Database:** MySQL 8.0+
