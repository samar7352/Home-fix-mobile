const mongoose = require('mongoose');

const servicePriceSchema = new mongoose.Schema({
  service: { type: String, required: true, unique: true },
  amount: { type: Number, required: true, min: 0, max: 1000000 }
}, { timestamps: true });

module.exports = mongoose.models.ServicePrice
  || mongoose.model('ServicePrice', servicePriceSchema);
