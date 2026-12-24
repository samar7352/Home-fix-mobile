const crypto = require('crypto');
const express = require('express');
const Repair = require('../repair');
const ContactMessage = require('../contact-message');
const RepairService = require('../repair-service');
const DeviceModel = require('../device-model');
const WarrantySettings = require('../warranty-settings');
const { qualityOptionsForIssue } = require('../utils/catalog-issues');
const { normalizeRepairIssues, validRepairIssues } = require('../utils/repair-issues');
const requestRateLimit = require('../request-rate-limit');
const { modelsForBrand } = require('../utils/device-catalog');

const router = express.Router();
const bookingLimiter = requestRateLimit({
  name: 'public-booking',
  windowMs: 15 * 60 * 1000,
  limit: 8,
  message: 'Too many booking requests. Please wait before trying again.'
});
const contactLimiter = requestRateLimit({
  name: 'public-contact',
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many messages. Please wait before sending another.'
});
const trackingLimiter = requestRateLimit({
  name: 'public-tracking',
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Too many tracking attempts. Please wait before trying again.'
});
const paymentLimiter = requestRateLimit({
  name: 'repair-payment',
  windowMs: 15 * 60 * 1000,
  limit: 8,
  message: 'Too many payment attempts. Please wait before trying again.'
});
const feedbackLimiter = requestRateLimit({
  name: 'repair-feedback',
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many feedback submissions. Please wait before trying again.'
});
const screenWarrantyTerms = 'Warranty is void if opened by unauthorized technicians or if physically damaged.';

// Expose only catalog brands and model details needed by the public device selector.
router.get('/devices', async (req, res, next) => {
  try {
    const [serviceBrands, modelImageBrands] = await Promise.all([
      RepairService.distinct('brand'),
      DeviceModel.distinct('brand')
    ]);
    const brands = [...new Set([...serviceBrands, ...modelImageBrands])]
      .filter(brand => brand !== 'Google')
      .sort((a, b) => a.localeCompare(b));
    return res.json({ brands });
  } catch (error) {
    return next(error);
  }
});

router.get('/devices/:brand', async (req, res, next) => {
  try {
    const brand = req.params.brand.trim();
    if (!brand || brand.length > 60) {
      return res.status(400).json({ message: 'Choose a valid phone brand.' });
    }
    const [modelImages, services] = await Promise.all([
      DeviceModel.find({ brand }).select('model imageUrl').sort({ model: 1 }).lean(),
      RepairService.find({ brand })
        .select('brand model modelImage modelDetails previewImage')
        .sort({ model: 1 })
        .lean()
    ]);
    const configuredImages = modelImages.map(({ model, imageUrl }) => ({ model, modelImage: imageUrl }));
    return res.json({ brand, models: modelsForBrand([...configuredImages, ...services]) });
  } catch (error) {
    return next(error);
  }
});

async function getWarrantySettings() {
  return WarrantySettings.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { superQualityDays: 90, allowWarrantyAccess: true } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
}

function validPhone(phone) {
  return typeof phone === 'string'
    && /^[0-9+()\s-]{10,20}$/.test(phone)
    && phone.replace(/\D/g, '').length >= 10
    && phone.replace(/\D/g, '').length <= 15;
}

// Return only the configured details for one public repair selection.
router.get('/services/options', async (req, res, next) => {
  try {
    const services = await RepairService.find().select('brand model issue qualityOptions').lean();
    return res.json({
      services: services.map(({ brand, model, issue, qualityOptions }) => ({
        brand,
        model,
        issue,
        qualityOptions: qualityOptionsForIssue(issue, qualityOptions)
      }))
    });
  } catch (error) {
    return next(error);
  }
});

