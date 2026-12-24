const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const { requireAdmin } = require('../require-admin');
const ContactMessage = require('../contact-message');
const Repair = require('../repair');
const RepairService = require('../repair-service');
const DeviceModel = require('../device-model');
const ServicePrice = require('../service-price');
const User = require('../user');
const WarrantySettings = require('../warranty-settings');
const { parseCsv, stringifyCsv } = require('../utils/service-csv');
const { CatalogImageError, optimizeCatalogImage } = require('../utils/catalog-images');
const { issuesWithoutQualityOptions } = require('../utils/catalog-issues');
const deviceBrands = require('../../Frontend/js/device-brands');
const { sendSms, feedbackInvitationUrl } = require('../notifications');

const router = express.Router();
const repairStatuses = [
  'Request received',
  'Confirmed',
  'In progress',
  'Ready for pickup',
  'Completed',
  'Cancelled',
  'Repair declined'
];
const services = [
  'Screen & display',
  'Battery & charging',
  'Charging port or audio',
  'IC diagnosis',
  'Software support',
  'Other / not sure'
];
const warrantyTerms = 'Warranty is void if opened by unauthorized technicians or if physically damaged.';
const serviceImport = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }
});
const catalogImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 2 }
});

class CatalogInputError extends Error {}

function catalogImages(fields) {
  return (req, res, next) => {
    catalogImageUpload.fields(fields)(req, res, error => {
      if (!error) return next();
      if (error instanceof multer.MulterError) {
        const tooLarge = error.code === 'LIMIT_FILE_SIZE';
        return res.status(tooLarge ? 413 : 400).json({
          message: tooLarge
            ? 'Catalog images must be 10 MB or smaller.'
            : 'Choose one model image and one repair preview image at most.'
        });
      }
      return next(error);
    });
  };
}

function catalogRequestBody(req) {
  if (!req.is('multipart/form-data')) return req.body || {};
  try {
    return JSON.parse(req.body.record);
  } catch {
    throw new CatalogInputError('Review the catalog entry details and try again.');
  }
}

async function catalogRecordFromRequest(req) {
  const record = catalogRecord(catalogRequestBody(req));
  const files = req.files || {};
  if (files.modelImageFile?.[0]) {
    record.modelImage = await optimizeCatalogImage(files.modelImageFile[0], 'model');
  }
  if (files.previewImageFile?.[0]) {
    record.previewImage = await optimizeCatalogImage(files.previewImageFile[0], 'repair');
  }
  return record;
}

async function getWarrantySettings() {
  return WarrantySettings.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { superQualityDays: 90, allowWarrantyAccess: true } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
}

function bookingForAdmin(booking) {
  const record = booking.toObject();
  record.customerName = record.customerName || record.owner?.name || 'Customer';
  record.phone = record.phone || record.owner?.phone || '';
  delete record.owner;
  return record;
}

function validPhone(phone) {
  return typeof phone === 'string'
    && /^[0-9+()\s-]{10,20}$/.test(phone)
    && phone.replace(/\D/g, '').length >= 10
    && phone.replace(/\D/g, '').length <= 15;
}

