const express = require('express');
const router = express.Router();
const employeeController = require('../controllers/employeeController');
const { protect } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

router.get('/', protect, employeeController.getEmployees);
router.get('/add', protect, employeeController.getAddEmployee);
router.post('/add', protect, upload.single('avatar'), employeeController.createEmployee);
router.get('/view/:id', protect, employeeController.viewEmployee);
router.get('/edit/:id', protect, employeeController.getEditEmployee);
router.post('/edit/:id', protect, upload.single('avatar'), employeeController.updateEmployee);
router.post('/delete/:id', protect, employeeController.deleteEmployee);

module.exports = router;
