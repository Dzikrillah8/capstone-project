const jwt = require('jsonwebtoken');

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      status: 'fail',
      message: 'Token autentikasi tidak ditemukan.',
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_KEY);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({
      status: 'fail',
      message: 'Token tidak valid atau sesi telah berakhir.',
    });
  }
};

const authorizeRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      status: 'fail',
      message: 'Anda tidak memiliki hak akses untuk tindakan ini.',
    });
  }
  return next();
};

module.exports = { verifyToken, authorizeRole };