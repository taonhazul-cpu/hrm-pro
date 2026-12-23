const Employee = require('../models/Employee');
const Department = require('../models/Department');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const Payroll = require('../models/Payroll');

// Hàm bổ trợ lấy thông tin hồ sơ nhân viên ứng với tài khoản đăng nhập
async function getEmployeeForUser(user) {
  let employee = null;
  if (user.employeeId) {
    employee = await Employee.findById(user.employeeId);
  }
  if (!employee) {
    employee = await Employee.findOne({
      $or: [{ userId: user._id }, { email: user.email.toLowerCase() }],
    });
  }

  // Nếu là Quản lý nhân sự (HR) mà chưa có bản ghi Employee trong công ty mình, tự động khởi tạo hồ sơ đại diện
  if (!employee && (user.role === 'hr' || user.role === 'manager' || user.isCompanyRepresentative)) {
    try {
      const rawName = (user.fullName || user.username || 'Quản Lý').trim();
      const parts = rawName.split(/\s+/);
      const firstName = parts.length > 1 ? parts.slice(1).join(' ') : parts[0];
      const lastName = parts.length > 1 ? parts[0] : 'Trưởng Phòng';

      // Tìm phòng ban HR của công ty
      let dept = null;
      if (user.companyId || user.companyCode) {
        dept = await Department.findOne({
          $or: [{ companyId: user.companyId }, { companyCode: user.companyCode }]
        });
      }
      if (!dept) {
        dept = await Department.findOne({ deptName: { $regex: /nhân sự|hr/i } });
      }
      const deptName = dept ? dept.deptName : 'Phòng Nhân Sự (HR)';

      const count = await Employee.countDocuments();
      const code = `QL-${String(count + 1).padStart(3, '0')}`;

      employee = await Employee.create({
        employeeCode: code,
        firstName,
        lastName,
        gender: 'Nam',
        tel: user.phone || '0988888888',
        email: user.email.toLowerCase().trim(),
        department: deptName,
        position: 'Trưởng Phòng Quản Lý Nhân Sự',
        contractType: 'Toàn thời gian',
        joinDate: new Date(),
        status: 'active',
        baseSalary: 25000000,
        allowance: 3000000,
        userId: user._id,
        companyId: user.companyId,
        companyCode: user.companyCode,
      });

      user.employeeId = employee._id;
      await user.save();
    } catch (createErr) {
      console.warn('[PortalController] Không thể tự tạo Employee cho Quản lý:', createErr.message);
    }
  }

  // Nếu là admin hoặc chưa gán nhân viên, lấy hồ sơ đầu tiên làm mẫu trải nghiệm
  if (!employee) {
    employee = await Employee.findOne();
  }
  return employee;
}

