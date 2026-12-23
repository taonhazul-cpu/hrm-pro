const mongoose = require('mongoose');

const payrollSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    employeeCode: {
      type: String,
      required: true,
    },
    employeeName: {
      type: String,
      required: true,
    },
    department: {
      type: String,
      default: '',
    },
    month: {
      type: String, // YYYY-MM
      required: true,
      index: true,
    },
    baseSalary: {
      type: Number,
      required: true,
      default: 0,
    },
    standardDays: {
      type: Number,
      default: 22,
    },
    actualDays: {
      type: Number,
      default: 22,
    },
    overtimeHours: {
      type: Number,
      default: 0,
    },
    overtimePay: {
      type: Number,
      default: 0,
    },
    allowance: {
      type: Number,
      default: 1500000,
    },
    bonus: {
      type: Number,
      default: 0,
    },
    insuranceDeduction: {
      type: Number,
      default: 0, // BHXH 10.5%
    },
    otherDeductions: {
      type: Number,
      default: 0,
    },
    netSalary: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['draft', 'approved', 'paid'],
      default: 'draft',
    },
    paidDate: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Payroll', payrollSchema);
