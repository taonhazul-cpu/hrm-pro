const Payroll = require('../models/Payroll');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const Company = require('../models/Company');
const { sendEmail } = require('../utils/sendEmail');

// 1. Lấy bảng lương tháng
exports.getPayroll = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
    const monthFilter = req.query.month || currentMonth;
    const isHR = req.user && (req.user.role === 'hr' || req.user.role === 'manager');
    const companyParam = (req.query.company || req.query.companyCode || '').trim();

    let payQuery = { month: monthFilter };
    if ((isHR && (req.user.companyId || req.user.companyCode)) || companyParam) {
      let empQuery = {};
      if (isHR) {
        empQuery = req.user.companyId
          ? { $or: [{ companyId: req.user.companyId }, { companyCode: req.user.companyCode }] }
          : { companyCode: req.user.companyCode };
      } else {
        const mongoose = require('mongoose');
        empQuery = mongoose.Types.ObjectId.isValid(companyParam)
          ? { $or: [{ companyId: companyParam }, { companyCode: companyParam.toUpperCase() }] }
          : { companyCode: companyParam.toUpperCase() };
      }
      const companyEmps = await Employee.find(empQuery).select('_id employeeCode').lean();
      const empIds = companyEmps.map(e => e._id);
      const empCodes = companyEmps.map(e => e.employeeCode);
      payQuery.$or = [{ employeeId: { $in: empIds } }, { employeeCode: { $in: empCodes } }];
    }

    const payrolls = await Payroll.find(payQuery).sort({ netSalary: -1 });
    const companies = await Company.find().select('companyCode companyName').sort({ companyName: 1 });

    // Tính tổng chi phí lương công ty
    const totalCompanyCost = payrolls.reduce((sum, p) => sum + p.netSalary, 0);
    const paidCount = payrolls.filter(p => p.status === 'paid').length;

    if (isApi) {
      return res.status(200).json({
        success: true,
        month: monthFilter,
        totalCost: totalCompanyCost,
        data: payrolls,
      });
    }

    return res.render('payroll/index', {
      title: 'Bảng Lương Nhân Viên & Tính Lương Tự Động',
      payrolls,
      monthFilter,
      totalCompanyCost,
      paidCount,
      companies,
      companyParam,
    });
  } catch (error) {
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: error.message });
    }
    req.flash('error_msg', 'Lỗi tải bảng lương: ' + error.message);
    return res.redirect('/dashboard');
  }
};

// 2. Tự động tính toán bảng lương cho toàn bộ nhân viên trong tháng
exports.generatePayroll = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const month = req.body.month || new Date().toISOString().slice(0, 7);

    let empQuery = { status: { $ne: 'resigned' } };
    if (req.user && (req.user.role === 'hr' || req.user.role === 'manager') && (req.user.companyId || req.user.companyCode)) {
      empQuery = req.user.companyId
        ? { status: { $ne: 'resigned' }, $or: [{ companyId: req.user.companyId }, { companyCode: req.user.companyCode }] }
        : { status: { $ne: 'resigned' }, companyCode: req.user.companyCode };
    }

    const employees = await Employee.find(empQuery);
    let createdCount = 0;

    for (const emp of employees) {
      // Đếm số ngày công thực tế trong tháng từ bảng Attendance
      const attCount = await Attendance.countDocuments({
        employeeId: emp._id,
        date: { $regex: `^${month}` },
      });

      const standardDays = 22;
      const actualDays = attCount > 0 ? Math.min(attCount, standardDays) : 22; // mặc định 22 nếu chưa điểm danh đủ
      const baseSalary = emp.baseSalary || 10000000;
      const allowance = emp.allowance || 1500000;
      const insuranceDeduction = Math.round(baseSalary * 0.105); // 10.5% BHXH, BHYT, BHTN

      // Lương theo ngày công: (Lương cơ bản / 22) * Số ngày thực tế + Phụ cấp - Bảo hiểm
      const dayRate = baseSalary / standardDays;
      const salaryByDays = Math.round(dayRate * actualDays);
      const netSalary = salaryByDays + allowance - insuranceDeduction;

      await Payroll.findOneAndUpdate(
        { employeeId: emp._id, month },
        {
          employeeId: emp._id,
          employeeCode: emp.employeeCode,
          employeeName: `${emp.lastName} ${emp.firstName}`,
          department: emp.department,
          month,
          baseSalary,
          standardDays,
          actualDays,
          overtimeHours: 0,
          overtimePay: 0,
          allowance,
          bonus: 0,
          insuranceDeduction,
          otherDeductions: 0,
          netSalary,
          status: 'draft',
        },
        { upsert: true, new: true }
      );
      createdCount++;
    }

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: `Đã tính toán bảng lương tháng ${month} cho ${createdCount} nhân viên!`,
      });
    }

    req.flash('success_msg', `Đã tự động tính toán bảng lương tháng ${month} cho ${createdCount} nhân viên thành công!`);
    return res.redirect(`/payroll?month=${month}`);
  } catch (error) {
    if (req.originalUrl.startsWith('/api')) {
      return res.status(500).json({ success: false, message: error.message });
    }
    req.flash('error_msg', 'Lỗi tính lương: ' + error.message);
    return res.redirect('/payroll');
  }
};

