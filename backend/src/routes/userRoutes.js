const express = require('express');
const { verifyToken, authorizeRole } = require('../middlewares/authMiddleware');
const {
  getAllEmployees,
  createEmployee,
  updateUserPassword,
  deleteEmployee,
  updateEmployee,
} = require('../controllers/userController');

const router = express.Router();

router.use(verifyToken);

router.get('/', authorizeRole('owner'), getAllEmployees);
router.post('/', authorizeRole('owner'), createEmployee);
router.put('/:id', authorizeRole('owner'), updateEmployee);
router.patch('/:id/password', updateUserPassword);
router.delete('/:id', authorizeRole('owner'), deleteEmployee);

module.exports = router;