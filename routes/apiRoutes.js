const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const employeeController = require('../controllers/employeeController');
const departmentController = require('../controllers/departmentController');
const attendanceController = require('../controllers/attendanceController');
const leaveController = require('../controllers/leaveController');
const payrollController = require('../controllers/payrollController');
const dashboardController = require('../controllers/dashboardController');
const customerController = require('../controllers/customerController');
const paymentController = require('../controllers/paymentController');
const portalController = require('../controllers/portalController');
const companyController = require('../controllers/companyController');
const chatController = require('../controllers/chatController');

const { protect } = require('../middlewares/authMiddleware');
const { canViewCustomers, canManageCustomers, authorize } = require('../middlewares/roleMiddleware');
const upload = require('../middlewares/uploadMiddleware');

// ==========================================
// 1. AUTH REST APIS
// ==========================================
router.post('/auth/register', authController.register);
router.post('/auth/login', authController.login);
router.get('/auth/logout', authController.logout);
router.get('/auth/verify-email/:token', authController.verifyEmail);
router.post('/auth/forgot-password', authController.forgotPassword);
router.post('/auth/reset-password/:token', authController.resetPassword);
router.get('/auth/me', protect, authController.getProfile);
router.put('/auth/me', protect, upload.single('avatar'), authController.updateProfile);

// ==========================================
// 2. DASHBOARD REST APIS
// ==========================================
router.get('/dashboard', protect, dashboardController.getDashboard);

// ==========================================
// 3. EMPLOYEES REST APIS
// ==========================================
router.get('/employees', protect, employeeController.getEmployees);
router.post('/employees', protect, upload.single('avatar'), employeeController.createEmployee);
router.get('/employees/:id', protect, employeeController.viewEmployee);
router.put('/employees/:id', protect, upload.single('avatar'), employeeController.updateEmployee);
router.delete('/employees/:id', protect, employeeController.deleteEmployee);

// ==========================================
// 4. DEPARTMENTS REST APIS
// ==========================================
router.get('/departments', protect, departmentController.getDepartments);
router.post('/departments', protect, departmentController.createDepartment);
router.delete('/departments/:id', protect, departmentController.deleteDepartment);

// ==========================================
// 5. ATTENDANCE REST APIS
// ==========================================
router.get('/attendance', protect, attendanceController.getAttendance);
router.post('/attendance/checkin', protect, attendanceController.checkIn);
router.post('/attendance/checkout/:id', protect, attendanceController.checkOut);

// ==========================================
// 6. LEAVES REST APIS
// ==========================================
router.get('/leaves', protect, leaveController.getLeaves);
router.post('/leaves', protect, leaveController.createLeave);
router.put('/leaves/:id/status', protect, leaveController.updateLeaveStatus);

// ==========================================
// 7. PAYROLL REST APIS
// ==========================================
router.get('/payroll', protect, payrollController.getPayroll);
router.post('/payroll/generate', protect, payrollController.generatePayroll);
router.get('/payroll/:id', protect, payrollController.viewPayslip);
router.post('/payroll/:id/pay', protect, payrollController.payAndSendEmail);

// ==========================================
// 8. CUSTOMERS REST APIS (CHO SPA CLIENT / MOBILE)
// ==========================================
router.get('/customers', protect, canViewCustomers, customerController.getCustomers);
router.get('/customers/search', protect, canViewCustomers, customerController.searchCustomers);
router.post('/customers/search', protect, canViewCustomers, customerController.searchCustomers);
router.get('/customers/:id', protect, canViewCustomers, customerController.viewCustomer);
router.post('/customers', protect, canManageCustomers, upload.single('avatar'), customerController.createCustomer);
router.put('/customers/:id', protect, canManageCustomers, upload.single('avatar'), customerController.updateCustomer);
router.post('/customers/role/:id', protect, canManageCustomers, customerController.changeUserRole);
router.delete('/customers/:id', protect, canManageCustomers, customerController.deleteCustomer);

// ==========================================
// 9. PAYMENT REST APIS (CHỈ DÀNH CHO ADMIN & QUẢN LÝ HR)
// ==========================================
router.get('/payment/packages', protect, authorize('admin', 'hr', 'manager'), paymentController.getPackages);
router.post('/payment/packages', protect, authorize('admin'), paymentController.createPackage);
router.put('/payment/packages/:id', protect, authorize('admin'), paymentController.updatePackage);
router.delete('/payment/packages/:id', protect, authorize('admin'), paymentController.deletePackage);
router.post('/payment/create', protect, authorize('admin', 'hr', 'manager'), paymentController.createPayment);
router.post('/payment/simulate', protect, authorize('admin', 'hr', 'manager'), paymentController.simulatePayment);
router.get('/payment/history', protect, authorize('admin', 'hr', 'manager'), paymentController.getHistory);

// ==========================================
// 10. EMPLOYEE PORTAL REST APIS
// ==========================================
router.get('/portal', protect, portalController.getPortal);
router.post('/portal/check-in', protect, portalController.quickCheckIn);
router.post('/portal/check-out', protect, portalController.quickCheckOut);
router.post('/portal/leave', protect, portalController.submitLeave);
router.post('/portal/profile', protect, upload.single('avatar'), portalController.updateEmployeeProfile);
router.put('/portal/profile', protect, upload.single('avatar'), portalController.updateEmployeeProfile);

// ==========================================
// 11. COMPANIES & SAAS ORGANIZATIONS REST APIS (SUPER ADMIN)
// ==========================================
router.get('/companies', protect, authorize('admin'), companyController.getCompanies);
router.post('/companies', protect, authorize('admin'), companyController.createCompany);
router.put('/companies/:id', protect, authorize('admin'), companyController.updateCompany);
router.post('/companies/:id/toggle-status', protect, authorize('admin'), companyController.toggleCompanyStatus);
router.delete('/companies/:id', protect, authorize('admin'), companyController.deleteCompany);

// ==========================================
// 12. CHAT REST APIS (ADMIN, QUẢN LÝ / HR & NHÂN VIÊN)
// ==========================================
router.get('/chat/messages/:partnerId', protect, authorize('admin', 'hr', 'manager', 'employee'), chatController.getMessages);
router.post('/chat/send', protect, authorize('admin', 'hr', 'manager', 'employee'), chatController.sendMessage);
router.get('/chat/unread', protect, authorize('admin', 'hr', 'manager', 'employee'), chatController.getUnreadCount);

module.exports = router;
