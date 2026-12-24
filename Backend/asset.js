const mongoose = require('mongoose');

const assetSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required() {
      return this.kind !== 'portfolio';
    },
    index: true
  },
  kind: {
    type: String,
    enum: ['profile', 'device', 'portfolio'],
    required: true
  },
  mimeType: {
    type: String,
    enum: ['image/jpeg', 'image/png', 'image/webp'],
    required: true
  },
  data: {
    type: Buffer,
    required: true,
    select: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.models.Asset || mongoose.model('Asset', assetSchema);
