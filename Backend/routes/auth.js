const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { OAuth2Client } = require('google-auth-library');
const PasswordReset = require('../password-reset');
const User = require('../user');
const requestRateLimit = require('../request-rate-limit');

const router = express.Router();
const cookieName = 'hfmSession';
const googleClient = new OAuth2Client();
const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000
};
const loginLimiter = requestRateLimit({
  name: 'auth-login',
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many sign-in attempts. Please wait a little and try again.'
});
const resetRequestLimiter = requestRateLimit({
  name: 'password-reset-request',
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many code requests. Please wait before requesting another one.'
});
const resetVerifyLimiter = requestRateLimit({
  name: 'password-reset-verify',
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many verification attempts. Please wait and request a new code.'
});

function normalizePhone(phone) {
  return phone.replace(/\D/g, '');
}

function createSession(user, res) {
  const token = jwt.sign(
    { userId: user.id },
    process.env.SESSION_SECRET,
    { expiresIn: '7d' }
  );
  res.cookie(cookieName, token, cookieOptions);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone || '',
    address: user.address || '',
    email: user.email || '',
    profilePhotoUrl: user.profilePhoto ? `/api/account/assets/${user.profilePhoto}` : ''
  };
}

function passwordIsValid(password) {
  return typeof password === 'string'
    && password.length >= 8
    && Buffer.byteLength(password, 'utf8') <= 72;
}

function createMailer() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD || !SMTP_FROM) {
    return null;
  }
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD }
  });
}

function validRecoveryPhone(phone) {
  return typeof phone === 'string'
    && /^[0-9+()\s-]{10,20}$/.test(phone)
    && phone.replace(/\D/g, '').length >= 10
    && phone.replace(/\D/g, '').length <= 15;
}

async function sendRecoverySms(phone, code) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM_NUMBER) {
    throw new Error('SMS password recovery is not configured.');
  }
  const digits = normalizePhone(phone);
  const destination = digits.length === 10 ? `+91${digits}` : `+${digits}`;
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(TWILIO_ACCOUNT_SID)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        From: TWILIO_FROM_NUMBER,
        To: destination,
        Body: `Your HomeFix Mobile password reset code is ${code}. It expires in 10 minutes.`
      })
    }
  );
  if (!response.ok) {
    throw new Error(`SMS provider rejected the recovery message (HTTP ${response.status}).`);
  }
}

// Create an account and immediately sign it in.
router.post('/signup', async (req, res, next) => {
  try {
    const { name, phone, email = '', password } = req.body || {};

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Please enter your name.' });
    }
    if (typeof phone !== 'string' || !/^[0-9+()\s-]{10,20}$/.test(phone)) {
      return res.status(400).json({ message: 'Enter a valid phone number.' });
    }
    if (typeof email !== 'string' || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return res.status(400).json({ message: 'Enter a valid email address, or leave it blank.' });
    }
    if (!passwordIsValid(password)) {
      return res.status(400).json({ message: 'Password must be at least 8 characters and no more than 72 bytes.' });
    }

    const normalizedPhone = normalizePhone(phone);
    if (normalizedPhone.length < 10 || normalizedPhone.length > 15) {
      return res.status(400).json({ message: 'Phone number must contain 10 to 15 digits.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({
      $or: [
        { phone: normalizedPhone },
        ...(normalizedEmail ? [{ email: normalizedEmail }] : [])
      ]
    });
    if (existingUser) {
      const message = existingUser.phone === normalizedPhone
        ? 'An account with this phone number already exists. Please sign in.'
        : 'An account with this email already exists. Please sign in.';
      return res.status(409).json({ message });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: name.trim(),
      phone: normalizedPhone,
      email: normalizedEmail || undefined,
      passwordHash,
      lastLoginAt: new Date()
    });

    createSession(user, res);
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      const field = error.keyPattern && error.keyPattern.email ? 'email' : 'phone number';
      return res.status(409).json({ message: `An account with this ${field} already exists. Please sign in.` });
    }
    if (error.name === 'ValidationError') {
      const firstError = Object.values(error.errors)[0];
      return res.status(400).json({ message: firstError.message });
    }
    return next(error);
  }
});