// Return the public pricing and availability details for one selected device.
router.get('/services/catalog', async (req, res, next) => {
  try {
    const { brand, model } = req.query;
    if (typeof brand !== 'string' || typeof model !== 'string'
      || !brand.trim() || !model.trim() || brand.trim().length > 60 || model.trim().length > 100) {
      return res.status(400).json({ message: 'Choose a valid phone brand and model.' });
    }

    const services = await RepairService.find({
      brand: brand.trim(),
      model: model.trim()
    })
      .select('brand model issue qualityOptions warrantyDetails price discountPercent inStock specialOffer previewImage')
      .sort({ issue: 1 })
      .lean();
    return res.json({
      brand: brand.trim(),
      model: model.trim(),
      services: services.map(service => ({
        ...service,
        qualityOptions: qualityOptionsForIssue(service.issue, service.qualityOptions)
      }))
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/services', async (req, res, next) => {
  try {
    const { brand, model, issue } = req.query;
    if ([brand, model, issue].some(value => typeof value !== 'string' || !value.trim())
      || brand.trim().length > 60 || model.trim().length > 100 || issue.trim().length > 120) {
      return res.status(400).json({ message: 'Choose a valid brand, model, and repair issue.' });
    }
    const service = await RepairService.findOne({
      brand: brand.trim(),
      model: model.trim(),
      issue: issue.trim()
    }).select('brand model issue qualityOptions warrantyDetails price discountPercent previewImage inStock specialOffer').lean();
    if (service) {
      service.qualityOptions = qualityOptionsForIssue(service.issue, service.qualityOptions);
    }
    return res.json({ service });
  } catch (error) {
    return next(error);
  }
});

router.post('/repairs', bookingLimiter, async (req, res, next) => {
  try {
    const { name, phone, brand, model, issue, issues, address, slot, warrantyQuality } = req.body || {};
    const requestedIssues = normalizeRepairIssues(issue, issues);
    if (!requestedIssues) {
      return res.status(400).json({ message: 'Choose between 1 and 10 valid repair services.' });
    }
    if (!validRepairIssues(requestedIssues)) {
      return res.status(400).json({ message: 'Choose a valid repair service.' });
    }
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
      return res.status(400).json({ message: 'Enter a valid name.' });
    }
    if (!validPhone(phone)) {
      return res.status(400).json({ message: 'Enter a valid contact phone number.' });
    }
    for (const [value, label, maximum] of [
      [brand, 'brand', 60],
      [model, 'model', 100],
      [address, 'address', 500],
      [slot, 'preferred visit time', 100]
    ]) {
      if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) {
        return res.status(400).json({ message: `Enter a valid ${label}.` });
      }
    }
    const screenRepair = requestedIssues.some(item => ['Screen & display', 'Screen Replacement'].includes(item));
    if ((requestedIssues.includes('Screen & display')
      && !['Super Quality', 'Good Quality'].includes(warrantyQuality))
      || (screenRepair && warrantyQuality && !['Super Quality', 'Good Quality'].includes(warrantyQuality))
      || (!screenRepair && warrantyQuality)) {
      return res.status(400).json({ message: 'Choose a screen quality only for screen and display repairs.' });
    }

    const normalizedPhone = phone.replace(/\D/g, '');
    const warrantySettings = screenRepair && warrantyQuality
      ? await getWarrantySettings()
      : null;
    const repair = await Repair.create({
      customerName: name.trim(),
      phone: normalizedPhone,
      reference: `HF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      brand: brand.trim(),
      model: model.trim(),
      issue: requestedIssues.join(', '),
      issues: requestedIssues,
      address: address.trim(),
      slot: slot.trim(),
      warrantyQuality: warrantyQuality || '',
      warrantyDays: warrantyQuality === 'Super Quality' ? warrantySettings.superQualityDays : 0,
      warrantyTerms: warrantyQuality === 'Super Quality' ? screenWarrantyTerms : ''
    });
    return res.status(201).json({
      repair: {
        reference: repair.reference,
        status: repair.status,
        brand: repair.brand,
        model: repair.model,
        issue: repair.issue,
        issues: repair.issues,
        warrantyQuality: repair.warrantyQuality,
        warrantyDays: repair.warrantyDays,
        slot: repair.slot,
        createdAt: repair.createdAt,
        deliveryFee: repair.deliveryFee,
        partsFee: repair.partsFee,
        technicianFee: repair.technicianFee,
        amount: repair.amount
      }
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'We could not assign a repair reference. Please submit your request again.' });
    }
    return next(error);
  }
});

router.get('/warranty-options', async (req, res, next) => {
  try {
    const settings = await getWarrantySettings();
    return res.json({
      settings: {
        superQualityDays: settings.superQualityDays,
        allowWarrantyAccess: settings.allowWarrantyAccess
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/repairs/:reference', trackingLimiter, async (req, res, next) => {
  try {
    const reference = typeof req.params.reference === 'string' ? req.params.reference.trim().toUpperCase() : '';
    const phone = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '') : '';
    if (!/^HF-[A-F0-9]{8}$/.test(reference) || phone.length < 10 || phone.length > 15) {
      return res.status(400).json({ message: 'Enter a valid booking reference and phone number.' });
    }
    const repair = await Repair.findOne({ reference, phone })
      .select('reference customerName brand model issue issues address slot status deliveryFee partsFee technicianFee technicianName technicianPhone amount createdAt updatedAt completedAt warrantyQuality warrantyDays warrantyTerms warrantyId warrantyExpiresAt warrantyReleasedAt paymentStatus inspectionFeeDue inspectionFeePaid');
    if (!repair) {
      return res.status(404).json({ message: 'No matching request was found. Check the reference and phone number.' });
    }
    return res.json({ repair });
  } catch (error) {
    return next(error);
  }
});

router.post('/repairs/:reference/lookup', trackingLimiter, async (req, res, next) => {
  try {
    const reference = typeof req.params.reference === 'string' ? req.params.reference.trim().toUpperCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    if (!/^HF-[A-F0-9]{8}$/.test(reference) || phone.length < 10 || phone.length > 15) {
      return res.status(400).json({ message: 'Enter a valid booking reference and phone number.' });
    }
    const repair = await Repair.findOne({ reference, phone })
      .select('reference customerName brand model issue issues address slot status deliveryFee partsFee technicianFee technicianName technicianPhone amount createdAt updatedAt completedAt warrantyQuality warrantyDays warrantyTerms warrantyId warrantyExpiresAt warrantyReleasedAt paymentStatus inspectionFeeDue inspectionFeePaid');
    if (!repair) {
      return res.status(404).json({ message: 'No matching request was found. Check the reference and phone number.' });
    }
    return res.json({ repair });
  } catch (error) {
    return next(error);
  }
});

router.post('/repairs/:reference/payment/order', paymentLimiter, async (req, res, next) => {
  try {
    const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;
    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ message: 'Online payment is not configured yet. Please contact our team to arrange payment.' });
    }
    const reference = req.params.reference.trim().toUpperCase();
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    if (!/^HF-[A-F0-9]{8}$/.test(reference) || phone.length < 10 || phone.length > 15) {
      return res.status(400).json({ message: 'Enter a valid booking reference and phone number.' });
    }
    const repair = await Repair.findOne({ reference, phone });
    if (!repair) {
      return res.status(404).json({ message: 'No matching request was found. Check the reference and phone number.' });
    }
    if (repair.status === 'Cancelled') {
      return res.status(409).json({ message: 'Payment is unavailable for a cancelled booking.' });
    }
    const inspectionPayment = repair.status === 'Repair declined'
      && repair.inspectionFeeDue
      && !repair.inspectionFeePaid;
    if (repair.status === 'Repair declined' && !inspectionPayment) {
      return res.status(409).json({ message: 'There is no outstanding inspection fee for this booking.' });
    }
    let total = 99;
    const purpose = inspectionPayment ? 'inspection' : 'repair';
    if (!inspectionPayment) {
      if (repair.paymentStatus === 'paid') {
        return res.status(409).json({ message: 'This repair quote has already been paid.' });
      }
      const fees = [repair.deliveryFee, repair.partsFee, repair.technicianFee];
      if (!fees.every(Number.isFinite)) {
        return res.status(409).json({ message: 'Payment will be available after the team confirms all repair fees.' });
      }
      total = fees.reduce((sum, fee) => sum + fee, 0);
      if (!Number.isSafeInteger(total) || total < 1 || total > 1000000 || repair.amount !== total) {
        return res.status(409).json({ message: 'The confirmed repair quote is not ready for online payment.' });
      }
    }

    let order;
    if (repair.paymentOrderId && repair.paymentOrderPurpose === purpose) {
      const existing = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(repair.paymentOrderId)}`, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64')}`
        }
      });
      if (existing.ok) {
        const existingOrder = await existing.json();
        if (existingOrder.amount === total * 100 && existingOrder.status === 'created') order = existingOrder;
      }
    }
    if (!order) {
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: total * 100,
          currency: 'INR',
          receipt: repair.reference,
          notes: { repairReference: repair.reference, purpose }
        })
      });
      if (!response.ok) {
        return res.status(502).json({ message: 'The payment provider could not prepare checkout. Please try again or contact our team.' });
      }
      order = await response.json();
    }
    if (typeof order.id !== 'string' || order.amount !== total * 100 || order.currency !== 'INR') {
      return res.status(502).json({ message: 'The payment provider returned an invalid checkout order.' });
    }
    repair.paymentOrderId = order.id;
    repair.paymentOrderPurpose = purpose;
    await repair.save();
    return res.json({
      keyId: RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      purpose,
      customerName: repair.customerName,
      phone: repair.phone,
      repairReference: repair.reference
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/repairs/:reference/payment/verify', paymentLimiter, async (req, res, next) => {
  try {
    const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;
    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ message: 'Online payment is not configured yet.' });
    }
    const reference = req.params.reference.trim().toUpperCase();
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    if (!/^HF-[A-F0-9]{8}$/.test(reference) || phone.length < 10 || phone.length > 15
      || typeof orderId !== 'string' || typeof paymentId !== 'string'
      || typeof signature !== 'string' || !/^[a-f\d]{64}$/i.test(signature)) {
      return res.status(400).json({ message: 'The payment confirmation is incomplete or invalid.' });
    }
    const repair = await Repair.findOne({ reference, phone });
    if (!repair || repair.paymentOrderId !== orderId) {
      return res.status(404).json({ message: 'The payment order could not be matched to this booking.' });
    }
    if (repair.status === 'Cancelled') {
      return res.status(409).json({ message: 'Payment cannot be confirmed for a cancelled booking. Contact our team for assistance.' });
    }
    const purpose = repair.paymentOrderPurpose;
    const inspectionPayment = purpose === 'inspection';
    if (inspectionPayment
      ? repair.status !== 'Repair declined' || !repair.inspectionFeeDue
      : repair.status === 'Repair declined' || repair.paymentStatus === 'paid') {
      return res.status(409).json({ message: 'This payment is no longer due for the booking.' });
    }
    const expectedSignature = crypto.createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest();
    const receivedSignature = Buffer.from(signature, 'hex');
    if (receivedSignature.length !== expectedSignature.length
      || !crypto.timingSafeEqual(receivedSignature, expectedSignature)) {
      return res.status(400).json({ message: 'The payment could not be verified. Please contact our team before trying again.' });
    }
    const alreadyPaid = inspectionPayment ? repair.inspectionFeePaid : repair.paymentStatus === 'paid';
    if (!alreadyPaid) {
      const paymentResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64')}`
        }
      });
      if (!paymentResponse.ok) {
        return res.status(502).json({ message: 'The payment provider could not confirm the transaction. Please try again shortly.' });
      }
      const payment = await paymentResponse.json();
      const expectedAmount = inspectionPayment
        ? 99
        : repair.deliveryFee + repair.partsFee + repair.technicianFee;
      if (payment.id !== paymentId || payment.order_id !== orderId || payment.amount !== expectedAmount * 100
        || payment.currency !== 'INR' || payment.status !== 'captured') {
        return res.status(409).json({ message: 'The provider has not confirmed a captured payment for this quote yet.' });
      }
      if (inspectionPayment) {
        repair.inspectionFeePaid = true;
      } else {
        repair.paymentStatus = 'paid';
      }
      repair.paymentId = paymentId;
      await repair.save();
    } else if (repair.paymentId !== paymentId) {
      return res.status(409).json({ message: 'This booking has already been paid using another transaction.' });
    }
    return res.json({
      message: 'Payment confirmed. Thank you!',
      paymentStatus: repair.paymentStatus,
      inspectionFeePaid: repair.inspectionFeePaid
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/warranties/:warrantyId', trackingLimiter, async (req, res, next) => {
  try {
    const settings = await getWarrantySettings();
    if (!settings.allowWarrantyAccess) {
      return res.status(403).json({ message: 'Warranty form access is temporarily unavailable. Please contact HomeFix Mobile.' });
    }
    const warrantyId = req.params.warrantyId.trim().toUpperCase();
    if (!/^HFW-[A-F0-9]{24}$/.test(warrantyId)) {
      return res.status(400).json({ message: 'Enter a valid warranty certificate number.' });
    }
    const repair = await Repair.findOne({
      warrantyId,
      status: 'Completed',
      paymentStatus: 'paid',
      warrantyQuality: 'Super Quality',
      warrantyReleasedAt: { $ne: null },
      warrantyExpiresAt: { $gt: new Date() }
    }).select('reference customerName brand model issue completedAt warrantyQuality warrantyDays warrantyTerms warrantyId warrantyExpiresAt warrantyReleasedAt');
    if (!repair) {
      return res.status(404).json({ message: 'This warranty could not be verified or has expired.' });
    }
    return res.json({
      warranty: {
        certificateId: repair.warrantyId,
        bookingReference: repair.reference,
        customerName: repair.customerName,
        device: `${repair.brand} ${repair.model}`,
        repair: repair.issue,
        quality: repair.warrantyQuality,
        warrantyDays: repair.warrantyDays,
        terms: repair.warrantyTerms,
        issuedAt: repair.completedAt,
        expiresAt: repair.warrantyExpiresAt,
        status: 'Valid'
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/repairs/:reference/feedback', feedbackLimiter, async (req, res, next) => {
  try {
    const reference = req.params.reference.trim().toUpperCase();
    const { token, rating, comment = '' } = req.body || {};
    if (!/^HF-[A-F0-9]{8}$/.test(reference)
      || typeof token !== 'string' || !/^[a-f\d]{48}$/i.test(token)
      || !Number.isInteger(rating) || rating < 1 || rating > 5
      || typeof comment !== 'string' || comment.trim().length > 1000) {
      return res.status(400).json({ message: 'Enter a rating from 1 to 5 and a comment of no more than 1,000 characters.' });
    }
    const repair = await Repair.findOne({ reference, feedbackToken: token, status: 'Completed' });
    if (!repair) {
      return res.status(404).json({ message: 'This feedback link is invalid or the repair is not complete.' });
    }
    if (repair.feedbackAt) {
      return res.status(409).json({ message: 'Feedback has already been submitted for this repair.' });
    }
    repair.feedbackRating = rating;
    repair.feedbackComment = comment.trim();
    repair.feedbackAt = new Date();
    await repair.save();
    return res.status(201).json({ message: 'Thank you for helping us improve HomeFix Mobile.' });
  } catch (error) {
    return next(error);
  }
});

router.post('/contact-messages', contactLimiter, async (req, res, next) => {
  try {
    const { name, email, subject, message } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80
      || typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      || typeof subject !== 'string' || !subject.trim() || subject.trim().length > 80
      || typeof message !== 'string' || !message.trim() || message.trim().length > 3000) {
      return res.status(400).json({ message: 'Enter a valid name, email, topic, and message.' });
    }
    await ContactMessage.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      subject: subject.trim(),
      message: message.trim()
    });
    return res.status(201).json({ message: 'Thanks! Your message has been sent to our team.' });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
