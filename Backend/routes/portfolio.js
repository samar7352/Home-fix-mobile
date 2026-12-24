const express = require('express');
const multer = require('multer');
const Asset = require('../asset');
const { Model: AboutContent, defaults } = require('../about-content');
const { requireAdmin } = require('../require-admin');

const admin = express.Router();
const publicRouter = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 }
});
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const fields = {
  name: 80,
  role: 100,
  greeting: 120,
  journey: 1200,
  approachTitle: 120,
  approachDescription: 800,
  projectTitle: 100,
  projectDescription: 800,
  toolsTitle: 120,
  toolsDescription: 400,
  projectUrl: 300,
  serviceLabel: 100,
  serviceDescription: 500,
  serviceUrl: 300,
  learningNote: 400,
  quote: 300,
  quoteAuthor: 100,
  githubUrl: 300,
  linkedinUrl: 300
};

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

function validLink(value, optional = false) {
  if (optional && !value) return true;
  if (typeof value !== 'string' || value.length > 300) return false;
  if (/^https:\/\//i.test(value)) {
    try {
      return new URL(value).protocol === 'https:';
    } catch (error) {
      return false;
    }
  }
  return /^[a-zA-Z0-9._/?=&%-]+$/.test(value) && !value.startsWith('//') && !value.includes('..');
}

function contentResponse(content) {
  const result = { ...defaults, ...(content ? content.toObject() : {}) };
  const photoId = result.profilePhoto;
  delete result.__v;
  delete result.createdAt;
  delete result.updatedAt;
  delete result.profilePhoto;
  result.profilePhotoUrl = photoId ? `/api/portfolio/profile-photo?v=${encodeURIComponent(photoId)}` : '';
  return result;
}

function validContent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  for (const [field, maximum] of Object.entries(fields)) {
    const value = body[field];
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if ((!trimmed && field !== 'projectUrl') || trimmed.length > maximum) return false;
  }
  for (const field of ['skills', 'tools']) {
    if (!Array.isArray(body[field]) || body[field].length < 1 || body[field].length > 16
      || body[field].some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 40)) {
      return false;
    }
  }
  if (!Array.isArray(body.projectHighlights) || body.projectHighlights.length < 1 || body.projectHighlights.length > 8
    || body.projectHighlights.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 120)) {
    return false;
  }
  return validLink(body.projectUrl, true)
    && validLink(body.serviceUrl)
    && validLink(body.githubUrl)
    && validLink(body.linkedinUrl);
}

admin.use(requireAdmin);

admin.get('/', async (req, res, next) => {
  try {
    const content = await AboutContent.findById(defaults._id);
    return res.json({ content: contentResponse(content) });
  } catch (error) {
    return next(error);
  }
});

admin.put('/', async (req, res, next) => {
  try {
    if (!validContent(req.body)) {
      return res.status(400).json({ message: 'Review the About Me fields, links, skills, and tools, then try again.' });
    }
    const updates = {};
    for (const field of Object.keys(fields)) updates[field] = req.body[field].trim();
    updates.skills = req.body.skills.map(skill => skill.trim());
    updates.tools = req.body.tools.map(tool => tool.trim());
    updates.projectHighlights = req.body.projectHighlights.map(item => item.trim());
    const content = await AboutContent.findByIdAndUpdate(
      defaults._id,
      { $set: updates },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.json({ content: contentResponse(content), message: 'About Me content has been saved.' });
  } catch (error) {
    return next(error);
  }
});

admin.post('/photo', upload.single('photo'), async (req, res, next) => {
  let asset;
  try {
    if (!req.file || !allowedTypes.has(req.file.mimetype) || !isValidImage(req.file)) {
      return res.status(400).json({ message: 'Choose a valid JPEG, PNG, or WebP image.' });
    }
    asset = await Asset.create({
      kind: 'portfolio',
      mimeType: req.file.mimetype,
      data: req.file.buffer
    });
    const current = await AboutContent.findById(defaults._id).select('profilePhoto');
    const previousPhoto = current?.profilePhoto;
    const initialContent = { ...defaults };
    delete initialContent.profilePhoto;
    delete initialContent._id;
    const content = await AboutContent.findByIdAndUpdate(
      defaults._id,
      { $set: { profilePhoto: asset._id }, $setOnInsert: initialContent },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    if (previousPhoto) {
      try {
        await Asset.deleteOne({ _id: previousPhoto, kind: 'portfolio' });
      } catch (cleanupError) {
        console.error('Could not remove the previous portfolio profile photo:', cleanupError.stack || cleanupError);
      }
    }
    return res.status(201).json({
      content: contentResponse(content),
      message: 'Profile photo has been updated.'
    });
  } catch (error) {
    if (asset) {
      try {
        await Asset.deleteOne({ _id: asset._id });
      } catch (cleanupError) {
        console.error('Could not remove an incomplete portfolio profile photo:', cleanupError.stack || cleanupError);
      }
    }
    return next(error);
  }
});

admin.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: 'The cropped profile photo must be 3 MB or smaller.' });
    }
    return res.status(400).json({ message: 'Please upload one profile photo at a time.' });
  }
  return next(error);
});

publicRouter.get('/', async (req, res, next) => {
  try {
    const content = await AboutContent.findById(defaults._id);
    return res.json({ content: contentResponse(content) });
  } catch (error) {
    return next(error);
  }
});

publicRouter.get('/profile-photo', async (req, res, next) => {
  try {
    const content = await AboutContent.findById(defaults._id).select('profilePhoto');
    if (!content?.profilePhoto) return res.status(404).end();
    const asset = await Asset.findOne({ _id: content.profilePhoto, kind: 'portfolio' }).select('+data');
    if (!asset) return res.status(404).end();
    res.set({
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline'
    });
    return res.type(asset.mimeType).send(asset.data);
  } catch (error) {
    return next(error);
  }
});

module.exports = { admin, public: publicRouter };
