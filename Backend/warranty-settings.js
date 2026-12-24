const mongoose = require('mongoose');

const warrantySettingsSchema = new mongoose.Schema({
  key: { type: String, default: 'default', unique: true },
  superQualityDays: { type: Number, default: 90, min: 1, max: 3650 },
  allowWarrantyAccess: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.models.WarrantySettings
  || mongoose.model('WarrantySettings', warrantySettingsSchema);
