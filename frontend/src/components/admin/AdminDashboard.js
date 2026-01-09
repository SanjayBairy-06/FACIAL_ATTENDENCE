import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { adminAPI } from '../../services/api';
import { toast } from 'react-toastify';
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  Building2,
  UserPlus,
  Search,
  Filter,
  Bell,
  Mail,
  Calendar,
  MessageSquare,
  FileText,
  Menu,
  X,
  ClipboardList,
  LogOut,
  BarChart3
} from 'lucide-react';
import './AdminDashboard.css';
import EmployeeManagement from './EmployeeManagement';
import DepartmentManagement from './DepartmentManagement';
import RoleManagement from './RoleManagement';
import ShiftManagement from './ShiftManagement';
import NotificationManagement from './NotificationManagement';
import HolidayManagement from './HolidayManagement';
import LeaveApprovalView from './LeaveApprovalView';
import AttendanceReport from './AttendanceReport';
import PendingApprovals from './PendingApprovals';
import './NotificationManagement.css';
import './HolidayManagement.css';
import './AttendanceReport.css';


const AdminDashboard = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  // Realtime data endpoints (served from backend; queries local DB directly)
  const REALTIME_PERSONS_API = '/api/php/persons';
  const REALTIME_ATT_SUMMARY_API = '/api/php/attendance-summary';
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') || 'dashboard';
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [stats, setStats] = useState({
    totalEmployees: 0,
    presentToday: 0,
    absentToday: 0,
    halfday: 0,
    leave: 0,
  });
  const [departments, setDepartments] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(true);
  const [summaryType, setSummaryType] = useState("weekly");
  const [summaryData, setSummaryData] = useState([]);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [modalType, setModalType] = useState(''); // 'present', 'leave', 'absent'
  const [modalEmployees, setModalEmployees] = useState([]);
  const [loadingModal, setLoadingModal] = useState(false);

  
  useEffect(() => {
    fetchSummary("weekly");
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (!mobile) {
        setSidebarOpen(false); // Keep sidebar visible on desktop
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);


const fetchSummary = async (type) => {
  try {
    const res = await adminAPI.getAttendanceSummary(type);
    if (res.data.success) {
      setSummaryData(res.data.data);
    }
  } catch (err) {
    console.error(err);
  }
};

const handleStatBoxClick = async (type) => {
  setModalType(type);
  setShowDetailsModal(true);
  setLoadingModal(true);
  
  try {
    const today = new Date().toISOString().split('T')[0];
    const response = await adminAPI.getAttendanceDetails(today, type);
    setModalEmployees(response.data.employees || []);
  } catch (error) {
    console.error('Error fetching attendance details:', error);
    toast.error('Failed to fetch attendance details');
    setModalEmployees([]);
  } finally {
    setLoadingModal(false);
  }
};

const getModalTitle = () => {
  switch(modalType) {
    case 'present': return "Today's Present Employees";
    case 'leave': return "Employees on Leave Today";
    case 'absent': return "Absent Employees Today";
    case 'late': return "Late Arrivals Today";
    default: return "Attendance Details";
  }
};



  const fetchDashboardData = async () => {
    // Only use PHP persons API for My Contacts
    let persons = [];
    try {
      const resp = await fetch(REALTIME_PERSONS_API);
      if (!resp.ok) throw new Error(`HTTP error! status: ${resp.status}`);
      const json = await resp.json();
      console.log('Raw Realtime DB response:', json);  // Debug log

      // Handle different response formats
      if (json && json.data && Array.isArray(json.data)) {
        // If response is wrapped in {data: [...]}
        persons = json.data;
      } else if (Array.isArray(json)) {
        // If response is direct array
        persons = json;
      } else {
        console.error('Unexpected API response format:', json);
        toast.error('Invalid data format received from contacts API');
      }
      console.log('Processed persons data:', persons);
    } catch (phpErr) {
      console.error('Failed to load PHP persons API:', phpErr);
      // toast.error('Failed to load contacts data: ' + phpErr.message);
    }

    try {
      console.log('🔵 Fetching dashboard data from backend...');
      const [statsRes, deptRes, rolesRes, employeesRes, pendingRes] = await Promise.all([
        adminAPI.getDashboardStats().catch(e => {
          console.error('❌ getDashboardStats failed:', e);
          return { data: {} };
        }),
        adminAPI.getDepartments().catch(e => {
          console.error('❌ getDepartments failed:', e);
          return { data: [] };
        }),
        adminAPI.getRoles().catch(e => {
          console.error('❌ getRoles failed:', e);
          return { data: [] };
        }),
        adminAPI.getEmployees().catch(e => {
          console.error('❌ getEmployees failed:', e);
          return { data: [] };
        }),
        adminAPI.getPendingPersons().catch(e => {
          console.error('❌ getPendingPersons failed:', e);
          return { data: [] };
        })
      ]);
      console.log('✅ Backend data fetched:', { stats: statsRes.data, depts: deptRes.data?.length, roles: rolesRes.data?.length, employees: employeesRes.data?.length, pending: pendingRes.data?.length });



      // Only use PHP persons data for My Contacts preview. Also fetch employees
      // from the admin API to compute status-based counts (active/pending/inactive).
      const baseStats = statsRes.data || {};
      const personsCount = persons.length; // Only use PHP persons count for contact list

      const employees = (employeesRes && employeesRes.data) || [];
      // Compute status counts. Prefer string `status` when present, otherwise use statusflag.
      // ---- STEP 1: Employees table status counting ----
      let activeCount = 0;
      let pendingCount = 0;
      let inactiveCount = 0;

      employees.forEach(emp => {
        const statusText = emp.status ? emp.status.toLowerCase() : null;

        if (statusText === "active") {
          activeCount++;
          return;
        }

        if (statusText === "pending") {
          pendingCount++;
          return;
        }

        if (statusText === "inactive") {
          inactiveCount++;
          return;
        }

        // fallback using statusflag ONLY when status column missing
        if (!statusText) {
          if (emp.statusflag === 1) activeCount++;
          else if (emp.statusflag === 0) pendingCount++;
        }
      });

      // ---- STEP 2: Count persons with ID > 100 (face-registered persons) ----
      const registeredPersonsCount = persons.filter(p => {
        const pid = p.id || p.person_id;
        return pid && pid > 100; // Face-registered persons have high IDs
      }).length;

      // ---- STEP 3: My Contacts should reflect active employees only ----
      const totalContacts = activeCount;
      
      // Get actual pending count directly from backend API
      const actualPendingCount = pendingRes.data?.length || 0;
      const combinedPending = actualPendingCount + pendingCount;
      
      console.log('🔢 Pending persons from backend API:', actualPendingCount);
      console.log('🔢 Pending employees from employees table:', pendingCount);
      console.log('🔢 Combined pending count:', combinedPending);
      
      console.log('📊 Dashboard Counts:', {
        personsFromPHP: persons.length,
        personsData: persons.slice(0, 3), // Show first 3 persons for debugging
        registeredPersons: registeredPersonsCount,
        activeEmployees: activeCount,
        pendingEmployees: pendingCount,
        actualPendingCount: actualPendingCount,
        combinedPending: combinedPending,
        inactiveEmployees: inactiveCount,
        totalContacts: totalContacts
      });

      // Prepare recent attendance preview (first 10 persons)
      let preview = persons.slice(0, 10).map((p, idx) => ({
        sno: p.id || p.enroll_id || idx + 1,
        employee_name: p.name || p.fullname || `Person ${idx + 1}`,
        departmentname: p.roll_id === '0' ? 'Staff' : 'Other',
        attendance_status: '',
        time_status: '',
        check_in_time: '',
        device_accessed: ''
      }));

      // Try to fetch attendance summary for TODAY from the realtime DB (tolerant)
      const today = new Date().toISOString().split('T')[0];
      let presentToday = baseStats.presentToday || 0;
      let absentToday = baseStats.absentToday || 0;
      let leaveToday = baseStats.leave || 0;
      
      // Use backend stats directly - they already query attendance_summary correctly
      // Only fetch preview data from PHP proxy if needed
      try {
        // Use backend proxy to avoid CORS issues. Backend will query the attendance_summary table for today's records.
        const attResp = await fetch(`/api/php/attendance-summary?date=${today}`);
        if (attResp.ok) {
          const attJson = await attResp.json();

          // Normalize to an array of attendance records for preview only
          let todays = [];
          if (attJson && typeof attJson === 'object' && !Array.isArray(attJson)) {
            // Support wrapper formats { data: [...] } or { records: [...] }
            if (Array.isArray(attJson.data)) todays = attJson.data;
            else if (Array.isArray(attJson.records)) todays = attJson.records;
            else if (attJson.success && Array.isArray(attJson.data)) todays = attJson.data;
          } else if (Array.isArray(attJson)) {
            todays = attJson;
          }

          // Use PHP data ONLY for preview, NOT for stats
          if (Array.isArray(todays) && todays.length > 0) {
            const previewFromAtt = todays.slice(0, 10).map((r, idx) => ({
              sno: idx + 1,
              employee_name: r.name || r.employee_name || `ID ${r.enroll_id || r.id || 'N/A'}`,
              departmentname: r.department || '',
              attendance_status: r.attendance_status || r.status || '',
              time_status: r.time_status || r.late_status || '',
              check_in_time: r.first_in || r.clock_in_time || '',
              device_accessed: r.device || ''
            }));

            // Replace preview with today's attendance preview when available
            if (previewFromAtt.length > 0) preview = previewFromAtt;
          }
        } else {
          console.warn('Attendance proxy responded with status', attResp.status);
        }
      } catch (attErr) {
        console.warn('Failed to fetch PHP attendance summary:', attErr.message);
      }

      setStats({
        totalEmployees: totalContacts, // Show active employees only
        presentToday,
        absentToday,
        leave: baseStats.leave || 0,
        lateToday: baseStats.lateToday || 0,
        recentAttendance: preview,
        contactsByStatus: {
          active: activeCount,
          pending: actualPendingCount, // Show employees with pending status + unregistered persons
          inactive: inactiveCount
        }
      });

      setDepartments(deptRes.data || []);
      setRoles(rolesRes.data || []);
      console.log('✅ Dashboard data loaded successfully');
    } catch (error) {
      console.error('❌ Dashboard data error:', error);
      toast.error('Failed to fetch dashboard data: ' + (error.response?.data?.error || error.message));
    } finally {
      setLoading(false);
      // varun
    }
  };

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully');
  };

  const toggleSidebar = () => {
    requestAnimationFrame(() => {
      setSidebarOpen(!sidebarOpen);
    });
  };

  const closeSidebar = () => {
    requestAnimationFrame(() => {
      setSidebarOpen(true);
    });
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    navigate(`/admin/dashboard?tab=${tab}`, { replace: true });
    // Close sidebar on mobile after selection
    if (isMobile) {
      requestAnimationFrame(() => {
        setSidebarOpen(false);
      });
    }
  };

  // keep state in sync if the user manually navigates to a tabbed URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabFromUrl = params.get('tab');
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTab(tabFromUrl);
    }
  }, [location.search, activeTab]);

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return renderDashboard();
      case 'employees':
        return <EmployeeManagement onDataChange={fetchDashboardData} />;
      case 'pending-approvals':
        return <PendingApprovals key={Date.now()} onDataChange={fetchDashboardData} />;
      case 'departments':
        return <DepartmentManagement onDataChange={fetchDashboardData} />;
      case 'roles':
        return <RoleManagement onDataChange={fetchDashboardData} />;
      case 'shifts':
        return <ShiftManagement onDataChange={fetchDashboardData} />;
      case 'notifications':
        return <NotificationManagement />;
      case 'holidays':
        return <HolidayManagement onDataChange={fetchDashboardData} />;
      case 'attendance-report':
        return <AttendanceReport />;
      case 'leave-approvals':
        return <LeaveApprovalView onDataChange={fetchDashboardData} />;
      default:
        return renderDashboard();
    }
  };

  const renderDashboard = () => (
    <div className="dashboard-content">
      <div className="dashboard-header">
        <h2>Dashboard Overview</h2>
        <p>Welcome back, {user?.name}</p>
      </div>

      {/* Top Stats Cards */}
      <div className="top-stats-grid">
        <div
          className="stat-card contacts"
          onClick={() => handleTabChange('employees')}
          style={{ cursor: 'pointer' }}
        >
          <div className="stat-icon">
            <Users size={32} />
          </div>
          <div className="stat-content">
            <h3>{stats.totalEmployees}</h3>
            <p>My Contacts</p>
          </div>
        </div>

        <div
          className="stat-card groups"
          onClick={() => handleTabChange('pending-approvals')}
          style={{ cursor: 'pointer' }}
        >
          <div className="stat-icon">
            <UserPlus size={32} />
          </div>
          <div className="stat-content">
            <h3>{stats.contactsByStatus?.pending ?? 0}</h3>
            <p>Pending Approvals</p>
          </div>
        </div>

        <div className="stat-card subscription desktop-only">
          <div className="stat-icon">
            <UserCheck size={32} />
          </div>
          <div className="stat-content">
            <h3>Validity {new Date().toLocaleDateString()}</h3>
            <p>365 Days</p>
            <small>My Subscription</small>
          </div>
        </div>
      </div>

      {/* Validity + Attendance Row (Mobile Only) */}
      <div className="validity-attendance-row mobile-only">
        <div className="stat-card subscription">
          <div className="stat-icon">
            <UserCheck size={32} />
          </div>
          <div className="stat-content">
            <h3>Validity {new Date().toLocaleDateString()}</h3>
            <p>365 Days</p>
            <small>My Subscription</small>
          </div>
        </div>

        <div className="attendance-card-compact">
          <div className="attendance-header">
            <div className="tabs">
              <div className="tab active">Today's Attendance</div>
            </div>
            <div className="total-count">*Total Employees: {stats.totalEmployees + stats.contactsByStatus?.pending || 0}</div>
          </div>
        </div>
      </div>

      {/* Attendance Stats Full Width (Mobile Only) */}
      <div className="attendance-stats-section mobile-only">
        <div className="attendance-stats">
          <div className="stat-box" onClick={() => handleStatBoxClick('present')} style={{ cursor: 'pointer' }}>
            <span className="count">{stats.presentToday}</span>
            <span className="label">Today's Attendance</span>
          </div>
          <div className="stat-box" onClick={() => handleStatBoxClick('leave')} style={{ cursor: 'pointer' }}>
            <span className="count">{stats.leave || 0}</span>
            <span className="label">Leaves</span>
          </div>
          <div className="stat-box" onClick={() => handleStatBoxClick('absent')} style={{ cursor: 'pointer' }}>
            <span className="count">{stats.absentToday}</span>
            <span className="label">Total Absence</span>
          </div>
          <div className="stat-box" onClick={() => handleStatBoxClick('late')} style={{ cursor: 'pointer' }}>
            <span className="count">{stats.lateToday || 0}</span>
            <span className="label">Late Arrivals</span>
          </div>
        </div>
      </div>

      {/* Middle Section with Attendance (Desktop Only) */}
      <div className="middle-section desktop-only">
        <div className="attendance-card">
          <div className="attendance-header">
            <div className="tabs">
              <div className="tab active">Today's Attendance</div>
             
            </div>
            <div className="total-count">*Total Employees: {stats.totalEmployees + stats.contactsByStatus?.pending || 0}</div>
          </div>
          <div className="attendance-stats">
            <div className="stat-box" onClick={() => handleStatBoxClick('present')} style={{ cursor: 'pointer' }}>
              <span className="count">{stats.presentToday}</span>
              <span className="label">Today's Attendance</span>
            </div>
            <div className="stat-box" onClick={() => handleStatBoxClick('leave')} style={{ cursor: 'pointer' }}>
              <span className="count">{stats.leave || 0}</span>
              <span className="label">Leaves</span>
            </div>
            <div className="stat-box" onClick={() => handleStatBoxClick('absent')} style={{ cursor: 'pointer' }}>
              <span className="count">{stats.absentToday}</span>
              <span className="label">Total Absence</span>
            </div>
            <div className="stat-box" onClick={() => handleStatBoxClick('late')} style={{ cursor: 'pointer' }}>
              <span className="count">{stats.lateToday || 0}</span>
              <span className="label">Late Arrivals</span>
            </div>
          </div>
        </div>
      </div>

    <div className="recent-attendance">
      <h3>Attendance Summary</h3>

      {/* Dropdown */}
      <select
        value={summaryType}
        onChange={(e) => {
          setSummaryType(e.target.value);
          fetchSummary(e.target.value);
        }}
        className='select-dropdown'
      >
        <option value="weekly">Weekly</option>
        <option value="monthly">Monthly</option>
      </select>

      <div className="attendance-table">
        <table>
          <thead>
            <tr>
              <th>Period</th>
              <th>Present</th>
              <th>Absent</th>
              <th>Halfday</th>
            </tr>
          </thead>
          <tbody>
            {summaryData.map((row, index) => (
              <tr key={index}>
                <td>{row.period}</td>
                <td>{row.present}</td>
                <td>{row.absent}</td>
                <td>{row.halfday}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </div>
  );

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Loading dashboard...</p>
      </div>
    );
  }

  return (
  <div 
    className={`admin-dashboard 
      ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'} 
      ${collapsed ? 'collapsed' : ''}`}
  >
    {/* Mobile Header with Hamburger Menu */}
    <div className="mobile-header">
      <button className="mobile-menu-btn" onClick={toggleSidebar} aria-label="Toggle menu">
        {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
      </button>
      <div className="mobile-title">
        <h1>Admin Panel</h1>
        <span className="mobile-subtitle">{activeTab.replace('-', ' ').toUpperCase()}</span>
      </div>
      <div className="mobile-user-info">
        <span className="user-avatar">{user?.name?.charAt(0) || 'A'}</span>
      </div>
    </div>

    {/* Sidebar Overlay - mobile only */}
    {sidebarOpen && isMobile && (
      <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)}></div>
    )}

    <div className={`sidebar ${sidebarOpen ? 'open' : ''} ${isMobile ? 'mobile' : 'desktop'}`}>
     
     <div 
       className="sidebar-header logo-area"
       onClick={() => {
         if (!isMobile) setCollapsed(!collapsed);
       }}
       style={{ cursor: !isMobile ? 'pointer' : 'default' }}
     >
  <div className="logo-wrapper">
    <div className="logo-circle"><Menu size={20} /></div>
    {!collapsed && (
      <div className="logo-text">
        <h2>Admin Panel</h2>
        <p>Management System</p>
      </div>
    )}
  </div>
</div>


      <nav className="sidebar-nav">
        <ul>
          <li>
            <button 
              className={activeTab === 'dashboard' ? 'active' : ''} 
              onClick={() => handleTabChange('dashboard')}
              title="Dashboard"
            >
              <BarChart3 size={20} />
              {!collapsed && <span>Dashboard</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'employees' ? 'active' : ''} 
              onClick={() => handleTabChange('employees')}
              title="Employees"
            >
              <Users size={20} />
              {!collapsed && <span>Employees</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'pending-approvals' ? 'active' : ''} 
              onClick={() => handleTabChange('pending-approvals')}
              title="Pending Approvals"
            >
              <UserCheck size={20} />
              {!collapsed && <span>Pending Approvals</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'departments' ? 'active' : ''} 
              onClick={() => handleTabChange('departments')}
              title="Departments"
            >
              <Building2 size={20} />
              {!collapsed && <span>Departments</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'roles' ? 'active' : ''} 
              onClick={() => handleTabChange('roles')}
              title="Roles"
            >
              <UserPlus size={20} />
              {!collapsed && <span>Roles</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'shifts' ? 'active' : ''} 
              onClick={() => handleTabChange('shifts')}
              title="Shifts"
            >
              <Clock size={20} />
              {!collapsed && <span>Define Shift</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'notifications' ? 'active' : ''} 
              onClick={() => handleTabChange('notifications')}
              title="Notifications"
            >
              <Bell size={20} />
              {!collapsed && <span>Notifications</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'holidays' ? 'active' : ''} 
              onClick={() => handleTabChange('holidays')}
              title="Holidays"
            >
              <Calendar size={20} />
              {!collapsed && <span>Holidays</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'leave-approvals' ? 'active' : ''} 
              onClick={() => handleTabChange('leave-approvals')}
              title="Leave Approvals"
            >
              <ClipboardList size={20} />
              {!collapsed && <span>Leave Approvals</span>}
            </button>
          </li>

          <li>
            <button 
              className={activeTab === 'attendance-report' ? 'active' : ''} 
              onClick={() => handleTabChange('attendance-report')}
              title="Attendance Report"
            >
              <FileText size={20} />
              {!collapsed && <span>Attendance Report</span>}
            </button>
          </li>
        </ul>
      </nav>

      <div className="sidebar-footer">
        <div className="user-info">
          <p>{user?.name}</p>
          <small>{user?.email}</small>
        </div>
        <button className="logout-btn" onClick={handleLogout}>
          <LogOut size={18} />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </div>

    <div className="main-content">{renderContent()}</div>

    {/* Attendance Details Modal */}
    {showDetailsModal && (
      <div className="modal-overlay" onClick={() => setShowDetailsModal(false)}>
        <div className="modal-content attendance-details-modal" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2>{getModalTitle()}</h2>
            <button className="close-btn" onClick={() => setShowDetailsModal(false)}>
              <X size={24} />
            </button>
          </div>
          <div className="modal-body">
            {loadingModal ? (
              <div className="loading-spinner">Loading...</div>
            ) : modalEmployees.length > 0 ? (
              <table className="attendance-details-table">
                <thead>
                  <tr>
                    <th>S.No</th>
                    <th>Employee ID</th>
                    <th>Employee Name</th>
                    <th>Mobile Number</th>
                  </tr>
                </thead>
                <tbody>
                  {modalEmployees.map((emp, index) => (
                    <tr key={index}>
                      <td>{index + 1}</td>
                      <td>{emp.employee_id}</td>
                      <td>{emp.name}</td>
                      <td>{emp.mobile_number || 'N/A'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="no-data">No employees found in this category.</div>
            )}
          </div>
        </div>
      </div>
    )}
  </div>
);
};

export default AdminDashboard;