// Validate and normalize a complete catalog record shared by CRUD and CSV imports.
function catalogRecord(input) {
  if (input.qualityOptions !== undefined && !Array.isArray(input.qualityOptions)) {
    throw new CatalogInputError('Choose valid quality options.');
  }
  const record = {
    brand: typeof input.brand === 'string' ? input.brand.trim() : '',
    model: typeof input.model === 'string' ? input.model.trim() : '',
    modelImage: typeof input.modelImage === 'string' ? input.modelImage.trim() : '',
    modelDetails: typeof input.modelDetails === 'string' ? input.modelDetails.trim() : '',
    issue: typeof input.issue === 'string' ? input.issue.trim() : '',
    qualityOptions: Array.isArray(input.qualityOptions) ? input.qualityOptions : [],
    warrantyDetails: typeof input.warrantyDetails === 'string' ? input.warrantyDetails.trim() : '',
    price: input.price,
    discountPercent: input.discountPercent === undefined ? 0 : input.discountPercent,
    previewImage: typeof input.previewImage === 'string' ? input.previewImage.trim() : '',
    inStock: input.inStock,
    specialOffer: input.specialOffer
  };
  if (!record.brand || record.brand.length > 60
    || !record.model || record.model.length > 100
    || !record.issue || record.issue.length > 120) {
    throw new CatalogInputError('Brand, model, and issue are required and must fit their field limits.');
  }
  if (!Number.isFinite(record.price) || record.price < 0 || record.price > 1000000
    || !Number.isFinite(record.discountPercent) || record.discountPercent < 0 || record.discountPercent > 100) {
    throw new CatalogInputError('Enter a price up to ₹1,000,000 and a discount from 0 to 100 percent.');
  }
  if (typeof record.inStock !== 'boolean' || typeof record.specialOffer !== 'boolean') {
    throw new CatalogInputError('Choose a stock status and special-offer status.');
  }
  if (record.previewImage.length > 1000
    || (record.previewImage && !/^(https?:\/\/|\/(?!\/))\S*$/i.test(record.previewImage))) {
    throw new CatalogInputError('Preview images must use an HTTPS/HTTP URL or a site-relative path.');
  }
  if (record.modelImage.length > 1000
    || (record.modelImage && !/^(https?:\/\/|\/(?!\/))\S*$/i.test(record.modelImage))) {
    throw new CatalogInputError('Model images must use an HTTPS/HTTP URL or a site-relative path.');
  }
  if (record.modelDetails.length > 500) {
    throw new CatalogInputError('Model details must be 500 characters or fewer.');
  }
  if (record.qualityOptions.some(option => !['Normal Quality', 'Superb Quality'].includes(option))
    || new Set(record.qualityOptions).size !== record.qualityOptions.length) {
    throw new CatalogInputError('Choose valid, unique quality options.');
  }
  if (issuesWithoutQualityOptions.has(record.issue) && record.qualityOptions.length) {
    throw new CatalogInputError('Quality options are not available for this repair issue.');
  }
  if (record.warrantyDetails.length > 1000) {
    throw new CatalogInputError('Warranty details must be 1,000 characters or fewer.');
  }
  if (record.discountPercent > 0 && record.price === 0) {
    throw new CatalogInputError('A discount requires a price greater than zero.');
  }
  return record;
}

async function updateModelDetails(record) {
  await Promise.all([
    RepairService.updateMany(
      { brand: record.brand, model: record.model },
      { $set: { modelImage: record.modelImage, modelDetails: record.modelDetails } }
    ),
    saveModelImage(record.brand, record.model, record.modelImage)
  ]);
}

