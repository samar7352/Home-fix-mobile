// Define the fields saved for each HomeFix Mobile account.
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please enter your name.'],
    trim: true,
    maxlength: [80, 'Name must be 80 characters or fewer.']
  },
  phone: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
  },
  address: {
    type: String,
    trim: true,
    maxlength: [500, 'Address must be 500 characters or fewer.'],
    default: ''
  },
  email: {
    type: String,
    lowercase: true,
    trim: true,
    unique: true,
    sparse: true
  },
  passwordHash: {
    type: String,
    select: false
  },
  googleId: {
    type: String,
    unique: true,
    sparse: true,
    select: false
  },
  profilePhoto: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Asset'
  },
  devicePhotos: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Asset'
  }],
  lastLoginAt: {
    type: Date,
    default: null,
    index: true
  },
  failedLoginAttempts: {
    type: Number,
    default: 0,
    select: false
  },
  lockedUntil: {
    type: Date,
    default: null,
    select: false
  }
}, { timestamps: true });

userSchema.pre('validate', function validateLoginMethod() {
  if (!this.googleId && !this.phone && !this.email) {
    this.invalidate('email', 'A phone number or email address is required.');
  }
  if (this.isNew && !this.googleId && !this.passwordHash) {
    this.invalidate('passwordHash', 'A password is required for password accounts.');
  }
  if (this.googleId && !this.email) {
    this.invalidate('email', 'Google accounts must have a verified email address.');
  }
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
