const LeaveRequest = require('../models/LeaveRequest');
const Employee = require('../models/Employee');
const Company = require('../models/Company');

// 1. Lấy danh sách đơn nghỉ phép
exports.getLeaves = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const statusFilter = req.query.status || '';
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

    let query = {};
    if (statusFilter) query.status = statusFilter;
    if (isHR || companyParam) {
      const scopeCond = { $or: [{ employeeId: { $in: empIds } }, { employeeCode: { $in: empCodes } }] };
      if (query.status) {
        query = { $and: [{ status: query.status }, scopeCond] };
      } else {
        query = scopeCond;
      }
    }

    const leaves = await LeaveRequest.find(query).sort({ createdAt: -1 });
    const companies = await Company.find().select('companyCode companyName').sort({ companyName: 1 });

    const pendingCount = leaves.filter(l => l.status === 'pending').length;
    const approvedCount = leaves.filter(l => l.status === 'approved').length;
    const rejectedCount = leaves.filter(l => l.status === 'rejected').length;

    if (isApi) {
      return res.status(200).json({
        success: true,
        stats: { total: leaves.length, pendingCount, approvedCount, rejectedCount },
        data: leaves,
      });
    }

    return res.render('leave/index', {
      title: 'Quản Lý Đơn Xin Nghỉ Phép & Phê Duyệt',
      leaves,
      employees,
      statusFilter,
      stats: { total: leaves.length, pendingCount, approvedCount, rejectedCount },
      companies,
      companyParam,
    });
  } catch (error) {
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: error.message });
    }
    req.flash('error_msg', 'Lỗi tải đơn nghỉ phép: ' + error.message);
    return res.redirect('/dashboard');
  }
};

// 2. Nộp đơn xin nghỉ phép mới
exports.createLeave = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { employeeId, leaveType, startDate, endDate, reason } = req.body;

    const employee = await Employee.findById(employeeId);
    if (!employee) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
      req.flash('error_msg', 'Không tìm thấy nhân viên');
      return res.redirect('/leaves');
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = Math.abs(end - start);
    const totalDays = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1);

    const leave = await LeaveRequest.create({
      employeeId: employee._id,
      employeeCode: employee.employeeCode,
      employeeName: `${employee.lastName} ${employee.firstName}`,
      department: employee.department,
      leaveType: leaveType || 'Nghỉ phép năm',
      startDate: start,
      endDate: end,
      totalDays,
      reason: reason || 'Nghỉ theo kế hoạch',
      status: 'pending',
    });

    if (isApi) {
      return res.status(201).json({
        success: true,
        message: 'Đã gửi đơn xin nghỉ phép thành công, vui lòng chờ duyệt!',
        data: leave,
      });
    }

    req.flash('success_msg', `Đã gửi đơn nghỉ phép cho ${leave.employeeName} (${totalDays} ngày). Vui lòng chờ Trưởng phòng phê duyệt!`);
    return res.redirect('/leaves');
  } catch (error) {
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: error.message });
    }
    req.flash('error_msg', 'Lỗi nộp đơn: ' + error.message);
    return res.redirect('/leaves');
  }
};

// 3. Phê duyệt hoặc Từ chối đơn
exports.updateLeaveStatus = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { id } = req.params;
    const { status, approverNote } = req.body;

    const leave = await LeaveRequest.findById(id);
    if (!leave) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy đơn' });
      req.flash('error_msg', 'Không tìm thấy đơn nghỉ phép');
      return res.redirect('/leaves');
    }

    leave.status = status || 'approved';
    if (approverNote) leave.approverNote = approverNote;
    await leave.save();

    const statusText = leave.status === 'approved' ? 'CHẤP THUẬN' : 'TỪ CHỐI';

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: `Đã ${statusText} đơn nghỉ phép của ${leave.employeeName}!`,
        data: leave,
      });
    }

    req.flash('success_msg', `Đã ${statusText} đơn nghỉ phép của nhân viên ${leave.employeeName}!`);
    return res.redirect('/leaves');
  } catch (error) {
    console.error('[Update Leave Error]', error);
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    if (isApi) {
      return res.status(500).json({ success: false, message: 'Lỗi xử lý duyệt đơn: ' + error.message });
    }
    req.flash('error_msg', 'Lỗi xử lý duyệt đơn: ' + error.message);
    return res.redirect('/leaves');
  }
};