async function saveModelImage(brand, model, imageUrl) {
  const filter = { brand, model };
  return imageUrl
    ? DeviceModel.findOneAndUpdate(
      filter,
      { $set: { imageUrl } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    )
    : DeviceModel.deleteOne(filter);
}

async function updateModelImage(brand, model, imageUrl) {
  const filter = { brand, model };
  await Promise.all([
    saveModelImage(brand, model, imageUrl),
    RepairService.updateMany(filter, { $set: { modelImage: imageUrl } })
  ]);
}

function csvCatalogRecord(input, rowNumber) {
  const parseBoolean = value => {
    if (/^(true|yes)$/i.test(value.trim())) return true;
    if (/^(false|no)$/i.test(value.trim())) return false;
    throw new CatalogInputError(`CSV row ${rowNumber} must use true/false or yes/no for stock and offer fields.`);
  };
  const numeric = (value, label) => {
    if (!value.trim() || !Number.isFinite(Number(value))) {
      throw new CatalogInputError(`CSV row ${rowNumber} has an invalid ${label}.`);
    }
    return Number(value);
  };
  const record = catalogRecord({
    ...input,
    qualityOptions: Object.prototype.hasOwnProperty.call(input, 'qualityOptions')
      ? input.qualityOptions.split('|').filter(Boolean)
      : undefined,
    price: numeric(input.price, 'price'),
    discountPercent: numeric(input.discountPercent, 'discount percentage'),
    inStock: parseBoolean(input.inStock),
    specialOffer: parseBoolean(input.specialOffer)
  });
  if (!Object.prototype.hasOwnProperty.call(input, 'qualityOptions')) delete record.qualityOptions;
  if (!Object.prototype.hasOwnProperty.call(input, 'warrantyDetails')) delete record.warrantyDetails;
  if (!Object.prototype.hasOwnProperty.call(input, 'modelImage')) {
    delete record.modelImage;
    delete record.modelDetails;
  }
  return record;
}

router.use(requireAdmin);

router.get('/session', (req, res) => {
  const email = req.clerkUser.emailAddresses.find(
    address => address.id === req.clerkUser.primaryEmailAddressId
  )?.emailAddress || '';
  return res.json({
    user: {
      name: [req.clerkUser.firstName, req.clerkUser.lastName].filter(Boolean).join(' ') || email || 'Admin',
      email
    }
  });
});

router.get('/services', async (req, res, next) => {
  try {
    const services = await RepairService.find().sort({ brand: 1, model: 1, issue: 1 }).lean();
    return res.json({ services });
  } catch (error) {
    return next(error);
  }
});

router.get('/device-directory', (req, res) => {
  return res.json({ brands: deviceBrands });
});

router.get('/model-images', async (req, res, next) => {
  try {
    const modelImages = await DeviceModel.find().sort({ brand: 1, model: 1 }).lean();
    return res.json({ modelImages });
  } catch (error) {
    return next(error);
  }
});

router.delete('/model-images', async (req, res, next) => {
  try {
    const input = req.body || {};
    const brand = typeof input.brand === 'string' ? input.brand.trim() : '';
    const model = typeof input.model === 'string' ? input.model.trim() : '';
    if (!brand || brand.length > 60 || !model || model.length > 100) {
      return res.status(400).json({ message: 'Choose a valid brand and model.' });
    }
    const existing = await DeviceModel.findOne({ brand, model }).select('_id').lean();
    if (!existing) return res.status(404).json({ message: 'That model image could not be found.' });
    await updateModelImage(brand, model, '');
    return res.json({ message: 'Model image has been deleted.' });
  } catch (error) {
    return next(error);
  }
});

router.post('/model-images', catalogImages([{ name: 'imageFile', maxCount: 1 }]), async (req, res, next) => {
  try {
    const input = req.body || {};
    const brand = typeof input.brand === 'string' ? input.brand.trim() : '';
    const model = typeof input.model === 'string' ? input.model.trim() : '';
    let imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';
    if (!brand || brand.length > 60 || !model || model.length > 100) {
      return res.status(400).json({ message: 'Choose a valid brand and model.' });
    }
    if (req.files?.imageFile?.[0]) {
      imageUrl = await optimizeCatalogImage(req.files.imageFile[0], 'model');
    }
    if (!imageUrl || imageUrl.length > 1000
      || !/^(https?:\/\/|\/(?!\/))\S*$/i.test(imageUrl)) {
      return res.status(400).json({ message: 'Enter an image URL or upload a JPEG, PNG, or WebP image.' });
    }
    await updateModelImage(brand, model, imageUrl);
    return res.status(201).json({ message: 'Model image has been added to the catalog.' });
  } catch (error) {
    if (error instanceof CatalogImageError) {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
});

router.post('/services', catalogImages([
  { name: 'modelImageFile', maxCount: 1 },
  { name: 'previewImageFile', maxCount: 1 }
]), async (req, res, next) => {
  try {
    const record = await catalogRecordFromRequest(req);
    const filter = { brand: record.brand, model: record.model };
    const [existingModel, existingDeviceModel] = await Promise.all([
      RepairService.findOne(filter).select('modelImage modelDetails').lean(),
      DeviceModel.findOne(filter).select('imageUrl').lean()
    ]);
    record.modelImage = record.modelImage || existingModel?.modelImage || existingDeviceModel?.imageUrl || '';
    record.modelDetails = record.modelDetails || existingModel?.modelDetails || '';
    const service = await RepairService.create(record);
    await updateModelDetails(record);
    return res.status(201).json({ service, message: 'Repair service has been added.' });
  } catch (error) {
    if (error instanceof Error && error.name === 'ValidationError') {
      return res.status(400).json({ message: 'Check the repair service details and try again.' });
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: 'That brand, model, and issue already has a catalog entry.' });
    }
    if (error instanceof CatalogInputError) {
      return res.status(400).json({ message: error.message });
    }
    if (error instanceof CatalogImageError) {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
});

router.put('/services/:id', catalogImages([
  { name: 'modelImageFile', maxCount: 1 },
  { name: 'previewImageFile', maxCount: 1 }
]), async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      return res.status(400).json({ message: 'Choose a valid repair service.' });
    }
    const record = await catalogRecordFromRequest(req);
    const service = await RepairService.findByIdAndUpdate(
      req.params.id,
      { $set: record },
      { new: true, runValidators: true }
    );
    if (!service) return res.status(404).json({ message: 'That repair service could not be found.' });
    await updateModelDetails(record);
    return res.json({ service, message: 'Repair service has been updated.' });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'That brand, model, and issue already has a catalog entry.' });
    }
    if (error instanceof CatalogInputError) {
      return res.status(400).json({ message: error.message });
    }
    if (error instanceof CatalogImageError) {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
});