// Check the account lock before allowing password-based sign-in.
router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { phone, password } = req.body || {};
    if (typeof phone !== 'string' || !phone.trim()) {
      return res.status(400).json({ message: 'Enter your phone number or email address.' });
    }
    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Please enter your password.' });
    }

    const identifier = phone.trim().toLowerCase();
    const accountQuery = identifier.includes('@')
      ? { email: identifier }
      : { phone: normalizePhone(identifier) };
    const user = await User.findOne(accountQuery).select('+passwordHash +lockedUntil');
    if (!user || !user.passwordHash) {
      return res.status(401).json({ message: 'Phone/email or password is incorrect.' });
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return res.status(423).json({ message: 'Your account is temporarily locked after several unsuccessful attempts. Try again in 15 minutes or reset your password.' });
    }
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      const failedLogin = await User.findByIdAndUpdate(
        user._id,
        [
          { $set: { failedLoginAttempts: { $add: [{ $ifNull: ['$failedLoginAttempts', 0] }, 1] } } },
          {
            $set: {
              lockedUntil: {
                $cond: [
                  { $gte: ['$failedLoginAttempts', 5] },
                  new Date(Date.now() + 15 * 60 * 1000),
                  '$lockedUntil'
                ]
              }
            }
          }
        ],
        { new: true, updatePipeline: true }
      ).select('+failedLoginAttempts +lockedUntil');
      if (failedLogin && failedLogin.lockedUntil && failedLogin.lockedUntil > new Date()) {
        return res.status(423).json({ message: 'Your account is temporarily locked after several unsuccessful attempts. Try again in 15 minutes or reset your password.' });
      }
      return res.status(401).json({ message: 'Phone/email or password is incorrect.' });
    }

    await User.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } }
    );
    createSession(user, res);
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

// Expose only the public OAuth client identifier to the browser.
router.get('/config', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY || '',
    clerkJwtTemplate: process.env.CLERK_JWT_TEMPLATE || 'SamarAnwar'
  });
});

// Verify the Google ID token server-side before creating a local session.
router.post('/google', loginLimiter, async (req, res, next) => {
  try {
    const { credential } = req.body || {};
    if (typeof credential !== 'string' || !credential || !process.env.GOOGLE_CLIENT_ID) {
      return res.status(400).json({ message: 'Google sign-in is not configured or the credential is missing.' });
    }

    let claims;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID
      });
      claims = ticket.getPayload();
    } catch {
      return res.status(401).json({ message: 'Google could not verify this sign-in. Please try again.' });
    }
    if (!claims
      || !claims.sub
      || claims.email_verified !== true
      || !claims.email) {
      return res.status(401).json({ message: 'Google could not verify this sign-in. Please try again.' });
    }

    const email = claims.email.trim().toLowerCase();
    let user = await User.findOne({ $or: [{ googleId: claims.sub }, { email }] }).select('+googleId');
    if (user && user.googleId && user.googleId !== claims.sub) {
      return res.status(409).json({ message: 'This email is already linked to a different Google account. Please sign in another way.' });
    }
    if (!user) {
      user = await User.create({
        name: String(claims.name || email.split('@')[0]).slice(0, 80),
        email,
        googleId: claims.sub
      });
    } else if (!user.googleId) {
      user.googleId = claims.sub;
    }

    user.lastLoginAt = new Date();
    await user.save();
    createSession(user, res);
    return res.json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This Google account is already linked. Please sign in again.' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: Object.values(error.errors)[0].message });
    }
    return next(error);
  }
});

