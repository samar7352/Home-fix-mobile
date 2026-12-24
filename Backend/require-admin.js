const { clerkClient, verifyToken } = require('@clerk/express');

function extractBearerToken(req) {
  const authorization = req.get('authorization');
  const match = typeof authorization === 'string'
    ? /^Bearer\s+([^\s,]+)$/i.exec(authorization.trim())
    : null;
  return match ? match[1] : null;
}

function hasAdminRole(sessionClaims) {
  const role = sessionClaims?.metadata?.role;
  return typeof role === 'string' && role.toLowerCase() === 'admin';
}

async function requireAdmin(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Please sign in with an authorized Clerk account.' });
  }

  let sessionClaims;
  try {
    sessionClaims = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY });
  } catch (error) {
    if (error.name === 'TokenVerificationError') {
      return res.status(401).json({ message: 'Please sign in with an authorized Clerk account.' });
    }
    return next(error);
  }

  const userId = sessionClaims.sub;
  if (!userId) {
    return res.status(401).json({ message: 'Please sign in with an authorized Clerk account.' });
  }

  if (!hasAdminRole(sessionClaims)) {
    return res.status(403).json({ message: 'This Clerk account does not have the Admin role.' });
  }

  try {
    const user = await clerkClient.users.getUser(userId);
    req.clerkUser = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { extractBearerToken, hasAdminRole, requireAdmin };
