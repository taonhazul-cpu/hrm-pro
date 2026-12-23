const Employee = require('../models/Employee');
const Department = require('../models/Department');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const Payroll = require('../models/Payroll');
const Company = require('../models/Company');
const User = require('../models/User');
const Payment = require('../models/Payment');

// 1. Trang Tổng quan Bảng điều khiển (Dashboard)
exports.getDashboard = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const user = req.user;
    const isHR = user && (user.role === 'hr' || user.role === 'manager');

    let company = null;
    let empFilter = {};
    let deptFilter = {};

    // Phân quyền theo công ty nếu là Quản lý nhân sự (Multi-tenant HRM)
    // HOẶC nếu Admin đang quản lý/xem một công ty cụ thể qua query (?company=CODE)
    const companyParam = (req.query.company || req.query.companyCode || '').trim();
    if (isHR) {
      if (user.companyId || user.companyCode) {
        empFilter = user.companyId
          ? { $or: [{ companyId: user.companyId }, { companyCode: user.companyCode }] }
          : { companyCode: user.companyCode };
        deptFilter = user.companyId
          ? { $or: [{ companyId: user.companyId }, { companyCode: user.companyCode }] }
          : { companyCode: user.companyCode };
        company = await Company.findOne(
          user.companyId ? { _id: user.companyId } : { companyCode: user.companyCode }
        ).lean();
      }
      if (!company && user.email) {
        company = await Company.findOne({ adminEmail: user.email }).lean();
      }
    } else if (user?.role === 'admin' && companyParam) {
      const mongoose = require('mongoose');
      if (mongoose.Types.ObjectId.isValid(companyParam)) {
        company = await Company.findOne({ $or: [{ _id: companyParam }, { companyCode: companyParam.toUpperCase() }] }).lean();
      } else {
        company = await Company.findOne({ companyCode: companyParam.toUpperCase() }).lean();
      }
      if (company) {
        empFilter = { $or: [{ companyId: company._id }, { companyCode: company.companyCode }] };
        deptFilter = { $or: [{ companyId: company._id }, { companyCode: company.companyCode }] };
      }
    }

    // Thống kê nhân sự & Doanh nghiệp
    const totalEmployees = await Employee.countDocuments(empFilter);
    const activeEmployees = await Employee.countDocuments({ ...empFilter, status: 'active' });
    const probationEmployees = await Employee.countDocuments({ ...empFilter, status: 'probation' });
    const totalDepartments = await Department.countDocuments(deptFilter);
    const totalCompanies = await Company.countDocuments();

    // Doanh nghiệp đăng ký gần đây & Quản lý đại diện (Dành cho Admin)
    let recentCompanies = [];
    let totalWebRevenue = 0;
    let totalSuccessfulTransactions = 0;

    if (!isHR) {
      const rawRecentCompanies = await Company.find().sort({ createdAt: -1 }).limit(5).lean();
      recentCompanies = await Promise.all(
        rawRecentCompanies.map(async (c) => {
          let mgr = null;
          if (c.adminUserId) mgr = await User.findById(c.adminUserId).select('username fullName email phone').lean();
          if (!mgr && c.adminEmail) mgr = await User.findOne({ email: c.adminEmail }).select('username fullName email phone').lean();
          return { ...c, manager: mgr };
        })
      );

      const revAgg = await Payment.aggregate([
        { $match: { status: 'success' } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]);
      totalWebRevenue = revAgg[0]?.total || 0;
      totalSuccessfulTransactions = revAgg[0]?.count || 0;
    }

    // Tìm danh sách ID và Code nhân viên theo phạm vi công ty để lọc Điểm danh, Nghỉ phép, Lương
    let attendanceFilter = { date: new Date().toISOString().split('T')[0] };
    let leaveFilter = { status: 'pending' };
    const currentMonth = new Date().toISOString().slice(0, 7);
    let payrollFilter = { month: currentMonth };

    if ((isHR || company) && (company || empFilter.companyCode || empFilter.$or)) {
      const companyEmployees = await Employee.find(empFilter).select('_id employeeCode').lean();
      const empIds = companyEmployees.map((e) => e._id);
      const empCodes = companyEmployees.map((e) => e.employeeCode);

      attendanceFilter.$or = [{ employeeId: { $in: empIds } }, { employeeCode: { $in: empCodes } }];
      leaveFilter.$or = [{ employeeId: { $in: empIds } }, { employeeCode: { $in: empCodes } }];
      payrollFilter.$or = [{ employeeId: { $in: empIds } }, { employeeCode: { $in: empCodes } }];
    }

    // Điểm danh hôm nay
    const todayAttendance = await Attendance.find(attendanceFilter);
    const presentToday = todayAttendance.length;
    const onTimeToday = todayAttendance.filter((a) => a.status === 'on_time').length;
    const lateToday = todayAttendance.filter((a) => a.status === 'late').length;

    // Đơn nghỉ phép đang chờ duyệt
    const pendingLeaves = await LeaveRequest.find(leaveFilter).sort({ createdAt: -1 }).limit(5);
    const pendingLeaveCount = await LeaveRequest.countDocuments(leaveFilter);

    // Tổng quỹ lương tháng hiện tại
    const payrolls = await Payroll.find(payrollFilter);
    const totalPayroll = payrolls.reduce((sum, p) => sum + (p.netSalary || 0), 0);

    // Dữ liệu biểu đồ phòng ban
    const departments = await Department.find(deptFilter);
    const deptChartData = await Promise.all(
      departments.map(async (d) => {
        const count = await Employee.countDocuments({ ...empFilter, department: d.deptName });
        return { name: d.deptName, count };
      })
    );

    // 5 nhân viên mới nhất
    const recentEmployees = await Employee.find(empFilter).sort({ createdAt: -1 }).limit(5);

    const stats = {
      isHR,
      company,
      totalEmployees,
      activeEmployees,
      probationEmployees,
      totalDepartments,
      totalCompanies,
      totalWebRevenue,
      totalSuccessfulTransactions,
      presentToday,
      onTimeToday,
      lateToday,
      attendanceRate: totalEmployees > 0 ? Math.round((presentToday / totalEmployees) * 100) : 0,
      pendingLeaveCount,
      totalPayroll,
      currentMonth,
    };

    if (isApi) {
      return res.status(200).json({
        success: true,
        stats,
        deptChartData,
        recentEmployees,
        recentCompanies,
        pendingLeaves,
      });
    }

    return res.render('dashboard/index', {
      title: isHR
        ? `Bảng Điều Khiển Nhân Sự - ${company?.companyName || 'Công Ty'}`
        : (company ? `Bảng Điều Khiển HR: ${company.companyName} (${company.companyCode})` : 'Bảng Điều Khiển Tổng Quan Nhân Sự (HRM Dashboard)'),
      stats,
      deptChartData,
      recentEmployees,
      recentCompanies,
      pendingLeaves,
      departments,
    });
  } catch (error) {
    console.error('[Dashboard Error]', error);
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: error.message });
    }
    req.flash('error_msg', 'Lỗi tải bảng điều khiển: ' + error.message);
    return res.render('dashboard/index', {
      title: 'Bảng Điều Khiển Tổng Quan',
      stats: {
        isHR: false,
        totalEmployees: 0,
        activeEmployees: 0,
        probationEmployees: 0,
        totalDepartments: 0,
        totalCompanies: 0,
        totalWebRevenue: 0,
        totalSuccessfulTransactions: 0,
        presentToday: 0,
        onTimeToday: 0,
        lateToday: 0,
        attendanceRate: 0,
        pendingLeaveCount: 0,
        totalPayroll: 0,
        currentMonth: '',
      },
      deptChartData: [],
      recentEmployees: [],
      pendingLeaves: [],
      departments: [],
    });
  }
};