router.delete('/services/:id', async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      return res.status(400).json({ message: 'Choose a valid repair service.' });
    }
    const service = await RepairService.findByIdAndDelete(req.params.id);
    if (!service) return res.status(404).json({ message: 'That repair service could not be found.' });
    return res.json({ message: 'Repair service has been deleted.' });
  } catch (error) {
    return next(error);
  }
});

router.get('/services/export', async (req, res, next) => {
  try {
    const services = await RepairService.find().sort({ brand: 1, model: 1, issue: 1 }).lean();
    res.set('Content-Disposition', 'attachment; filename="homefix-repair-services.csv"');
    return res.type('text/csv').send(stringifyCsv(services));
  } catch (error) {
    return next(error);
  }
});

router.post('/services/import', (req, res, next) => {
  serviceImport.single('file')(req, res, error => {
    if (!error) return next();
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Choose a CSV file smaller than 5 MB.'
      : 'Choose one valid CSV file to import.';
    return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ message });
  });
}, async (req, res, next) => {
  try {
    if (!req.file || !/\.csv$/i.test(req.file.originalname)) {
      return res.status(400).json({ message: 'Choose a .csv file to import.' });
    }
    const rows = parseCsv(req.file.buffer.toString('utf8'));
    if (!rows.length) return res.status(400).json({ message: 'The CSV file has no repair services.' });
    const records = rows.map((row, index) => csvCatalogRecord(row, index + 2));
    const keys = new Set();
    records.forEach((record, index) => {
      const key = `${record.brand.toLowerCase()}\u0000${record.model.toLowerCase()}\u0000${record.issue.toLowerCase()}`;
      if (keys.has(key)) throw new CatalogInputError(`CSV row ${index + 2} duplicates a brand, model, and issue entry.`);
      keys.add(key);
    });
    await RepairService.bulkWrite(records.map(record => ({
      updateOne: {
        filter: { brand: record.brand, model: record.model, issue: record.issue },
        update: { $set: record },
        upsert: true
      }
    })));
    const models = new Map();
    records.filter(record => Object.prototype.hasOwnProperty.call(record, 'modelImage'))
      .forEach(record => models.set(`${record.brand}\u0000${record.model}`, record));
    await Promise.all([...models.values()].map(updateModelDetails));
    return res.json({ message: `${records.length} repair service${records.length === 1 ? '' : 's'} imported.` });
  } catch (error) {
    if (error instanceof CatalogInputError || error.name === 'CsvInputError') {
      return res.status(400).json({ message: error.message });
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: 'The CSV contains duplicate brand, model, and issue entries.' });
    }
    return next(error);
  }
});

