const express = require('express');
const router = express.Router();
const companyController = require('../controllers/companyController');
const { protect } = require('../middlewares/authMiddleware');
const { authorize } = require('../middlewares/roleMiddleware');

// Chỉ dành cho Admin Quản Trị Web (Super Admin)
router.use(protect);
router.use(authorize('admin'));

router.get('/', companyController.getCompanies);
router.get('/api/:id/details', companyController.getCompanyDetails);
router.post('/add', companyController.createCompany);
router.post('/edit/:id', companyController.updateCompany);
router.post('/toggle-status/:id', companyController.toggleCompanyStatus);
router.post('/reset-manager-password/:id', companyController.resetManagerPassword);
router.post('/delete/:id', companyController.deleteCompany);

module.exports = router;
