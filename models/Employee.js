const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    employeeCode: {
      type: String,
      required: [true, 'Vui lòng nhập mã nhân viên'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    firstName: {
      type: String,
      required: [true, 'Vui lòng nhập Tên'],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, 'Vui lòng nhập Họ'],
      trim: true,
    },
    gender: {
      type: String,
      enum: ['Nam', 'Nữ', 'Khác'],
      default: 'Nam',
    },
    birthDate: {
      type: Date,
    },
    tel: {
      type: String,
      required: [true, 'Vui lòng nhập Số điện thoại'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Vui lòng nhập Địa chỉ email'],
      lowercase: true,
      trim: true,
    },
    address: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: String,
      required: [true, 'Vui lòng chọn Phòng ban'],
      default: 'Phòng Kỹ Thuật (IT)',
    },
    position: {
      type: String,
      required: [true, 'Vui lòng chọn Chức vụ'],
      default: 'Nhân Viên Chính Thức',
    },
    contractType: {
      type: String,
      enum: ['Toàn thời gian', 'Thử việc', 'Hợp đồng 1 năm', 'Hợp đồng 3 năm', 'Bán thời gian'],
      default: 'Toàn thời gian',
    },
    joinDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['active', 'probation', 'on_leave', 'resigned'],
      default: 'active',
    },
    baseSalary: {
      type: Number,
      required: [true, 'Vui lòng nhập Lương cơ bản'],
      default: 10000000,
    },
    allowance: {
      type: Number,
      default: 1500000,
    },
    bankName: {
      type: String,
      default: 'Vietcombank',
    },
    bankAccount: {
      type: String,
      default: '',
    },
    avatar: {
      type: String,
      default: '',
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: false,
      index: true,
    },
    companyCode: {
      type: String,
      default: 'DEFAULT',
      trim: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Virtual cho họ và tên đầy đủ
employeeSchema.virtual('fullName').get(function () {
  return `${this.lastName} ${this.firstName}`;
});

module.exports = mongoose.model('Employee', employeeSchema);