// Return the same response for existing and unknown addresses to prevent account discovery.
router.post('/forgot-password', resetRequestLimiter, async (req, res, next) => {
  try {
    const identifier = typeof req.body?.identifier === 'string'
      ? req.body.identifier.trim()
      : typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    const isPhone = validRecoveryPhone(identifier);
    if (!isEmail && !isPhone) {
      return res.status(400).json({ message: 'Enter a valid email address or phone number.' });
    }
    const mailer = isEmail ? createMailer() : null;
    const smsConfigured = Boolean(
      process.env.TWILIO_ACCOUNT_SID
      && process.env.TWILIO_AUTH_TOKEN
      && process.env.TWILIO_FROM_NUMBER
    );
    if ((isEmail && !mailer) || (isPhone && !smsConfigured)) {
      return res.status(503).json({
        message: isEmail
          ? 'Email recovery is not configured yet. Please call 6202128791 for help.'
          : 'SMS recovery is not configured yet. Please call 6202128791 for help.'
      });
    }

    const normalizedIdentifier = isEmail
      ? identifier.toLowerCase()
      : normalizePhone(identifier);
    const user = await User.findOne(isEmail ? { email: normalizedIdentifier } : { phone: normalizedIdentifier });
    if (user) {
      const previous = await PasswordReset.findOne({ user: user._id });
      if (!previous || Date.now() - previous.updatedAt.getTime() >= 60 * 1000) {
        const code = String(crypto.randomInt(100000, 1000000));
        const codeHash = await bcrypt.hash(code, 10);
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
        await PasswordReset.findOneAndUpdate(
          { user: user._id },
          { $set: { codeHash, attempts: 0, expiresAt } },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        try {
          if (isEmail) {
            await mailer.sendMail({
              from: process.env.SMTP_FROM,
              to: user.email,
              subject: 'Your HomeFix Mobile password reset code',
              text: `Your verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`
            });
          } else {
            await sendRecoverySms(user.phone, code);
          }
        } catch (error) {
          await PasswordReset.deleteOne({ user: user._id });
          return next(error);
        }
      }
    }

    return res.status(202).json({
      message: 'If an account exists for that contact, a verification code has been sent. Check your email or messages.'
    });
  } catch (error) {
    return next(error);
  }
});

// A code expires after ten minutes and permits five guesses; users may request a new code after a short cooldown.
router.post('/reset-password', resetVerifyLimiter, async (req, res, next) => {
  try {
    const { code, password } = req.body || {};
    const identifier = typeof req.body?.identifier === 'string'
      ? req.body.identifier.trim()
      : typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    const isPhone = validRecoveryPhone(identifier);
    const normalizedIdentifier = isEmail ? identifier.toLowerCase() : normalizePhone(identifier);
    if ((!isEmail && !isPhone)
      || typeof code !== 'string'
      || !/^\d{6}$/.test(code)
      || !passwordIsValid(password)) {
      return res.status(400).json({ message: 'Enter your email or phone, six-digit code, and a password of at least 8 characters.' });
    }

    const user = await User.findOne(isEmail ? { email: normalizedIdentifier } : { phone: normalizedIdentifier });
    if (!user) {
      return res.status(400).json({ message: 'The code is invalid or expired. Request a new code and try again.' });
    }
    const challenge = await PasswordReset.findOneAndUpdate(
      { user: user._id, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } },
      { $inc: { attempts: 1 } },
      { new: true }
    );
    if (!challenge || !(await bcrypt.compare(code, challenge.codeHash))) {
      return res.status(400).json({ message: 'The code is invalid or expired. Request a new code and try again.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordHash, failedLoginAttempts: 0, lockedUntil: null } }
    );
    await PasswordReset.deleteOne({ _id: challenge._id });
    return res.json({ message: 'Your password has been updated. You can now sign in.' });
  } catch (error) {
    return next(error);
  }
});

// Remove the session cookie when the user logs out.
router.post('/logout', (req, res) => {
  res.clearCookie(cookieName, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production'
  });
  res.json({ message: 'You have been logged out.' });
});

// Verify the session cookie and return safe, public account details.
router.get('/me', async (req, res, next) => {
  try {
    const token = req.cookies[cookieName];
    if (!token) {
      return res.status(401).json({ message: 'Please log in to view your account.' });
    }

    const session = jwt.verify(token, process.env.SESSION_SECRET);
    const user = await User.findById(session.userId);
    if (!user) {
      return res.status(401).json({ message: 'Your account could not be found. Please log in again.' });
    }

    return res.json({ user: publicUser(user) });
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
    }
    return next(error);
  }
});

module.exports = router;
