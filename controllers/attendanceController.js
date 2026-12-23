const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const Company = require('../models/Company');

// 1. Lấy danh sách chấm công
exports.getAttendance = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const today = new Date().toISOString().split('T')[0];
    const dateFilter = req.query.date || today;
    const isHR = req.user && (req.user.role === 'hr' || req.user.role === 'manager');
    const companyParam = (req.query.company || req.query.companyCode || '').trim();

    let empQuery = { status: { $ne: 'resigned' } };
    if (isHR && (req.user.companyId || req.user.companyCode)) {
      empQuery = req.user.companyId
        ? { status: { $ne: 'resigned' }, $or: [{ companyId: req.user.companyId }, { companyCode: req.user.companyCode }] }
        : { status: { $ne: 'resigned' }, companyCode: req.user.companyCode };
    } else if (companyParam) {
      const mongoose = require('mongoose');
      if (mongoose.Types.ObjectId.isValid(companyParam)) {
        empQuery = { status: { $ne: 'resigned' }, $or: [{ companyId: companyParam }, { companyCode: companyParam.toUpperCase() }] };
      } else {
        empQuery = { status: { $ne: 'resigned' }, companyCode: companyParam.toUpperCase() };
      }
    }

    const employees = await Employee.find(empQuery).sort({ employeeCode: 1 });
    const empIds = employees.map(e => e._id);
    const empCodes = employees.map(e => e.employeeCode);

    let attQuery = { date: dateFilter };
    if (isHR || companyParam) {
      attQuery.$or = [{ employeeId: { $in: empIds } }, { employeeCode: { $in: empCodes } }];
    }

    const attendances = await Attendance.find(attQuery).sort({ checkIn: -1 });
    const companies = await Company.find().select('companyCode companyName').sort({ companyName: 1 });

    // Thống kê nhanh trong ngày
    const totalStaff = employees.length;
    const presentCount = attendances.length;
    const onTimeCount = attendances.filter(a => a.status === 'on_time').length;
    const lateCount = attendances.filter(a => a.status === 'late').length;

    if (isApi) {
      return res.status(200).json({
        success: true,
        date: dateFilter,
        stats: { totalStaff, presentCount, onTimeCount, lateCount },
        data: attendances,
      });
    }

    return res.render('attendance/index', {
      title: 'Quản Lý Điểm Danh & Chấm Công',
      attendances,
      employees,
      dateFilter,
      stats: { totalStaff, presentCount, onTimeCount, lateCount },
      companies,
      companyParam,
    });
  } catch (error) {
    console.error('[Attendance Error]', error);
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: 'Lỗi tải dữ liệu chấm công' });
    }
    req.flash('error_msg', 'Lỗi: ' + error.message);
    return res.redirect('/dashboard');
  }
};

// 2. Xử lý Check-in trực tuyến 1 chạm
exports.checkIn = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { employeeId, note } = req.body;

    const employee = await Employee.findById(employeeId);
    if (!employee) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
      req.flash('error_msg', 'Không tìm thấy nhân viên');
      return res.redirect('/attendance');
    }

    const today = new Date().toISOString().split('T')[0];
    const existing = await Attendance.findOne({ employeeId, date: today });

    if (existing) {
      if (isApi) return res.status(400).json({ success: false, message: 'Nhân viên này đã điểm danh Check-in hôm nay!' });
      req.flash('error_msg', `Nhân viên ${employee.lastName} ${employee.firstName} đã check-in hôm nay rồi!`);
      return res.redirect('/attendance');
    }

    // Kiểm tra giờ check-in: sau 8:30 sáng tính là đi muộn
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const isLate = (hours > 8) || (hours === 8 && minutes > 30);

    const record = await Attendance.create({
      employeeId: employee._id,
      employeeCode: employee.employeeCode,
      employeeName: `${employee.lastName} ${employee.firstName}`,
      department: employee.department,
      date: today,
      checkIn: now,
      status: isLate ? 'late' : 'on_time',
      note: note || (isLate ? 'Đi muộn sau 08:30 AM' : 'Đúng giờ'),
    });

    if (isApi) {
      return res.status(201).json({
        success: true,
        message: `Check-in thành công cho ${record.employeeName}! Trạng thái: ${isLate ? 'Đi muộn' : 'Đúng giờ'}`,
        data: record,
      });
    }

    req.flash('success_msg', `Điểm danh thành công cho ${record.employeeName} (${record.status === 'on_time' ? 'Đúng giờ' : 'Đi muộn'})!`);
    return res.redirect('/attendance');
  } catch (error) {
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: error.message });
    }
    req.flash('error_msg', 'Lỗi Check-in: ' + error.message);
    return res.redirect('/attendance');
  }
};

// 3. Xử lý Check-out kết ca
exports.checkOut = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;

    const record = await Attendance.findById(id);
    if (!record) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy bản ghi chấm công' });
      req.flash('error_msg', 'Không tìm thấy bản ghi');
      return res.redirect('/attendance');
    }

    const now = new Date();
    record.checkOut = now;

    // Tính thời gian làm việc thực tế
    const diffHours = (now - new Date(record.checkIn)) / (1000 * 60 * 60);
    record.workHours = Math.round(diffHours * 10) / 10;

    await record.save();

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: `Check-out thành công cho ${record.employeeName}! Tổng giờ làm: ${record.workHours}h`,
        data: record,
      });
    }

    req.flash('success_msg', `Đã ghi nhận Check-out cho ${record.employeeName} (Tổng giờ làm: ${record.workHours}h)!`);
    return res.redirect('/attendance');
  } catch (error) {
    req.flash('error_msg', 'Lỗi Check-out: ' + error.message);
    return res.redirect('/attendance');
  }
};
