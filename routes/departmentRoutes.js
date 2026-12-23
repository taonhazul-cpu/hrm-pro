const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/departmentController');
const { protect } = require('../middlewares/authMiddleware');

router.get('/', protect, departmentController.getDepartments);
router.post('/add', protect, departmentController.createDepartment);
router.post('/delete/:id', protect, departmentController.deleteDepartment);

module.exports = router;
