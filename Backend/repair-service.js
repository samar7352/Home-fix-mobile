const mongoose = require('mongoose');

const repairServiceSchema = new mongoose.Schema({
  brand: { type: String, required: true, trim: true, maxlength: 60 },
  model: { type: String, required: true, trim: true, maxlength: 100 },
  modelImage: { type: String, default: '', maxlength: 1000 },
  modelDetails: { type: String, default: '', maxlength: 500 },
  issue: { type: String, required: true, trim: true, maxlength: 120 },
  qualityOptions: {
    type: [{ type: String, enum: ['Normal Quality', 'Superb Quality'] }],
    default: []
  },
  warrantyDetails: { type: String, default: '', maxlength: 1000 },
  price: { type: Number, required: true, min: 0, max: 1000000 },
  discountPercent: { type: Number, default: 0, min: 0, max: 100 },
  previewImage: { type: String, default: '', maxlength: 1000 },
  inStock: { type: Boolean, default: true },
  specialOffer: { type: Boolean, default: false }
}, { timestamps: true });

repairServiceSchema.index({ brand: 1, model: 1, issue: 1 }, { unique: true });

module.exports = mongoose.models.RepairService
  || mongoose.model('RepairService', repairServiceSchema);