// ==========================================
// 1. TRANG CỔNG NHÂN VIÊN (EMPLOYEE PORTAL)
// ==========================================
exports.getPortal = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const user = req.user;

    const employee = await getEmployeeForUser(user);

    if (!employee) {
      if (isApi) {
        return res.status(404).json({ success: false, message: 'Chưa có hồ sơ nhân viên liên kết với tài khoản này' });
      }
      return res.render('portal/empty', {
        title: 'Cổng Nhân Viên - Chưa Tìm Thấy Hồ Sơ',
        message: 'Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên trong công ty. Vui lòng liên hệ phòng Nhân sự (HR).',
      });
    }

    // 1. Thông tin chấm công hôm nay
    const today = new Date().toISOString().split('T')[0];
    const todayAttendance = await Attendance.findOne({
      employeeId: employee._id,
      date: today,
    });

    // 2. Lịch sử chấm công trong tháng hiện tại
    const currentMonth = new Date().toISOString().slice(0, 7);
    const monthlyAttendances = await Attendance.find({
      employeeId: employee._id,
      date: { $regex: `^${currentMonth}` },
    }).sort({ date: -1 });

    // Thống kê chấm công cá nhân
    const daysWorked = monthlyAttendances.length;
    const onTimeCount = monthlyAttendances.filter((a) => a.status === 'on_time').length;
    const lateCount = monthlyAttendances.filter((a) => a.status === 'late').length;
    const totalHoursWorked = monthlyAttendances.reduce((acc, cur) => acc + (cur.workHours || 0), 0);

    // 3. Đơn nghỉ phép của nhân viên
    const leaveRequests = await LeaveRequest.find({
      employeeId: employee._id,
    }).sort({ createdAt: -1 });

    const pendingLeaves = leaveRequests.filter((l) => l.status === 'pending').length;
    const approvedLeaveDays = leaveRequests
      .filter((l) => l.status === 'approved')
      .reduce((sum, l) => sum + (l.totalDays || 0), 0);

    // 4. Lịch sử bảng lương của nhân viên
    const payrolls = await Payroll.find({
      employeeId: employee._id,
    }).sort({ month: -1 });

    const latestPayroll = payrolls.length > 0 ? payrolls[0] : null;

    // 5. Thông tin phòng ban & đồng nghiệp (Được lọc theo công ty)
    let deptFilter = { deptName: employee.department };
    if (employee.companyId) deptFilter = { deptName: employee.department, companyId: employee.companyId };
    const departmentInfo = await Department.findOne(deptFilter);

    let colleagueFilter = {
      department: employee.department,
      _id: { $ne: employee._id },
    };
    if (employee.companyId) {
      colleagueFilter.companyId = employee.companyId;
    } else if (employee.companyCode && employee.companyCode !== 'DEFAULT') {
      colleagueFilter.companyCode = employee.companyCode;
    }
    const colleagues = await Employee.find(colleagueFilter).select('employeeCode firstName lastName position email tel avatar gender');

    const stats = {
      daysWorked,
      onTimeCount,
      lateCount,
      totalHoursWorked: Math.round(totalHoursWorked * 10) / 10,
      standardDays: 22,
      pendingLeaves,
      approvedLeaveDays,
      remainingLeaves: Math.max(0, 12 - approvedLeaveDays),
      latestSalary: latestPayroll ? latestPayroll.netSalary : employee.baseSalary + employee.allowance,
      currentMonth,
    };

    if (isApi) {
      return res.status(200).json({
        success: true,
        employee,
        stats,
        todayAttendance,
        monthlyAttendances,
        leaveRequests,
        payrolls,
        departmentInfo,
        colleagues,
      });
    }

    return res.render('portal/index', {
      title: `Cổng Nhân Viên - ${employee.fullName || employee.lastName + ' ' + employee.firstName}`,
      employee,
      stats,
      todayAttendance,
      monthlyAttendances,
      leaveRequests,
      payrolls,
      departmentInfo,
      colleagues,
    });
  } catch (error) {
    console.error('[Employee Portal Error]', error);
    req.flash('error_msg', 'Lỗi khi tải cổng thông tin nhân viên: ' + error.message);
    return res.redirect('/dashboard');
  }
};

// ==========================================
// 2. CHECK-IN NHANH 1 CHẠM TỪ CỔNG NHÂN VIÊN
// ==========================================
exports.quickCheckIn = async (req, res) => {
  try {
    const employee = await getEmployeeForUser(req.user);
    if (!employee) {
      req.flash('error_msg', 'Không tìm thấy hồ sơ nhân sự của bạn');
      return res.redirect('/portal');
    }

    const today = new Date().toISOString().split('T')[0];
    const existing = await Attendance.findOne({ employeeId: employee._id, date: today });
    if (existing) {
      req.flash('error_msg', `Hôm nay bạn đã thực hiện Check-in lúc ${existing.checkIn} rồi!`);
      return res.redirect('/portal');
    }

    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const timeStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

    // Quy định: Check-in sau 08:30 được tính là đi trễ
    const isLate = hours > 8 || (hours === 8 && minutes > 30);

    await Attendance.create({
      employeeId: employee._id,
      employeeCode: employee.employeeCode,
      employeeName: `${employee.lastName} ${employee.firstName}`,
      department: employee.department,
      date: today,
      checkIn: now,
      status: isLate ? 'late' : 'on_time',
      note: isLate ? 'Nhân viên tự Check-in (Đi trễ)' : 'Nhân viên tự Check-in đúng giờ',
    });

    req.flash('success_msg', `🎉 Check-in thành công lúc ${timeStr}! Trạng thái: ${isLate ? 'Đi trễ' : 'Đúng giờ'}`);
    return res.redirect('/portal');
  } catch (error) {
    console.error('[Quick Check-In Error]', error);
    req.flash('error_msg', 'Lỗi khi điểm danh: ' + error.message);
    return res.redirect('/portal');
  }
};