router.get('/dashboard', async (req, res, next) => {
  try {
    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [totalBookings, pendingBookings, activeUsers, customers, recentBookings, revenue, monthlyRevenue] = await Promise.all([
      Repair.countDocuments(),
      Repair.countDocuments({ status: 'Request received' }),
      User.countDocuments({ lastLoginAt: { $gte: monthAgo } }),
      User.countDocuments(),
      Repair.find().sort({ createdAt: -1 }).limit(8)
        .populate('owner', 'name phone')
        .select('owner reference customerName phone brand model issue slot status amount createdAt'),
      Repair.aggregate([
        { $match: { status: 'Completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      Repair.aggregate([
        { $match: { status: 'Completed', completedAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1) } } },
        { $group: { _id: { year: { $year: '$completedAt' }, month: { $month: '$completedAt' } }, total: { $sum: '$amount' } } },
        { $sort: { '_id.year': 1, '_id.month': 1 } }
      ])
    ]);
    return res.json({
      stats: {
        totalBookings,
        pendingBookings,
        activeUsers,
        customers,
        revenue: revenue[0]?.total || 0
      },
      recentBookings: recentBookings.map(bookingForAdmin),
      monthlyRevenue
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/bookings', async (req, res, next) => {
  try {
    const bookings = await Repair.find().sort({ createdAt: -1 }).limit(200)
      .populate('owner', 'name phone')
      .select('owner reference customerName phone brand model issue address slot status deliveryFee partsFee technicianFee technicianName technicianPhone amount createdAt completedAt warrantyQuality warrantyDays warrantyTerms warrantyId warrantyExpiresAt warrantyReleasedAt feedbackSmsStatus feedbackRating feedbackComment feedbackAt inspectionFeeDue inspectionFeePaid paymentStatus');
    return res.json({ bookings: bookings.map(bookingForAdmin) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/bookings/:id', async (req, res, next) => {
  try {
    const {
      status,
      amount,
      deliveryFee,
      partsFee,
      technicianFee,
      technicianName,
      technicianPhone
    } = req.body || {};
    if (!/^[a-f\d]{24}$/i.test(req.params.id)
      || !repairStatuses.includes(status)
      || (amount !== undefined && (!Number.isFinite(amount) || amount < 0 || amount > 1000000))) {
      return res.status(400).json({ message: 'Choose a valid booking status and amount.' });
    }
    const hasFeeBreakdown = deliveryFee !== undefined || partsFee !== undefined || technicianFee !== undefined;
    if (hasFeeBreakdown
      && (![deliveryFee, partsFee, technicianFee].every(fee => Number.isFinite(fee) && fee >= 0 && fee <= 1000000)
        || deliveryFee + partsFee + technicianFee > 1000000)) {
      return res.status(400).json({ message: 'Enter valid delivery, parts, and technician fees totaling no more than ₹1,000,000.' });
    }
    if ((technicianName !== undefined && (typeof technicianName !== 'string' || technicianName.trim().length > 80))
      || (technicianPhone !== undefined && technicianPhone !== '' && !validPhone(technicianPhone))) {
      return res.status(400).json({ message: 'Enter valid technician contact details.' });
    }
    const currentBooking = await Repair.findById(req.params.id)
      .select('status completedAt warrantyQuality warrantyDays warrantyTerms warrantyId warrantyExpiresAt warrantyReleasedAt feedbackToken feedbackSmsStatus feedbackAt phone reference customerName paymentStatus deliveryFee partsFee technicianFee amount inspectionFeeDue inspectionFeePaid');
    if (!currentBooking) {
      return res.status(404).json({ message: 'That booking could not be found.' });
    }
    if (currentBooking.paymentStatus === 'paid'
      && ((hasFeeBreakdown && (
        deliveryFee !== currentBooking.deliveryFee
        || partsFee !== currentBooking.partsFee
        || technicianFee !== currentBooking.technicianFee
      )) || (amount !== undefined && amount !== currentBooking.amount))) {
      return res.status(409).json({ message: 'A paid repair quote cannot be changed. Contact the customer to resolve any adjustment.' });
    }
    const isNewCompletion = status === 'Completed' && currentBooking.status !== 'Completed';
    const updates = {
      status,
      completedAt: status === 'Completed'
        ? currentBooking.completedAt || new Date()
        : null,
      warrantyReleasedAt: status === 'Completed' ? currentBooking.warrantyReleasedAt : null
    };
    if (status === 'Repair declined') updates.inspectionFeeDue = true;
    if (status === 'Completed') {
      if (!currentBooking.feedbackToken) {
        updates.feedbackToken = crypto.randomBytes(24).toString('hex');
        updates.feedbackSmsStatus = 'pending';
      }
    }
    if (hasFeeBreakdown) {
      updates.deliveryFee = deliveryFee;
      updates.partsFee = partsFee;
      updates.technicianFee = technicianFee;
      updates.amount = deliveryFee + partsFee + technicianFee;
    } else if (amount !== undefined) {
      updates.amount = amount;
    }
    if (technicianName !== undefined) updates.technicianName = technicianName.trim();
    if (technicianPhone !== undefined) updates.technicianPhone = technicianPhone.replace(/\D/g, '');
    const booking = await Repair.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true })
      .select('reference status deliveryFee partsFee technicianFee technicianName technicianPhone amount completedAt warrantyQuality warrantyDays warrantyTerms warrantyId warrantyExpiresAt warrantyReleasedAt feedbackSmsStatus inspectionFeeDue inspectionFeePaid paymentStatus');
    let message = 'Booking has been updated.';
    if (isNewCompletion && !currentBooking.feedbackAt && booking.feedbackSmsStatus !== 'sent') {
      try {
        const feedbackUrl = feedbackInvitationUrl(
          booking.reference,
          updates.feedbackToken || currentBooking.feedbackToken
        );
        await sendSms(
          currentBooking.phone,
          `Thank you for choosing HomeFix Mobile. Share feedback about your completed repair: ${feedbackUrl}`
        );
        booking.feedbackSmsStatus = 'sent';
        await booking.save();
      } catch (error) {
        booking.feedbackSmsStatus = error.code === 'SMS_NOT_CONFIGURED' || error.code === 'PUBLIC_BASE_URL_NOT_CONFIGURED'
          ? 'not_configured'
          : 'failed';
        await booking.save();
        console.error(`[${new Date().toISOString()}] Feedback SMS for ${booking.reference} failed:`, error.message);
        message = `Booking completed, but the feedback SMS could not be sent (${booking.feedbackSmsStatus}).`;
      }
    }
    return res.json({ booking, message });
  } catch (error) {
    return next(error);
  }
});

router.post('/bookings/:id/warranty', async (req, res, next) => {
  try {
    const { released, days } = req.body || {};
    if (!/^[a-f\d]{24}$/i.test(req.params.id) || typeof released !== 'boolean'
      || (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 3650))) {
      return res.status(400).json({ message: 'Choose a valid warranty action and period from 1 to 3,650 days.' });
    }
    const booking = await Repair.findById(req.params.id)
      .select('reference status completedAt warrantyQuality warrantyDays warrantyTerms warrantyId warrantyExpiresAt warrantyReleasedAt paymentStatus');
    if (!booking) {
      return res.status(404).json({ message: 'That booking could not be found.' });
    }
    if (!released) {
      booking.warrantyReleasedAt = null;
      await booking.save();
      return res.json({ message: 'Warranty form access has been revoked.', booking });
    }
    if (booking.status !== 'Completed' || !booking.completedAt || booking.paymentStatus !== 'paid') {
      return res.status(409).json({ message: 'Warranty forms can be released only after repair completion and confirmed payment.' });
    }
    if (booking.warrantyQuality !== 'Super Quality') {
      return res.status(409).json({ message: 'Only Super Quality screen repairs include a warranty form.' });
    }
    const settings = await getWarrantySettings();
    if (!settings.allowWarrantyAccess) {
      return res.status(403).json({ message: 'Warranty form access is disabled in warranty settings.' });
    }
    const warrantyDays = days === undefined ? booking.warrantyDays || settings.superQualityDays : days;
    booking.warrantyDays = warrantyDays;
    booking.warrantyTerms = warrantyTerms;
    booking.warrantyId = booking.warrantyId || `HFW-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
    booking.warrantyExpiresAt = new Date(booking.completedAt.getTime() + warrantyDays * 24 * 60 * 60 * 1000);
    booking.warrantyReleasedAt = new Date();
    await booking.save();
    return res.json({ message: 'Warranty form released to the customer.', booking });
  } catch (error) {
    return next(error);
  }
});

router.post('/bookings/:id/feedback-invite', async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      return res.status(400).json({ message: 'That booking could not be found.' });
    }
    const booking = await Repair.findById(req.params.id)
      .select('reference customerName phone status feedbackToken feedbackSmsStatus feedbackAt');
    if (!booking || booking.status !== 'Completed') {
      return res.status(404).json({ message: 'Only completed repairs can receive a feedback invitation.' });
    }
    if (booking.feedbackAt) {
      return res.status(409).json({ message: 'Feedback has already been received for this repair.' });
    }
    if (!booking.feedbackToken) booking.feedbackToken = crypto.randomBytes(24).toString('hex');
    try {
      const feedbackUrl = feedbackInvitationUrl(booking.reference, booking.feedbackToken);
      await sendSms(
        booking.phone,
        `Thank you for choosing HomeFix Mobile. Share feedback about your completed repair: ${feedbackUrl}`
      );
      booking.feedbackSmsStatus = 'sent';
      await booking.save();
      return res.json({ message: 'Feedback invitation sent.', feedbackSmsStatus: booking.feedbackSmsStatus });
    } catch (error) {
      booking.feedbackSmsStatus = error.code === 'SMS_NOT_CONFIGURED' || error.code === 'PUBLIC_BASE_URL_NOT_CONFIGURED'
        ? 'not_configured'
        : 'failed';
      await booking.save();
      console.error(`[${new Date().toISOString()}] Feedback SMS for ${booking.reference} failed:`, error.message);
      return res.status(503).json({
        message: `Feedback invitation could not be sent (${booking.feedbackSmsStatus}). Check SMS and public URL configuration.`,
        feedbackSmsStatus: booking.feedbackSmsStatus
      });
    }
  } catch (error) {
    return next(error);
  }
});

router.get('/customers', async (req, res, next) => {
  try {
    const customers = await User.find().sort({ createdAt: -1 }).limit(200)
      .select('name email phone createdAt').lean();
    const [counts, guestCustomers] = await Promise.all([
      Repair.aggregate([
      { $match: { owner: { $in: customers.map(customer => customer._id) } } },
      { $group: { _id: '$owner', count: { $sum: 1 } } }
      ]),
      Repair.aggregate([
        { $match: { owner: { $exists: false } } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$phone',
            name: { $first: '$customerName' },
            bookingCount: { $sum: 1 },
            lastBooking: { $first: '$createdAt' }
          }
        },
        { $limit: 200 }
      ])
    ]);
    const bookingCounts = new Map(counts.map(item => [String(item._id), item.count]));
    const customersByPhone = new Map(customers.map(customer => [customer.phone || `account:${customer._id}`, {
      ...customer,
      bookingCount: bookingCounts.get(String(customer._id)) || 0,
      customerType: 'Registered'
    }]));
    const guests = [];
    guestCustomers.forEach(customer => {
      const registered = customersByPhone.get(customer._id);
      if (registered) {
        registered.bookingCount += customer.bookingCount;
      } else {
        guests.push({
          name: customer.name,
          phone: customer._id,
          email: '',
          createdAt: customer.lastBooking,
          bookingCount: customer.bookingCount,
          customerType: 'Guest'
        });
      }
    });
    return res.json({ customers: [...customersByPhone.values(), ...guests] });
  } catch (error) {
    return next(error);
  }
});

router.get('/pricing', async (req, res, next) => {
  try {
    await Promise.all(services.map(service => ServicePrice.updateOne(
      { service },
      { $setOnInsert: { amount: 0 } },
      { upsert: true }
    )));
    const prices = await ServicePrice.find({ service: { $in: services } }).sort({ service: 1 }).lean();
    return res.json({ prices });
  } catch (error) {
    return next(error);
  }
});

router.get('/warranty-settings', async (req, res, next) => {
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

router.put('/warranty-settings', async (req, res, next) => {
  try {
    const { superQualityDays, allowWarrantyAccess } = req.body || {};
    if (!Number.isInteger(superQualityDays) || superQualityDays < 1 || superQualityDays > 3650
      || typeof allowWarrantyAccess !== 'boolean') {
      return res.status(400).json({ message: 'Set a warranty period from 1 to 3,650 days and choose whether customers can access released forms.' });
    }
    const settings = await WarrantySettings.findOneAndUpdate(
      { key: 'default' },
      { $set: { superQualityDays, allowWarrantyAccess } },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    return res.json({
      settings: {
        superQualityDays: settings.superQualityDays,
        allowWarrantyAccess: settings.allowWarrantyAccess
      },
      message: 'Warranty settings have been saved.'
    });
  } catch (error) {
    return next(error);
  }
});

router.put('/pricing', async (req, res, next) => {
  try {
    const { prices } = req.body || {};
    if (!Array.isArray(prices) || prices.length !== services.length
      || services.some(service => {
        const price = prices.find(item => item && item.service === service);
        return !price || !Number.isFinite(price.amount) || price.amount < 0 || price.amount > 1000000;
      })) {
      return res.status(400).json({ message: 'Enter a valid non-negative price for every service.' });
    }
    await ServicePrice.bulkWrite(prices.map(price => ({
      updateOne: {
        filter: { service: price.service },
        update: { $set: { amount: price.amount } },
        upsert: true
      }
    })));
    return res.json({ message: 'Service pricing has been saved.' });
  } catch (error) {
    return next(error);
  }
});

router.get('/messages', async (req, res, next) => {
  try {
    const messages = await ContactMessage.find().sort({ createdAt: -1 }).limit(200).lean();
    return res.json({ messages });
  } catch (error) {
    return next(error);
  }
});

router.patch('/messages/:id/read', async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      return res.status(400).json({ message: 'That message could not be found.' });
    }
    const message = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { $set: { readAt: new Date() } },
      { new: true }
    ).select('_id readAt');
    if (!message) {
      return res.status(404).json({ message: 'That message could not be found.' });
    }
    return res.json({ message });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
