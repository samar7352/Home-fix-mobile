const mongoose = require('mongoose');

const rateLimitSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true
  },
  count: {
    type: Number,
    required: true,
    default: 0
  },
  expiresAt: {
    type: Date,
    required: true,
    expires: 0
  }
}, { versionKey: false });

module.exports = mongoose.models.RateLimit || mongoose.model('RateLimit', rateLimitSchema);