// ==========================================
// 3. CHECK-OUT RA CA TỪ CỔNG NHÂN VIÊN
// ==========================================
exports.quickCheckOut = async (req, res) => {
  try {
    const employee = await getEmployeeForUser(req.user);
    if (!employee) {
      req.flash('error_msg', 'Không tìm thấy hồ sơ nhân sự của bạn');
      return res.redirect('/portal');
    }

    const today = new Date().toISOString().split('T')[0];
    const attendance = await Attendance.findOne({ employeeId: employee._id, date: today });

    if (!attendance) {
      req.flash('error_msg', 'Bạn chưa thực hiện Check-in sáng nay nên không thể Check-out');
      return res.redirect('/portal');
    }

    if (attendance.checkOut) {
      req.flash('error_msg', `Bạn đã Check-out ra ca rồi!`);
      return res.redirect('/portal');
    }

    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const timeStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

    // Tính số giờ làm việc
    let workHours = 8;
    if (attendance.checkIn) {
      const inDate = new Date(attendance.checkIn);
      const diffMs = now - inDate;
      const diffHours = diffMs / (1000 * 60 * 60);
      workHours = Math.max(0.5, Math.round(diffHours * 10) / 10);
    }

    attendance.checkOut = now;
    attendance.workHours = workHours;
    attendance.note = (attendance.note || '') + ` | Check-out lúc ${timeStr}`;
    await attendance.save();

    req.flash('success_msg', `👋 Check-out thành công lúc ${timeStr}! Tổng số giờ làm việc: ${workHours} giờ.`);
    return res.redirect('/portal');
  } catch (error) {
    console.error('[Quick Check-Out Error]', error);
    req.flash('error_msg', 'Lỗi khi Check-out: ' + error.message);
    return res.redirect('/portal');
  }
};

// ==========================================
// 4. GỬI ĐƠN NGHỈ PHÉP TỪ CỔNG NHÂN VIÊN
// ==========================================
exports.submitLeave = async (req, res) => {
  try {
    const employee = await getEmployeeForUser(req.user);
    if (!employee) {
      req.flash('error_msg', 'Không tìm thấy hồ sơ nhân sự của bạn');
      return res.redirect('/portal');
    }

    const { leaveType, startDate, endDate, reason } = req.body;

    if (!startDate || !endDate || !reason) {
      req.flash('error_msg', 'Vui lòng điền đầy đủ ngày bắt đầu, ngày kết thúc và lý do nghỉ phép');
      return res.redirect('/portal#leave-tab');
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end < start) {
      req.flash('error_msg', 'Ngày kết thúc nghỉ phép không thể trước ngày bắt đầu');
      return res.redirect('/portal#leave-tab');
    }

    const diffDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;

    await LeaveRequest.create({
      employeeId: employee._id,
      employeeCode: employee.employeeCode,
      employeeName: `${employee.lastName} ${employee.firstName}`,
      department: employee.department,
      leaveType: leaveType || 'Phép năm',
      startDate,
      endDate,
      totalDays: diffDays,
      reason,
      status: 'pending',
    });

    req.flash('success_msg', `📋 Đã gửi đơn xin nghỉ phép (${diffDays} ngày) thành công! Đang chờ Quản lý phê duyệt.`);
    return res.redirect('/portal#leave-tab');
  } catch (error) {
    console.error('[Submit Leave Error]', error);
    req.flash('error_msg', 'Lỗi khi tạo đơn nghỉ phép: ' + error.message);
    return res.redirect('/portal#leave-tab');
  }
};

// ==========================================
// 5. CẬP NHẬT HỒ SƠ THÔNG TIN NHÂN VIÊN
// ==========================================
exports.updateEmployeeProfile = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const user = req.user;
    const employee = await getEmployeeForUser(user);

    if (!employee) {
      if (isApi) {
        return res.status(404).json({ success: false, message: 'Chưa có hồ sơ nhân viên liên kết' });
      }
      req.flash('error_msg', 'Không tìm thấy hồ sơ nhân sự để cập nhật');
      return res.redirect('/portal');
    }

    const { firstName, lastName, tel, address, gender, birthDate, bankName, bankAccount } = req.body;

    if (firstName) employee.firstName = firstName.trim();
    if (lastName) employee.lastName = lastName.trim();
    if (tel) employee.tel = tel.trim();
    if (address !== undefined) employee.address = address.trim();
    if (gender && ['Nam', 'Nữ', 'Khác'].includes(gender)) employee.gender = gender;
    if (birthDate) employee.birthDate = new Date(birthDate);
    if (bankName) employee.bankName = bankName.trim();
    if (bankAccount !== undefined) employee.bankAccount = bankAccount.trim();

    // Cập nhật ảnh đại diện nếu có
    if (req.file) {
      const avatarPath = '/uploads/' + req.file.filename;
      employee.avatar = avatarPath;
      
      // Đồng bộ luôn avatar vào tài khoản User
      user.avatar = avatarPath;
      await user.save();
    }

    await employee.save();

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: 'Cập nhật thông tin nhân viên thành công!',
        data: employee,
      });
    }

    req.flash('success_msg', '✅ Cập nhật thông tin cá nhân thành công!');
    return res.redirect('/portal');
  } catch (error) {
    console.error('[Update Employee Profile Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi cập nhật: ' + error.message });
    }
    req.flash('error_msg', 'Lỗi cập nhật thông tin: ' + error.message);
    return res.redirect('/portal');
  }
};
