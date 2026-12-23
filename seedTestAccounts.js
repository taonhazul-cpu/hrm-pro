require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Employee = require('./models/Employee');
const Company = require('./models/Company');
const Department = require('./models/Department');
const Attendance = require('./models/Attendance');
const LeaveRequest = require('./models/LeaveRequest');
const Payroll = require('./models/Payroll');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hrm_employee_db';

async function seedTestAccounts() {
  try {
    console.log('[Seed Accounts] Đang kết nối tới MongoDB:', MONGODB_URI);
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Đã kết nối cơ sở dữ liệu MongoDB thành công!');

    // 1. Đảm bảo Công ty FPT-CORP tồn tại
    let company = await Company.findOne({ companyCode: 'FPT-CORP' });
    if (!company) {
      company = await Company.create({
        companyCode: 'FPT-CORP',
        companyName: 'Tập Đoàn Công Nghệ FPT',
        taxCode: '0101234567',
        email: 'contact@fpt.com.vn',
        phone: '024.7300.7300',
        address: 'Tòa nhà FPT, Phố Duy Tân, Cầu Giấy, Hà Nội',
        plan: 'enterprise',
        employeeLimit: 500,
        adminEmail: 'nha@gmail.com',
        status: 'active',
      });
      console.log('🏢 Đã khởi tạo Công ty FPT-CORP');
    } else {
      company.adminEmail = 'nha@gmail.com';
      await company.save();
    }

    // 2. Danh sách tài khoản kiểm thử theo yêu cầu (Cố định 2 tài khoản Admin)
    const accountConfigs = [
      {
        email: 'nha@gmail.com',
        username: 'nha_admin',
        password: '123123',
        fullName: 'Nguyễn Tấn Nhã',
        role: 'admin',
        companyCode: company.companyCode,
        companyId: company._id,
        isVerified: true,
        vipStatus: true,
      },
      {
        email: 'admin@gmail.com',
        username: 'admin',
        password: '123456',
        fullName: 'Quản Trị Viên Hệ Thống',
        role: 'admin',
        companyCode: company.companyCode,
        companyId: company._id,
        isVerified: true,
        vipStatus: true,
      },
      {
        email: 'hr@gmail.com',
        username: 'hr_huyen',
        password: '123123',
        fullName: 'Huỳnh Thị Nhật Huyền',
        role: 'hr',
        companyCode: company.companyCode,
        companyId: company._id,
        isVerified: true,
        vipStatus: true,
      },
      {
        email: 'nv1@gmail.com',
        username: 'nhanvien1',
        password: '123123',
        fullName: 'Nguyễn Minh Quân',
        role: 'employee',
        companyCode: company.companyCode,
        companyId: company._id,
        isVerified: true,
        vipStatus: false,
      },
      {
        email: 'nv2@gmail.com',
        username: 'nhanvien2',
        password: '123123',
        fullName: 'Phạm Hải Yến',
        role: 'employee',
        companyCode: company.companyCode,
        companyId: company._id,
        isVerified: true,
        vipStatus: false,
      },
    ];

    console.log('\n--- BẮT ĐẦU TẠO/CẬP NHẬT TÀI KHOẢN ---');
    const createdUsers = {};

    for (const conf of accountConfigs) {
      let user = await User.findOne({ email: conf.email });
      if (user) {
        user.username = conf.username;
        user.password = conf.password; // pre('save') sẽ tự hash
        user.role = conf.role;
        user.fullName = conf.fullName;
        user.companyCode = conf.companyCode;
        user.companyId = conf.companyId;
        user.isVerified = conf.isVerified;
        user.vipStatus = conf.vipStatus;
        await user.save();
        console.log(`🔄 Cập nhật thành công tài khoản: ${conf.email} (${conf.role})`);
      } else {
        // Kiểm tra xem username có bị trùng với tài khoản khác không
        const existingUsername = await User.findOne({ username: conf.username });
        if (existingUsername) {
          conf.username = `${conf.username}_${Date.now().toString().slice(-4)}`;
        }

        user = await User.create({
          username: conf.username,
          email: conf.email,
          password: conf.password,
          role: conf.role,
          fullName: conf.fullName,
          companyCode: conf.companyCode,
          companyId: conf.companyId,
          isVerified: conf.isVerified,
          vipStatus: conf.vipStatus,
        });
        console.log(`✨ Tạo mới thành công tài khoản: ${conf.email} (${conf.role})`);
      }
      createdUsers[conf.email] = user;
    }

    // Cập nhật người đại diện quản trị FPT
    company.adminUserId = createdUsers['nha@gmail.com']._id;
    await company.save();

    // 3. Liên kết hoặc tạo Hồ sơ Nhân viên (Employee Profile)
    // 3.1 HR: Huỳnh Thị Nhật Huyền (Phòng Nhân Sự)
    let hrEmp = await Employee.findOne({ email: 'hr@gmail.com' });
    if (!hrEmp) {
      hrEmp = await Employee.findOne({ employeeCode: 'NV-002' }) || await Employee.findOne({ employeeCode: 'NV-007' });
    }
    if (hrEmp) {
      hrEmp.email = 'hr@gmail.com';
      hrEmp.firstName = 'Huyền';
      hrEmp.lastName = 'Huỳnh Thị Nhật';
      hrEmp.department = 'Phòng Nhân Sự';
      hrEmp.position = 'Trưởng Phòng Nhân Sự (HR Manager)';
      hrEmp.userId = createdUsers['hr@gmail.com']._id;
      hrEmp.companyId = company._id;
      hrEmp.companyCode = company.companyCode;
      await hrEmp.save();
    } else {
      hrEmp = await Employee.create({
        employeeCode: 'NV-HR01',
        firstName: 'Huyền',
        lastName: 'Huỳnh Thị Nhật',
        gender: 'Nữ',
        tel: '0901234562',
        email: 'hr@gmail.com',
        address: 'Quận Bình Thạnh, TP. Hồ Chí Minh',
        department: 'Phòng Nhân Sự',
        position: 'Trưởng Phòng Nhân Sự (HR Manager)',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 22000000,
        allowance: 2500000,
        bankName: 'Techcombank',
        bankAccount: '1903847562',
        userId: createdUsers['hr@gmail.com']._id,
        companyId: company._id,
        companyCode: company.companyCode,
      });
    }
    await User.findByIdAndUpdate(createdUsers['hr@gmail.com']._id, { employeeId: hrEmp._id });

    // 3.2 Nhân viên 1: Nguyễn Minh Quân (Senior IT Developer)
    let nv1Emp = await Employee.findOne({ email: 'nv1@gmail.com' });
    if (!nv1Emp) {
      nv1Emp = await Employee.findOne({ employeeCode: 'NV-001' });
    }
    if (nv1Emp) {
      nv1Emp.email = 'nv1@gmail.com';
      nv1Emp.firstName = 'Quân';
      nv1Emp.lastName = 'Nguyễn Minh';
      nv1Emp.department = 'Phòng Kỹ Thuật (IT)';
      nv1Emp.position = 'Senior Back-End Developer';
      nv1Emp.userId = createdUsers['nv1@gmail.com']._id;
      nv1Emp.companyId = company._id;
      nv1Emp.companyCode = company.companyCode;
      await nv1Emp.save();
    } else {
      nv1Emp = await Employee.create({
        employeeCode: 'NV-001',
        firstName: 'Quân',
        lastName: 'Nguyễn Minh',
        gender: 'Nam',
        tel: '0901234561',
        email: 'nv1@gmail.com',
        address: 'Quận 1, TP. Hồ Chí Minh',
        department: 'Phòng Kỹ Thuật (IT)',
        position: 'Senior Back-End Developer',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 25000000,
        allowance: 2000000,
        bankName: 'Vietcombank',
        bankAccount: '1029384751',
        userId: createdUsers['nv1@gmail.com']._id,
        companyId: company._id,
        companyCode: company.companyCode,
      });
    }
    await User.findByIdAndUpdate(createdUsers['nv1@gmail.com']._id, { employeeId: nv1Emp._id });

    // 3.3 Nhân viên 2: Phạm Hải Yến (Marketing Specialist)
    let nv2Emp = await Employee.findOne({ email: 'nv2@gmail.com' });
    if (!nv2Emp) {
      nv2Emp = await Employee.findOne({ employeeCode: 'NV-004' });
    }
    if (nv2Emp) {
      nv2Emp.email = 'nv2@gmail.com';
      nv2Emp.firstName = 'Yến';
      nv2Emp.lastName = 'Phạm Hải';
      nv2Emp.department = 'Phòng Marketing';
      nv2Emp.position = 'Trưởng Nhóm Digital Marketing';
      nv2Emp.userId = createdUsers['nv2@gmail.com']._id;
      nv2Emp.companyId = company._id;
      nv2Emp.companyCode = company.companyCode;
      await nv2Emp.save();
    } else {
      nv2Emp = await Employee.create({
        employeeCode: 'NV-004',
        firstName: 'Yến',
        lastName: 'Phạm Hải',
        gender: 'Nữ',
        tel: '0901234564',
        email: 'nv2@gmail.com',
        address: 'Quận 7, TP. Hồ Chí Minh',
        department: 'Phòng Marketing',
        position: 'Trưởng Nhóm Digital Marketing',
        contractType: 'Toàn thời gian',
        status: 'active',
        baseSalary: 20000000,
        allowance: 1800000,
        bankName: 'VietinBank',
        bankAccount: '1078492018',
        userId: createdUsers['nv2@gmail.com']._id,
        companyId: company._id,
        companyCode: company.companyCode,
      });
    }
    await User.findByIdAndUpdate(createdUsers['nv2@gmail.com']._id, { employeeId: nv2Emp._id });

    console.log('✅ Đã đồng bộ và liên kết Hồ sơ Nhân sự cho HR, NV1 và NV2!');

    // 4. Tạo dữ liệu Chấm công hôm nay (Attendance)
    const today = new Date().toISOString().split('T')[0];
    
    // Xóa điểm danh cũ hôm nay của nv1, nv2, hr nếu có
    await Attendance.deleteMany({
      employeeId: { $in: [hrEmp._id, nv1Emp._id, nv2Emp._id] },
      date: today,
    });

    const checkInTime = new Date();
    checkInTime.setHours(8, 0, 0);

    const checkOutTime = new Date();
    checkOutTime.setHours(17, 30, 0);

    // HR: đã check-in lúc 07:55 AM
    const hrCheckIn = new Date();
    hrCheckIn.setHours(7, 55, 0);
    await Attendance.create({
      employeeId: hrEmp._id,
      employeeCode: hrEmp.employeeCode,
      employeeName: `${hrEmp.lastName} ${hrEmp.firstName}`,
      department: hrEmp.department,
      date: today,
      checkIn: hrCheckIn,
      workHours: 0,
      status: 'on_time',
      note: 'Đúng giờ',
    });

    // NV1: đã check-in và hoàn thành ca làm lúc 17:30
    await Attendance.create({
      employeeId: nv1Emp._id,
      employeeCode: nv1Emp.employeeCode,
      employeeName: `${nv1Emp.lastName} ${nv1Emp.firstName}`,
      department: nv1Emp.department,
      date: today,
      checkIn: checkInTime,
      checkOut: checkOutTime,
      workHours: 8.5,
      status: 'on_time',
      note: 'Hoàn thành ngày làm việc đầy đủ',
    });

    // NV2: ĐỂ TRỐNG (Chưa Check-in) để người dùng có thể test nút "Điểm danh (Check-in)" ngay trên giao diện Cổng Nhân Viên!
    console.log('✅ Đã tạo lượt chấm công: HR (Đang làm việc), NV1 (Đã Check-out), NV2 (Chưa Check-in để test nút)');

    // 5. Tạo dữ liệu Đơn Nghỉ Phép (Leave Request)
    await LeaveRequest.deleteMany({ employeeId: { $in: [nv1Emp._id, nv2Emp._id] } });

    // NV1: 1 đơn đã duyệt
    await LeaveRequest.create({
      employeeId: nv1Emp._id,
      employeeCode: nv1Emp.employeeCode,
      employeeName: `${nv1Emp.lastName} ${nv1Emp.firstName}`,
      department: nv1Emp.department,
      leaveType: 'Làm việc từ xa (WFH)',
      startDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      totalDays: 1,
      reason: 'Bảo trì hệ thống mạng nội bộ tại gia đình.',
      status: 'approved',
      approverNote: 'HR duyệt: Đồng ý WFH',
    });

    // NV2: 1 đơn đang chờ duyệt (Pending) để HR/Admin vào duyệt thử
    await LeaveRequest.create({
      employeeId: nv2Emp._id,
      employeeCode: nv2Emp.employeeCode,
      employeeName: `${nv2Emp.lastName} ${nv2Emp.firstName}`,
      department: nv2Emp.department,
      leaveType: 'Nghỉ phép năm',
      startDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      totalDays: 2,
      reason: 'Có việc hiếu gia đình tại quê.',
      status: 'pending',
    });
    console.log('✅ Đã tạo đơn nghỉ phép: NV1 (Approved), NV2 (Pending chờ duyệt)');

    // 6. Tạo Bảng Lương (Payroll)
    const currentMonth = new Date().toISOString().slice(0, 7);
    await Payroll.deleteMany({
      employeeId: { $in: [hrEmp._id, nv1Emp._id, nv2Emp._id] },
      month: currentMonth,
    });

    const payrollList = [hrEmp, nv1Emp, nv2Emp].map((emp) => {
      const baseSalary = emp.baseSalary;
      const allowance = emp.allowance;
      const insuranceDeduction = Math.round(baseSalary * 0.105);
      const netSalary = baseSalary + allowance - insuranceDeduction;

      return {
        employeeId: emp._id,
        employeeCode: emp.employeeCode,
        employeeName: `${emp.lastName} ${emp.firstName}`,
        department: emp.department,
        month: currentMonth,
        baseSalary,
        standardDays: 22,
        actualDays: 22,
        allowance,
        insuranceDeduction,
        netSalary,
        status: 'approved',
      };
    });

    await Payroll.insertMany(payrollList);
    console.log(`✅ Đã tạo phiếu lương tháng ${currentMonth} cho HR, NV1 và NV2.`);

    console.log('\n=============================================================');
    console.log('🎉 TẠO DỮ LIỆU TÀI KHOẢN ẢO THÀNH CÔNG RỰC RỠ:');
    console.log('=============================================================');
    console.log('1. 👑 TÀI KHOẢN ADMIN:');
    console.log('   - Email:     nha@gmail.com');
    console.log('   - Mật khẩu: 123123');
    console.log('   - Họ tên:   Nguyễn Tấn Nhã');
    console.log('   - Vai trò:   admin (Toàn quyền quản trị Dashboard & Cài đặt)');
    console.log('-------------------------------------------------------------');
    console.log('2. 💼 TÀI KHOẢN QUẢN LÝ NHÂN SỰ (HR):');
    console.log('   - Email:     hr@gmail.com');
    console.log('   - Mật khẩu: 123123');
    console.log('   - Họ tên:   Huỳnh Thị Nhật Huyền');
    console.log('   - Vai trò:   hr (Quản lý hồ sơ nhân sự, duyệt phép, bảng lương)');
    console.log('-------------------------------------------------------------');
    console.log('3. 👤 TÀI KHOẢN NHÂN VIÊN 1:');
    console.log('   - Email:     nv1@gmail.com');
    console.log('   - Mật khẩu: 123123');
    console.log('   - Họ tên:   Nguyễn Minh Quân (Senior IT)');
    console.log('   - Vai trò:   employee (Cổng thông tin nhân viên, chấm công, bảng lương)');
    console.log('-------------------------------------------------------------');
    console.log('4. 👤 TÀI KHOẢN NHÂN VIÊN 2:');
    console.log('   - Email:     nv2@gmail.com');
    console.log('   - Mật khẩu: 123123');
    console.log('   - Họ tên:   Phạm Hải Yến (Marketing)');
    console.log('   - Vai trò:   employee (Chưa điểm danh hôm nay, sẵn sàng test Check-in)');
    console.log('=============================================================\n');

    process.exit(0);
  } catch (err) {
    console.error('❌ Lỗi tạo dữ liệu tài khoản:', err);
    process.exit(1);
  }
}

seedTestAccounts();
