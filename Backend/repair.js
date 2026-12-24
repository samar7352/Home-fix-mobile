const mongoose = require('mongoose');

const repairSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  customerName: { type: String, required: true, maxlength: 80 },
  phone: { type: String, required: true, maxlength: 15 },
  reference: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  brand: { type: String, required: true, maxlength: 60 },
  model: { type: String, required: true, maxlength: 100 },
  issue: { type: String, required: true, maxlength: 1218 },
  issues: {
    type: [{ type: String, maxlength: 120 }],
    default: [],
    validate: {
      validator: values => values.length <= 10,
      message: 'A repair request can include up to 10 services.'
    }
  },
  address: { type: String, required: true, maxlength: 500 },
  slot: { type: String, required: true, maxlength: 100 },
  status: {
    type: String,
    enum: ['Request received', 'Confirmed', 'In progress', 'Ready for pickup', 'Completed', 'Cancelled', 'Repair declined'],
    default: 'Request received'
  },
  deliveryFee: { type: Number, default: null, min: 0, max: 1000000 },
  partsFee: { type: Number, default: null, min: 0, max: 1000000 },
  technicianFee: { type: Number, default: null, min: 0, max: 1000000 },
  technicianName: { type: String, default: '', maxlength: 80 },
  technicianPhone: { type: String, default: '', maxlength: 15 },
  amount: { type: Number, default: 0, min: 0, max: 1000000 },
  completedAt: { type: Date, default: null },
  warrantyQuality: {
    type: String,
    enum: ['', 'Super Quality', 'Good Quality'],
    default: ''
  },
  warrantyDays: { type: Number, default: 0, min: 0, max: 3650 },
  warrantyTerms: { type: String, default: '', maxlength: 500 },
  warrantyId: { type: String, default: undefined, unique: true, sparse: true },
  warrantyExpiresAt: { type: Date, default: null },
  warrantyReleasedAt: { type: Date, default: null },
  paymentStatus: { type: String, enum: ['unpaid', 'paid'], default: 'unpaid' },
  paymentOrderId: { type: String, default: '' },
  paymentOrderPurpose: { type: String, enum: ['repair', 'inspection'], default: 'repair' },
  paymentId: { type: String, default: '' },
  inspectionFeeDue: { type: Boolean, default: false },
  inspectionFeePaid: { type: Boolean, default: false },
  feedbackToken: { type: String, default: '' },
  feedbackSmsStatus: { type: String, enum: ['', 'pending', 'sent', 'not_configured', 'failed'], default: '' },
  feedbackRating: { type: Number, min: 1, max: 5, default: null },
  feedbackComment: { type: String, maxlength: 1000, default: '' },
  feedbackAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.models.Repair || mongoose.model('Repair', repairSchema);