// 3. Xem chi tiết phiếu lương (Payslip)
exports.viewPayslip = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const payroll = await Payroll.findById(req.params.id).populate('employeeId');

    if (!payroll) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu lương' });
      req.flash('error_msg', 'Không tìm thấy phiếu lương');
      return res.redirect('/payroll');
    }

    if (isApi) return res.status(200).json({ success: true, data: payroll });

    return res.render('payroll/payslip', {
      title: `Phiếu Lương - ${payroll.employeeName} (${payroll.month})`,
      payroll,
    });
  } catch (error) {
    req.flash('error_msg', 'Lỗi xem phiếu lương: ' + error.message);
    return res.redirect('/payroll');
  }
};

// 4. Xác nhận thanh toán & Gửi email phiếu lương
exports.payAndSendEmail = async (req, res) => {
  try {
    const isApi = req.originalUrl.startsWith('/api') || req.headers.accept?.includes('application/json');
    const payroll = await Payroll.findById(req.params.id).populate('employeeId');

    if (!payroll) {
      if (isApi) return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu lương' });
      req.flash('error_msg', 'Không tìm thấy phiếu lương');
      return res.redirect('/payroll');
    }

    payroll.status = 'paid';
    payroll.paidDate = new Date();
    await payroll.save();

    // Gửi email phiếu lương nếu nhân viên có email
    let emailSent = false;
    if (payroll.employeeId?.email) {
      try {
        await sendEmail({
          to: payroll.employeeId.email,
          subject: `[HRM System] Phiếu lương tháng ${payroll.month} - ${payroll.employeeName}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
              <div style="background-color: #0d6efd; color: white; padding: 20px; text-align: center;">
                <h2 style="margin: 0;">PHIẾU LƯƠNG NHÂN VIÊN THÁNG ${payroll.month}</h2>
                <p style="margin: 5px 0 0 0;">Hệ Thống Quản Lý Nhân Sự HRM System</p>
              </div>
              <div style="padding: 20px;">
                <p>Kính gửi <strong>${payroll.employeeName}</strong> (Mã NV: <strong>${payroll.employeeCode}</strong>),</p>
                <p>Phòng Kế toán & Nhân sự xin gửi thông báo chi tiết lương tháng <strong>${payroll.month}</strong> như sau:</p>
                <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                  <tr style="border-bottom: 1px solid #eee;"><td style="padding: 8px 0;">Lương cơ bản:</td><td style="text-align: right; font-weight: bold;">${payroll.baseSalary.toLocaleString('vi-VN')} VNĐ</td></tr>
                  <tr style="border-bottom: 1px solid #eee;"><td style="padding: 8px 0;">Ngày công thực tế:</td><td style="text-align: right; font-weight: bold;">${payroll.actualDays}/${payroll.standardDays} ngày</td></tr>
                  <tr style="border-bottom: 1px solid #eee;"><td style="padding: 8px 0;">Phụ cấp (Ăn trưa, đi lại):</td><td style="text-align: right; font-weight: bold; color: green;">+${payroll.allowance.toLocaleString('vi-VN')} VNĐ</td></tr>
                  <tr style="border-bottom: 1px solid #eee;"><td style="padding: 8px 0;">Khấu trừ Bảo hiểm (BHXH, BHYT 10.5%):</td><td style="text-align: right; font-weight: bold; color: red;">-${payroll.insuranceDeduction.toLocaleString('vi-VN')} VNĐ</td></tr>
                  <tr style="border-top: 2px solid #0d6efd; font-size: 16px;"><td style="padding: 12px 0; font-weight: bold;">THỰC LĨNH CHUYỂN KHOẢN:</td><td style="text-align: right; font-weight: bold; color: #0d6efd; font-size: 18px;">${payroll.netSalary.toLocaleString('vi-VN')} VNĐ</td></tr>
                </table>
                <p style="color: #666; font-size: 13px;">Khoản lương đã được lệnh chuyển khoản tới ngân hàng <strong>${payroll.employeeId.bankName || 'Vietcombank'}</strong>. Nếu có thắc mắc, vui lòng phản hồi phòng Nhân sự.</p>
              </div>
            </div>
          `,
        });
        emailSent = true;
      } catch (mailErr) {
        console.warn('[Mail Warning]', mailErr.message);
      }
    }

    if (isApi) {
      return res.status(200).json({
        success: true,
        message: `Đã xác nhận chi trả lương cho ${payroll.employeeName}! ${emailSent ? '(Đã gửi email)' : ''}`,
        data: payroll,
      });
    }

    req.flash('success_msg', `Đã chi trả lương cho ${payroll.employeeName} thành công! ${emailSent ? 'Một bản phiếu lương điện tử đã được gửi tới email của nhân viên.' : ''}`);
    return res.redirect('/payroll');
  } catch (error) {
    req.flash('error_msg', 'Lỗi thanh toán lương: ' + error.message);
    return res.redirect('/payroll');
  }
};
