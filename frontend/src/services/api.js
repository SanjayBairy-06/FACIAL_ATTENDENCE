import axios from 'axios';
import config from '../config/environment';

// Get base URL from configuration (environment variable or fallback)
const BASE_URL = config.API.BASE_URL;

// Create axios instance
const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: config.API.TIMEOUT,
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // Log all shift update requests
    if (config.url?.includes('/shifts/') && config.method === 'put') {
      console.log('🌐 API INTERCEPTOR - Sending PUT request:', config.url);
      console.log('🌐 Request data:', JSON.stringify(config.data, null, 2));
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => {
    // Log shift update responses
    if (response.config?.url?.includes('/shifts/') && response.config?.method === 'put') {
      console.log('🌐 API INTERCEPTOR - Received response:', response.status);
      console.log('🌐 Response data:', response.data);
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  adminLogin: (credentials) => api.post('/auth/admin/login', credentials),
  managerLogin: (credentials) => api.post('/auth/manager/login', credentials),
  employeeLogin: (credentials) => api.post('/auth/employee/login', credentials),

  changePassword: (data) => api.post('/auth/employee/change-password', data),

  adminForgotPassword: (data) => api.post('/auth/admin/forgot-password', data),
  managerForgotPassword: (data) => api.post('/auth/manager/forgot-password', data),
  employeeForgotPassword: (data) => api.post('/auth/employee/forgot-password', data),

  adminResetPassword: (data) => api.post('/auth/admin/reset-password', data),
  managerResetPassword: (data) => api.post('/auth/manager/reset-password', data),
  employeeResetPassword: (data) => api.post('/auth/employee/reset-password', data),
};

// Admin API
export const adminAPI = {
  getDashboardStats: () => api.get('/admin/dashboard/stats'),
  getAttendanceDetails: (date, type) => api.get(`/admin/attendance-details/${date}/${type}`),

  getEmployees: () => api.get('/admin/employees'),
  getAttendanceSummary: (type) => api.get(`/admin/attendance/summary/${type}`),
  addEmployee: (employeeData) => {
    const hasFile = Object.keys(employeeData).some((key) => {
      const val = employeeData[key];
      if (!val) return false;
      if (typeof File !== 'undefined' && val instanceof File) return true;
      if (typeof Blob !== 'undefined' && val instanceof Blob) return true;
      if (typeof val === 'object' && val.size !== undefined && val.type !== undefined) return true;
      return false;
    });

    if (hasFile) {
      const formData = new FormData();
      Object.keys(employeeData).forEach(key => {
        if (employeeData[key] !== null && employeeData[key] !== undefined) {
          formData.append(key, employeeData[key]);
        }
      });
      return api.post('/admin/employees', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }

    return api.post('/admin/employees', employeeData);
  },

  updateEmployee: (id, employeeData) => {
    const hasFile = Object.keys(employeeData).some((key) => {
      const val = employeeData[key];
      if (!val) return false;
      if (typeof File !== 'undefined' && val instanceof File) return true;
      if (typeof Blob !== 'undefined' && val instanceof Blob) return true;
      if (typeof val === 'object' && val.size !== undefined && val.type !== undefined) return true;
      return false;
    });

    if (hasFile) {
      const formData = new FormData();
      Object.keys(employeeData).forEach(key => {
        if (employeeData[key] !== null && employeeData[key] !== undefined) {
          formData.append(key, employeeData[key]);
        }
      });
      return api.put(`/admin/employees/${id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }

    return api.put(`/admin/employees/${id}`, employeeData);
  },

  deleteEmployee: (id) => api.delete(`/admin/employees/${id}`),

  resetEmployeePassword: (id, data) => api.post(`/admin/employees/${id}/reset-password`, data),

  bulkUploadEmployees: (formData) =>
    api.post('/admin/employees/bulk-upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  // Pending Persons Approval
  getPendingPersons: () => api.get('/admin/pending-persons'),
  getEmployeeById: (employee_id) => api.get(`/admin/employee-by-id/${employee_id}`),
  approvePerson: (personId, employeeData) => api.post(`/admin/approve-person/${personId}`, employeeData),

  getDepartments: () => api.get('/admin/departments'),
  addDepartment: (data) => api.post('/admin/departments', data),

  // RESTORED OLD FUNCTION
  deleteDepartment: (id) => api.delete(`/admin/departments/${id}`),

  getRoles: () => api.get('/admin/roles'),
  addRole: (data) => api.post('/admin/roles', data),

  // RESTORED OLD FUNCTION
  deleteRole: (id) => api.delete(`/admin/roles/${id}`),

  getAttendance: (params) => api.get('/admin/attendance', { params }),

  // Shifts API
  getShifts: () => api.get('/admin/shifts'),
  addShift: (data) => api.post('/admin/shifts', data),
  updateShift: (id, data) => api.put(`/admin/shifts/${id}`, data),
  deleteShift: (id) => api.delete(`/admin/shifts/${id}`),

  // Notifications
  sendNotification: (data) => {
    // If data is FormData, don't set Content-Type (browser will set it with boundary)
    if (data instanceof FormData) {
      return api.post('/admin/notifications/send', data, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
    }
    return api.post('/admin/notifications/send', data);
  },

  // Holidays API
  getHolidays: () => api.get('/admin/holidays'),
  addHoliday: (data) => api.post('/admin/holidays', data),
  deleteHoliday: (id) => api.delete(`/admin/holidays/${id}`),
  saveWeeklyOffs: (data) => api.post('/admin/weekly-offs', data),

  // Attendance Report
  getAttendanceReport: (params) => api.get('/admin/attendance-report', { params }),
  downloadAttendanceReport: (params) =>
    api.get('/admin/attendance-report/download', {
      params,
      responseType: 'blob',
    })
};

// Employee API
export const employeeAPI = {
  getProfile: () => api.get('/employee/profile'),
  getAttendance: (params) => api.get('/employee/attendance', { params }),
  getHolidays: (params) => api.get('/employee/holidays', { params }),
  getNotifications: (params) => api.get('/employee/notifications', { params }),
  markNotificationRead: (id) => api.put(`/employee/notifications/${id}/read`),
  recordAccess: (data) => api.post('/employee/access', data),
  clockIn: (data) => api.post('/employee/clockin', data),
  clockOut: (data) => api.post('/employee/clockout', data),
};

// Leave Management API
export const leaveAPI = {
  // Employee
  submitLeaveRequest: (data) => api.post('/leaves/request', data),
  getMyLeaveRequests: () => api.get('/leaves/my-requests'),
  
  // Manager/Admin
  getPendingRequests: () => api.get('/leaves/pending'),
  getAllRequests: (params) => api.get('/leaves/all', { params }),
  
  // Manager actions
  managerApprove: (id, comment) => api.put(`/leaves/manager/action/${id}`, { action: 'approve', comment }),
  managerReject: (id, comment) => api.put(`/leaves/manager/action/${id}`, { action: 'reject', comment }),
  
  // Admin actions
  adminApprove: (id, comment) => api.put(`/leaves/admin/action/${id}`, { action: 'approve', comment }),
  adminReject: (id, comment) => api.put(`/leaves/admin/action/${id}`, { action: 'reject', comment }),
};

// Manager API
export const managerAPI = {
  getEmployees: () => api.get('/manager/employees'),
  getEmployeeDetails: (id) => api.get(`/manager/employees/${id}`),
  getEmployeeAttendance: (id) => api.get(`/manager/employees/${id}/attendance`),

  updateEmployeeStatus: (employeeId, status) =>
    api.put(`/manager/employees/${employeeId}/status`, { statusflag: status }),

  changePassword: (newPassword) =>
    api.post('/manager/change-password', { newPassword }),
};

export default api;
