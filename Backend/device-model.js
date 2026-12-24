const mongoose = require('mongoose');

const deviceModelSchema = new mongoose.Schema({
  brand: { type: String, required: true, trim: true, maxlength: 60 },
  model: { type: String, required: true, trim: true, maxlength: 100 },
  imageUrl: { type: String, required: true, maxlength: 1000 }
}, { timestamps: true });

deviceModelSchema.index({ brand: 1, model: 1 }, { unique: true });

module.exports = mongoose.models.DeviceModel
  || mongoose.model('DeviceModel', deviceModelSchema);
