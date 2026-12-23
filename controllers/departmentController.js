const Department = require('../models/Department');
const Employee = require('../models/Employee');
const Company = require('../models/Company');

// 1. Lấy danh sách phòng ban kèm số lượng nhân viên
exports.getDepartments = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const isHR = req.user && (req.user.role === 'hr' || req.user.role === 'manager');
    const companyParam = (req.query.company || req.query.companyCode || '').trim();

    let deptQuery = {};
    let empQuery = {};
    if (isHR && (req.user.companyId || req.user.companyCode)) {
      deptQuery = req.user.companyId
        ? { $or: [{ companyId: req.user.companyId }, { companyCode: req.user.companyCode }] }
        : { companyCode: req.user.companyCode };
      empQuery = req.user.companyId
        ? { $or: [{ companyId: req.user.companyId }, { companyCode: req.user.companyCode }] }
        : { companyCode: req.user.companyCode };
    } else if (companyParam) {
      const mongoose = require('mongoose');
      if (mongoose.Types.ObjectId.isValid(companyParam)) {
        deptQuery = { $or: [{ companyId: companyParam }, { companyCode: companyParam.toUpperCase() }] };
        empQuery = { $or: [{ companyId: companyParam }, { companyCode: companyParam.toUpperCase() }] };
      } else {
        deptQuery = { companyCode: companyParam.toUpperCase() };
        empQuery = { companyCode: companyParam.toUpperCase() };
      }
    }

    let departments = await Department.find(deptQuery).sort({ deptName: 1 });
    const companies = await Company.find().select('companyCode companyName').sort({ companyName: 1 });

    // Tính toán số nhân sự cho mỗi phòng ban thuộc đúng phạm vi công ty
    const deptStats = await Promise.all(
      departments.map(async (d) => {
        const count = await Employee.countDocuments({ ...empQuery, department: d.deptName });
        const doc = d.toObject();
        doc.employeeCount = count;
        return doc;
      })
    );

    if (isApi) {
      return res.status(200).json({ success: true, data: deptStats });
    }

    return res.render('department/index', {
      title: 'Quản Lý Phòng Ban & Cơ Cấu Tổ Chức',
      departments: deptStats,
      companies,
      companyParam,
    });
  } catch (error) {
    console.error('[Get Departments Error]', error);
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: 'Lỗi tải danh sách phòng ban' });
    }
    req.flash('error_msg', 'Không thể tải phòng ban: ' + error.message);
    return res.redirect('/dashboard');
  }
};

// 2. Thêm phòng ban mới
exports.createDepartment = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const { deptCode, deptName, description, managerName, budget, location } = req.body;

    if (!deptCode || !deptName) {
      if (isApi) return res.status(400).json({ success: false, message: 'Vui lòng nhập Mã và Tên phòng ban' });
      req.flash('error_msg', 'Vui lòng nhập đầy đủ Mã và Tên phòng ban');
      return res.redirect('/departments');
    }

    const existing = await Department.findOne({ deptCode: deptCode.toUpperCase() });
    if (existing) {
      if (isApi) return res.status(400).json({ success: false, message: 'Mã phòng ban đã tồn tại' });
      req.flash('error_msg', 'Mã phòng ban này đã tồn tại trên hệ thống!');
      return res.redirect('/departments');
    }

    let targetCompId = req.user?.companyId;
    let targetCompCode = req.user?.companyCode || 'DEFAULT';

    if (req.user?.role === 'admin' && req.body.companyCode) {
      const selectedComp = await Company.findOne({ companyCode: req.body.companyCode.toUpperCase() });
      if (selectedComp) {
        targetCompId = selectedComp._id;
        targetCompCode = selectedComp.companyCode;
      }
    }

    const dept = await Department.create({
      deptCode: deptCode.toUpperCase().trim(),
      deptName: deptName.trim(),
      description: description || '',
      managerName: managerName || 'Chưa bổ nhiệm',
      budget: Number(budget) || 0,
      location: location || 'Trụ sở chính',
      companyId: targetCompId,
      companyCode: targetCompCode,
    });

    if (isApi) {
      return res.status(201).json({ success: true, message: 'Thêm phòng ban thành công!', data: dept });
    }

    req.flash('success_msg', `Đã thêm phòng ban "${dept.deptName}" thành công!`);
    return res.redirect('/departments');
  } catch (error) {
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: error.message });
    }
    req.flash('error_msg', 'Lỗi tạo phòng ban: ' + error.message);
    return res.redirect('/departments');
  }
};

// 3. Xóa phòng ban
exports.deleteDepartment = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const dept = await Department.findByIdAndDelete(req.params.id);

    if (!dept) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy phòng ban' });
      req.flash('error_msg', 'Không tìm thấy phòng ban');
      return res.redirect('/departments');
    }

    if (isApi) return res.status(200).json({ success: true, message: 'Đã xóa phòng ban' });

    req.flash('success_msg', `Đã xóa phòng ban "${dept.deptName}" thành công!`);
    return res.redirect('/departments');
  } catch (error) {
    req.flash('error_msg', 'Lỗi xóa phòng ban: ' + error.message);
    return res.redirect('/departments');
  }
};
