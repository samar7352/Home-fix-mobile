const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const Asset = require('../asset');
const Repair = require('../repair');
const User = require('../user');
const WarrantySettings = require('../warranty-settings');
const authenticate = require('../authenticate');
const { normalizeRepairIssues, validRepairIssues } = require('../utils/repair-issues');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 }
});
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function isValidImage(file) {
  const bytes = file.buffer;
  if (file.mimetype === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (file.mimetype === 'image/png') {
    return bytes.length >= 8
      && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  return file.mimetype === 'image/webp'
    && bytes.length >= 12
    && bytes.toString('ascii', 0, 4) === 'RIFF'
    && bytes.toString('ascii', 8, 12) === 'WEBP';
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone || '',
    address: user.address || '',
    email: user.email || '',
    profilePhotoUrl: user.profilePhoto ? `/api/account/assets/${user.profilePhoto}` : ''
  };
}

function validPhone(phone) {
  return typeof phone === 'string'
    && /^[0-9+()\s-]{10,20}$/.test(phone)
    && phone.replace(/\D/g, '').length >= 10
    && phone.replace(/\D/g, '').length <= 15;
}

router.use(authenticate);

router.post('/model-not-listed', async (req, res, next) => {
  try {
    const { name, phone, brand, model, issue, address, slot } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
      return res.status(400).json({ message: 'Enter a name of 1 to 80 characters.' });
    }
    if (!validPhone(phone)) {
      return res.status(400).json({ message: 'Enter a valid contact phone number containing 10 to 15 digits.' });
    }
    if (typeof brand !== 'string' || !brand.trim() || brand.trim().length > 60) {
      return res.status(400).json({ message: 'Enter a valid brand name.' });
    }
    if (typeof model !== 'string' || !model.trim() || model.trim().length > 100) {
      return res.status(400).json({ message: 'Enter a valid model number.' });
    }
    if (typeof issue !== 'string' || !validRepairIssues([issue])) {
      return res.status(400).json({ message: 'Choose a valid repair issue.' });
    }
    if (typeof address !== 'string' || !address.trim() || address.trim().length > 500) {
      return res.status(400).json({ message: 'Enter a valid delivery address of 500 characters or fewer.' });
    }
    if (typeof slot !== 'string'
      || !/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{1,2} [A-Z][a-z]{2}, (10 am-1 pm|2 pm-5 pm)$/.test(slot.trim())) {
      return res.status(400).json({ message: 'Choose a valid preferred visit time.' });
    }

    const issues = [issue];
    const repair = await Repair.create({
      owner: req.user._id,
      customerName: name.trim(),
      phone: phone.replace(/\D/g, ''),
      reference: `HF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      brand: brand.trim(),
      model: model.trim(),
      issue: issue.trim(),
      issues,
      address: address.trim(),
      slot: slot.trim()
    });
    return res.status(201).json({ repair });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'We could not assign a repair reference. Please submit your request again.' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: Object.values(error.errors)[0].message });
    }
    return next(error);
  }
});

router.get('/profile', (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.patch('/profile', async (req, res, next) => {
  try {
    const { name, email, phone, address } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
      return res.status(400).json({ message: 'Enter a name of 1 to 80 characters.' });
    }
    if (typeof email !== 'string' || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return res.status(400).json({ message: 'Enter a valid email address, or leave it blank.' });
    }
    if (phone && !validPhone(phone)) {
      return res.status(400).json({ message: 'Enter a valid phone number containing 10 to 15 digits.' });
    }
    if (address !== undefined && (typeof address !== 'string' || address.length > 500)) {
      return res.status(400).json({ message: 'Enter an address of 500 characters or fewer.' });
    }

    req.user.name = name.trim();
    req.user.email = email.trim().toLowerCase() || undefined;
    req.user.phone = phone ? phone.replace(/\D/g, '') : undefined;
    if (address !== undefined) req.user.address = address.trim();
    await req.user.save();
    return res.json({ user: publicUser(req.user), message: 'Your profile has been saved.' });
  } catch (error) {
    if (error.code === 11000) {
      const field = error.keyPattern && error.keyPattern.email ? 'email' : 'phone number';
      return res.status(409).json({ message: `That ${field} is already linked to another account.` });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: Object.values(error.errors)[0].message });
    }
    return next(error);
  }
});

router.post('/profile-photo', upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file || !allowedTypes.has(req.file.mimetype) || !isValidImage(req.file)) {
      return res.status(400).json({ message: 'Choose a valid JPEG, PNG, or WebP image.' });
    }

    const asset = await Asset.create({
      owner: req.user._id,
      kind: 'profile',
      mimeType: req.file.mimetype,
      data: req.file.buffer
    });
    const previousPhoto = req.user.profilePhoto;
    req.user.profilePhoto = asset._id;
    await req.user.save();
    if (previousPhoto) {
      await Asset.deleteOne({ _id: previousPhoto, owner: req.user._id, kind: 'profile' });
    }
    return res.status(201).json({
      user: publicUser(req.user),
      message: 'Your profile photo has been updated.'
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/device-photos', upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file || !allowedTypes.has(req.file.mimetype) || !isValidImage(req.file)) {
      return res.status(400).json({ message: 'Choose a valid JPEG, PNG, or WebP image.' });
    }
    if (req.user.devicePhotos.length >= 5) {
      return res.status(400).json({ message: 'You can save up to five device photos. Remove one before adding another.' });
    }

    const asset = await Asset.create({
      owner: req.user._id,
      kind: 'device',
      mimeType: req.file.mimetype,
      data: req.file.buffer
    });
    const updatedUser = await User.findOneAndUpdate(
      { _id: req.user._id, $expr: { $lt: [{ $size: { $ifNull: ['$devicePhotos', []] } }, 5] } },
      { $push: { devicePhotos: asset._id } },
      { new: true }
    );
    if (!updatedUser) {
      await Asset.deleteOne({ _id: asset._id });
      return res.status(400).json({ message: 'You can save up to five device photos. Remove one before adding another.' });
    }

    return res.status(201).json({
      photo: { id: asset.id, url: `/api/account/assets/${asset.id}` },
      message: 'Your device photo has been saved.'
    });
  } catch (error) {
    return next(error);
  }
});

router.delete('/device-photos/:id', async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      return res.status(400).json({ message: 'That photo could not be found.' });
    }
    const asset = await Asset.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
      kind: 'device'
    });
    if (!asset) {
      return res.status(404).json({ message: 'That photo could not be found.' });
    }
    await User.updateOne({ _id: req.user._id }, { $pull: { devicePhotos: asset._id } });
    return res.json({ message: 'Your device photo has been removed.' });
  } catch (error) {
    return next(error);
  }
});

router.get('/assets/:id', async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      return res.status(404).end();
    }
    const asset = await Asset.findOne({
      _id: req.params.id,
      owner: req.user._id
    }).select('+data');
    if (!asset) {
      return res.status(404).end();
    }
    res.set({
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline'
    });
    return res.type(asset.mimeType).send(asset.data);
  } catch (error) {
    return next(error);
  }
});

router.get('/device-photos', async (req, res, next) => {
  try {
    const photos = await Asset.find({
      _id: { $in: req.user.devicePhotos },
      owner: req.user._id,
      kind: 'device'
    }).select('_id createdAt').sort({ createdAt: -1 });
    return res.json({
      photos: photos.map(photo => ({
        id: photo.id,
        url: `/api/account/assets/${photo.id}`,
        createdAt: photo.createdAt
      }))
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/repairs', async (req, res, next) => {
  try {
    const repairs = await Repair.find({ owner: req.user._id }).sort({ createdAt: -1 }).lean();
    return res.json({ repairs });
  } catch (error) {
    return next(error);
  }
});

router.post('/repairs', async (req, res, next) => {
  try {
    const { phone, brand, model, issue, issues, address, slot, warrantyQuality } = req.body || {};
    const requestedIssues = normalizeRepairIssues(issue, issues);
    if (!requestedIssues) {
      return res.status(400).json({ message: 'Choose between 1 and 10 valid repair services.' });
    }
    if (!validRepairIssues(requestedIssues)) {
      return res.status(400).json({ message: 'Choose a valid repair service.' });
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
    if (req.user.phone && req.user.phone !== normalizedPhone) {
      return res.status(400).json({ message: 'Update your account phone number before placing a repair request.' });
    }
    const normalizedAddress = address.trim();
    if (!req.user.phone || req.user.address !== normalizedAddress) {
      req.user.phone = normalizedPhone;
      req.user.address = normalizedAddress;
      await req.user.save();
    }

    const warrantySettings = screenRepair && warrantyQuality
      ? await WarrantySettings.findOneAndUpdate(
        { key: 'default' },
        { $setOnInsert: { superQualityDays: 90, allowWarrantyAccess: true } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      )
      : null;
    const repair = await Repair.create({
      owner: req.user._id,
      customerName: req.user.name,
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
      warrantyTerms: warrantyQuality === 'Super Quality'
        ? 'Warranty is void if opened by unauthorized technicians or if physically damaged.'
        : ''
    });
    return res.status(201).json({ repair });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'We could not assign a repair reference. Please submit your request again.' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: Object.values(error.errors)[0].message });
    }
    return next(error);
  }
});

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: 'Images must be 3 MB or smaller.' });
    }
    return res.status(400).json({ message: 'Please upload one image at a time.' });
  }
  return next(error);
});

module.exports = router;
