const jwt = require('jsonwebtoken');
const User = require('./user');

async function authenticate(req, res, next) {
  const token = req.cookies.hfmSession;
  if (!token) {
    return res.status(401).json({ message: 'Please log in to continue.' });
  }

  try {
    const session = jwt.verify(token, process.env.SESSION_SECRET);
    const user = await User.findById(session.userId).select('+googleId');
    if (!user) {
      return res.status(401).json({ message: 'Your account could not be found. Please log in again.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
    }
    return next(error);
  }
}

module.exports = authenticate;
