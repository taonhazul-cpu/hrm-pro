const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    deptCode: {
      type: String,
      required: [true, 'Vui lòng nhập mã phòng ban'],
      uppercase: true,
      trim: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: false,
    },
    companyCode: {
      type: String,
      default: 'DEFAULT',
      trim: true,
    },
    deptName: {
      type: String,
      required: [true, 'Vui lòng nhập tên phòng ban'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    managerName: {
      type: String,
      default: 'Chưa bổ nhiệm',
      trim: true,
    },
    budget: {
      type: Number,
      default: 0,
    },
    location: {
      type: String,
      default: 'Trụ sở chính',
      trim: true,
    },
    color: {
      type: String,
      default: 'primary',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Department', departmentSchema);
