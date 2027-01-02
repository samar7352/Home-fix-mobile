// Check the account schema without connecting to or writing to a database.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const sharp = require('sharp');
const User = require('./user');
const Asset = require('./asset');
const Repair = require('./repair');
const PasswordReset = require('./password-reset');
const RateLimit = require('./rate-limit');
const ContactMessage = require('./contact-message');
const ServicePrice = require('./service-price');
const RepairService = require('./repair-service');
const DeviceModel = require('./device-model');
const { parseCsv, stringifyCsv } = require('./utils/service-csv');
const { issuesWithoutQualityOptions, qualityOptionsForIssue } = require('./utils/catalog-issues');
const { normalizeRepairIssues, validRepairIssues } = require('./utils/repair-issues');
const { modelsForBrand } = require('./utils/device-catalog');
const { CatalogImageError, imagePresets, optimizeCatalogImage } = require('./utils/catalog-images');
const { app } = require('./server');
const deviceBrands = require('../Frontend/js/device-brands');
const AboutContent = require('./about-content');
const WarrantySettings = require('./warranty-settings');
const { extractBearerToken, hasAdminRole } = require('./require-admin');

test('password accounts require a name, email or phone, and password hash', async () => {
  const user = new User({});
  await assert.rejects(user.validate(), error => {
    assert.equal(error.name, 'ValidationError');
    assert.ok(error.errors.name);
    assert.ok(error.errors.email);
    assert.ok(error.errors.passwordHash);
    return true;
  });
});

test('Google accounts can be created without a local password or phone', async () => {
  const user = new User({ name: 'HomeFix Customer', email: 'customer@example.com', googleId: 'google-subject' });
  await user.validate();
  assert.equal(user.phone, undefined);
  assert.equal(user.passwordHash, undefined);
});

test('account delivery addresses are optional and limited to 500 characters', async () => {
  const user = new User({
    name: 'HomeFix Customer',
    phone: '6202128791',
    passwordHash: 'password-hash',
    address: 'Bhagalpur'
  });
  await user.validate();
  assert.equal(user.address, 'Bhagalpur');

  const invalidUser = new User({
    name: 'HomeFix Customer',
    phone: '6202128791',
    passwordHash: 'password-hash',
    address: 'x'.repeat(501)
  });
  await assert.rejects(invalidUser.validate(), error => {
    assert.equal(error.name, 'ValidationError');
    assert.ok(error.errors.address);
    return true;
  });
});

test('password hashes are not included in normal user queries', () => {
  assert.equal(User.schema.path('passwordHash').options.select, false);
});

test('phone numbers are unique and emails are unique when present', () => {
  assert.equal(User.schema.path('phone').options.unique, true);
  assert.equal(User.schema.path('phone').options.sparse, true);
  assert.equal(User.schema.path('address').options.default, '');
  assert.equal(User.schema.path('email').options.unique, true);
  assert.equal(User.schema.path('email').options.sparse, true);
  assert.equal(User.schema.path('googleId').options.unique, true);
  assert.equal(User.schema.path('googleId').options.sparse, true);
});

test('account images require an owner while public portfolio images can be unowned', () => {
  const ownerRequired = Asset.schema.path('owner').options.required;
  assert.equal(ownerRequired.call({ kind: 'profile' }), true);
  assert.equal(ownerRequired.call({ kind: 'device' }), true);
  assert.equal(ownerRequired.call({ kind: 'portfolio' }), false);
  assert.equal(Asset.schema.path('data').options.select, false);
  assert.deepEqual(Asset.schema.path('mimeType').enumValues, ['image/jpeg', 'image/png', 'image/webp']);
  assert.deepEqual(Asset.schema.path('kind').enumValues, ['profile', 'device', 'portfolio']);
});

test('admin access reads the role from verified Clerk JWT metadata without case sensitivity', () => {
  assert.equal(hasAdminRole({ metadata: { role: 'Admin' } }), true);
  assert.equal(hasAdminRole({ metadata: { role: 'admin' } }), true);
  assert.equal(hasAdminRole({ metadata: { role: 'ADMIN' } }), true);
  assert.equal(hasAdminRole({ metadata: { roles: ['admin'] } }), false);
  assert.equal(hasAdminRole({ metadata: {} }), false);
  assert.equal(hasAdminRole({ publicMetadata: { role: 'admin' } }), false);
  assert.equal(hasAdminRole(null), false);
});

test('admin auth extracts a single Bearer token from the Authorization header', () => {
  const request = authorization => ({ get: () => authorization });
  assert.equal(extractBearerToken(request('Bearer header.payload.signature')), 'header.payload.signature');
  assert.equal(extractBearerToken(request('  bEaReR   header.payload.signature  ')), 'header.payload.signature');
  assert.equal(extractBearerToken(request('Basic header.payload.signature')), null);
  assert.equal(extractBearerToken(request('Bearer')), null);
  assert.equal(extractBearerToken(request('Bearer first second')), null);
});

test('portfolio content has editable profile, skills, project, social, and photo fields', () => {
  for (const field of [
    'name', 'journey', 'skills', 'projectTitle', 'projectDescription',
    'projectHighlights', 'githubUrl', 'linkedinUrl', 'profilePhoto'
  ]) {
    assert.ok(AboutContent.Model.schema.path(field), `Expected About Me field ${field}`);
  }
  assert.equal(AboutContent.defaults.name, 'Mohammad Samar Anwar');
  assert.ok(AboutContent.defaults.skills.includes('Node.js'));
  assert.ok(AboutContent.defaults.skills.includes('MongoDB'));
});

test('repair requests support registered and guest customers with tracked amounts', () => {
  assert.equal(Repair.schema.path('owner').options.required, undefined);
  assert.equal(Repair.schema.path('customerName').options.required, true);
  assert.equal(Repair.schema.path('phone').options.required, true);
  assert.equal(Repair.schema.path('amount').defaultValue, 0);
  assert.equal(Repair.schema.path('deliveryFee').defaultValue, null);
  assert.equal(Repair.schema.path('partsFee').defaultValue, null);
  assert.equal(Repair.schema.path('technicianFee').defaultValue, null);
  assert.equal(Repair.schema.path('technicianName').defaultValue, '');
  assert.equal(Repair.schema.path('technicianPhone').defaultValue, '');
  assert.equal(Repair.schema.path('deliveryFee').options.max, 1000000);
  assert.equal(Repair.schema.path('issue').options.maxlength, 1218);
  assert.ok(Repair.schema.path('issues'));
  assert.deepEqual(new Repair({}).issues, []);
  assert.deepEqual(Repair.schema.path('status').enumValues, [
    'Request received',
    'Confirmed',
    'In progress',
    'Ready for pickup',
    'Completed',
    'Cancelled',
    'Repair declined'
  ]);
});

test('repair issue normalization accepts one or multiple distinct services and rejects invalid lists', () => {
  assert.deepEqual(normalizeRepairIssues('Screen Replacement'), ['Screen Replacement']);
  assert.deepEqual(normalizeRepairIssues(undefined, ['Screen Replacement', 'Battery Replacement']), [
    'Screen Replacement',
    'Battery Replacement'
  ]);
  assert.equal(normalizeRepairIssues(undefined, []), null);
  assert.equal(normalizeRepairIssues(undefined, ['Screen Replacement', 'Screen Replacement']), null);
  assert.equal(normalizeRepairIssues(undefined, ['x'.repeat(121)]), null);
  assert.equal(normalizeRepairIssues(undefined, Array(11).fill('Screen Replacement')), null);
  assert.equal(normalizeRepairIssues(undefined, 'Screen Replacement'), null);
});

test('repair issue validation accepts only the supported booking choices', () => {
  assert.equal(validRepairIssues(['Battery Replacement', 'Software Issue']), true);
  assert.equal(validRepairIssues(['Tempered Glass Replacement', 'Other / Not Sure']), true);
  assert.equal(validRepairIssues(['Temped Glass Replacement', 'Other / not sure']), true);
  assert.equal(validRepairIssues(['Software support']), false);
  assert.equal(validRepairIssues(['Screen & display']), false);
});

test('repair records validate and retain multiple selected service issues', async () => {
  const issues = ['Screen Replacement', 'Battery Replacement'];
  const repair = new Repair({
    customerName: 'HomeFix Customer',
    phone: '6202128791',
    reference: 'HF-12345678',
    brand: 'Apple',
    model: 'iPhone 15',
    issue: issues.join(', '),
    issues,
    address: 'Bhagalpur',
    slot: 'Tomorrow morning'
  });
  await repair.validate();
  assert.deepEqual(repair.issues, issues);
});

test('repair warranty choices and manual release state are stored with payment and feedback details', () => {
  assert.equal(Repair.schema.path('warrantyId').options.unique, true);
  assert.equal(Repair.schema.path('warrantyExpiresAt').defaultValue, null);
  assert.deepEqual(Repair.schema.path('warrantyQuality').enumValues, ['', 'Super Quality', 'Good Quality']);
  assert.equal(Repair.schema.path('warrantyDays').defaultValue, 0);
  assert.equal(Repair.schema.path('warrantyReleasedAt').defaultValue, null);
  assert.deepEqual(Repair.schema.path('paymentStatus').enumValues, ['unpaid', 'paid']);
  assert.equal(Repair.schema.path('paymentOrderId').defaultValue, '');
  assert.deepEqual(Repair.schema.path('paymentOrderPurpose').enumValues, ['repair', 'inspection']);
  assert.equal(Repair.schema.path('inspectionFeeDue').defaultValue, false);
  assert.equal(Repair.schema.path('inspectionFeePaid').defaultValue, false);
  assert.equal(Repair.schema.path('feedbackRating').options.min, 1);
  assert.equal(Repair.schema.path('feedbackRating').options.max, 5);
  assert.equal(Repair.schema.path('feedbackComment').options.maxlength, 1000);
  assert.equal(Repair.schema.path('feedbackAt').defaultValue, null);
});

test('warranty settings default to a 90-day period with released-form access enabled', () => {
  assert.equal(WarrantySettings.schema.path('superQualityDays').defaultValue, 90);
  assert.equal(WarrantySettings.schema.path('superQualityDays').options.min, 1);
  assert.equal(WarrantySettings.schema.path('superQualityDays').options.max, 3650);
  assert.equal(WarrantySettings.schema.path('allowWarrantyAccess').defaultValue, true);
});

test('contact messages and service prices persist validated admin data', () => {
  assert.equal(ContactMessage.schema.path('message').options.maxlength, 3000);
  assert.equal(ContactMessage.schema.path('readAt').defaultValue, null);
  assert.equal(ServicePrice.schema.path('service').options.unique, true);
  assert.equal(ServicePrice.schema.path('amount').options.min, 0);
  assert.equal(ServicePrice.schema.path('amount').options.max, 1000000);
});

test('repair service catalog entries include editable device and warranty details and stay unique per brand, model, and issue', () => {
  for (const field of ['brand', 'model', 'modelImage', 'modelDetails', 'issue', 'qualityOptions', 'warrantyDetails', 'price', 'discountPercent', 'previewImage', 'inStock', 'specialOffer']) {
    assert.ok(RepairService.schema.path(field), `Expected catalog field ${field}`);
  }
  assert.equal(RepairService.schema.path('modelImage').options.maxlength, 1000);
  assert.equal(RepairService.schema.path('modelDetails').options.maxlength, 500);
  assert.equal(RepairService.schema.path('warrantyDetails').options.maxlength, 1000);
  assert.equal(RepairService.schema.path('price').options.max, 1000000);
  assert.equal(RepairService.schema.path('discountPercent').options.max, 100);
  const catalogIndex = RepairService.schema.indexes().find(([keys]) => keys.brand && keys.model && keys.issue);
  assert.ok(catalogIndex);
  assert.equal(catalogIndex[1].unique, true);
});

test('catalog repair issues without quality options stay quality-free through API normalization', () => {
  assert.deepEqual([...issuesWithoutQualityOptions], [
    'Back Glass Replacement',
    'Charging Jack',
    'Speaker Repair',
    'Power Button Repair',
    'Temped Glass Replacement',
    'Mic Repair',
    'Other / Not Sure',
    'Software Issue'
  ]);
  for (const issue of issuesWithoutQualityOptions) {
    assert.deepEqual(qualityOptionsForIssue(issue, ['Normal Quality']), []);
  }
  assert.deepEqual(qualityOptionsForIssue('Screen Replacement', ['Superb Quality']), ['Superb Quality']);
});

test('model images persist independently from repair services and are unique per brand and model', () => {
  for (const field of ['brand', 'model', 'imageUrl']) {
    assert.ok(DeviceModel.schema.path(field), `Expected device model field ${field}`);
  }
  assert.equal(DeviceModel.schema.path('imageUrl').options.required, true);
  assert.equal(DeviceModel.schema.path('imageUrl').options.maxlength, 1000);
  const modelIndex = DeviceModel.schema.indexes().find(([keys]) => keys.brand && keys.model);
  assert.ok(modelIndex);
  assert.equal(modelIndex[1].unique, true);
});

test('catalog image uploads are cropped to their card ratios and optimized as WebP', async t => {
  const source = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: '#234d3d' }
  }).jpeg().toBuffer();
  const createdFiles = [];
  t.after(async () => Promise.all(createdFiles.map(file => fs.unlink(file))));

  for (const kind of ['model', 'repair']) {
    const url = await optimizeCatalogImage({
      buffer: source,
      mimetype: 'image/jpeg'
    }, kind);
    assert.match(url, /^\/assets\/catalog\/[a-f\d-]+\.webp$/i);
    const file = path.join(__dirname, '..', 'Frontend', 'assets', 'catalog', path.basename(url));
    createdFiles.push(file);
    const metadata = await sharp(await fs.readFile(file)).metadata();
    assert.equal(metadata.format, 'webp');
    assert.equal(metadata.width, imagePresets[kind].width);
    assert.equal(metadata.height, imagePresets[kind].height);
  }
});

test('model-not-listed repair requests require an authenticated account', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const body = JSON.stringify({
    name: 'HomeFix Customer',
    phone: '6202128791',
    brand: 'Apple',
    model: 'Unlisted model',
    issue: 'Screen Replacement',
    address: 'Bhagalpur',
    slot: 'Wed, Dec 31, 10 am-1 pm'
  });
  const status = await new Promise((resolve, reject) => {
    const request = http.request({
      hostname: '127.0.0.1',
      port,
      path: '/api/account/model-not-listed',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      }
    }, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.on('error', reject);
    request.end(body);
  });

  assert.equal(status, 401);
});

test('Express serves catalog assets at the new path and keeps previous catalog URLs working', async t => {
  const assetDirectory = path.join(__dirname, '..', 'Frontend', 'assets', 'catalog');
  const [filename] = await fs.readdir(assetDirectory);
  assert.ok(filename, 'Expected catalog assets to be present');
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();

  async function getResponse(urlPath, origin) {
    return new Promise((resolve, reject) => {
      http.get({
        hostname: '127.0.0.1',
        port,
        path: urlPath,
        headers: origin ? { Origin: origin } : {}
      }, response => {
        response.resume();
        response.on('end', () => resolve(response));
      }).on('error', reject);
    });
  }

  const liveServerResponse = await getResponse(
    `/uploads/catalog/${encodeURIComponent(filename)}`,
    'http://127.0.0.1:5501'
  );
  assert.equal(liveServerResponse.statusCode, 200);
  assert.equal(liveServerResponse.headers['access-control-allow-origin'], 'http://127.0.0.1:5501');
  assert.equal((await getResponse(`/assets/catalog/${encodeURIComponent(filename)}`)).statusCode, 200);
});

test('frontend API config routes requests through the configured backend URL', async t => {
  const previousApiUrl = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = 'https://backend.example.test/';
  t.after(() => {
    if (previousApiUrl === undefined) {
      delete process.env.NEXT_PUBLIC_API_URL;
    } else {
      process.env.NEXT_PUBLIC_API_URL = previousApiUrl;
    }
  });

  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const script = await new Promise((resolve, reject) => {
    http.get({ hostname: '127.0.0.1', port, path: '/js/api-config.js' }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => resolve(body));
    }).on('error', reject);
  });

  const apiWindow = { location: { origin: 'https://frontend.example.test' } };
  let fetchCall;
  vm.runInNewContext(script, {
    window: apiWindow,
    URL,
    fetch: (url, options) => { fetchCall = { url, options }; }
  });
  assert.equal(apiWindow.hfmApiUrl('/api/repairs'), 'https://backend.example.test/api/repairs');
  apiWindow.hfmFetch('/api/login', { method: 'POST' });
  assert.equal(fetchCall.url, 'https://backend.example.test/api/login');
  assert.equal(fetchCall.options.credentials, 'include');
  assert.equal(fetchCall.options.method, 'POST');
});

test('frontend API config uses the local backend when served by Live Server', async () => {
  const script = await fs.readFile(path.join(__dirname, '..', 'Frontend', 'js', 'api-config.js'), 'utf8');
  const apiWindow = {
    location: {
      hostname: '127.0.0.1',
      port: '5501',
      origin: 'http://127.0.0.1:5501',
      href: 'http://127.0.0.1:5501/Frontend/brand-models.html?brand=Realme'
    }
  };
  vm.runInNewContext(script, { window: apiWindow, URL, fetch: () => {} });
  assert.equal(apiWindow.hfmApiUrl('/api/devices'), 'http://127.0.0.1:5002/api/devices');
  assert.equal(
    apiWindow.hfmImageUrl('/uploads/catalog/phone.webp'),
    'http://127.0.0.1:5501/Frontend/assets/catalog/phone.webp'
  );
  assert.equal(apiWindow.hfmImageUrl('https://images.example.test/phone.webp'), 'https://images.example.test/phone.webp');
});

test('Live Server API requests support credentialed CORS only from local Live Server origins', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();

  async function request(origin) {
    return new Promise((resolve, reject) => {
      const request = http.request({
        hostname: '127.0.0.1',
        port,
        path: '/api/devices',
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'content-type'
        }
      }, response => {
        response.resume();
        response.on('end', () => resolve(response));
      });
      request.on('error', reject);
      request.end();
    });
  }

  const allowed = await request('http://127.0.0.1:5501');
  assert.equal(allowed.statusCode, 204);
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://127.0.0.1:5501');
  assert.equal(allowed.headers['access-control-allow-credentials'], 'true');

  const blocked = await request('https://untrusted.example');
  assert.equal(blocked.headers['access-control-allow-origin'], undefined);
});

test('catalog image uploads reject files that are not valid images', async () => {
  await assert.rejects(
    optimizeCatalogImage({ buffer: Buffer.from('not an image'), mimetype: 'image/jpeg' }, 'model'),
    CatalogImageError
  );
});

test('service catalog CSV round-trips quoted values and blocks spreadsheet formulas', () => {
  const rows = [{
    brand: 'A,B',
    model: 'Model "Plus"',
    modelImage: '/assets/phone.jpg',
    modelDetails: 'A model description',
    issue: 'Screen\nreplacement',
    qualityOptions: ['Normal Quality', 'Superb Quality'],
    warrantyDetails: 'Warranty coverage details',
    price: 2500,
    discountPercent: 10,
    previewImage: '/assets/screen.jpg',
    inStock: true,
    specialOffer: false
  }];
  const csv = stringifyCsv(rows);
  const [parsed] = parseCsv(csv);
  assert.deepEqual(parsed, Object.fromEntries(Object.entries(rows[0]).map(([key, value]) => [
    key,
    key === 'qualityOptions' ? value.join('|') : String(value)
  ])));
  const [legacy] = parseCsv('brand,model,issue,price,discountPercent,previewImage,inStock,specialOffer\nApple,iPhone 16,Screen,100,0,,true,false');
  assert.equal(Object.prototype.hasOwnProperty.call(legacy, 'modelImage'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(legacy, 'modelDetails'), false);
  assert.match(stringifyCsv([{ ...rows[0], brand: '=SUM(1,1)' }]), /"'=SUM\(1,1\)"/);
  assert.throws(() => parseCsv('brand,model,issue\n"unclosed'), /unclosed quoted field/i);
});

test('public device model list deduplicates repair entries and includes model image and details', () => {
  assert.deepEqual(modelsForBrand([
    { model: 'Phone A', modelImage: '/catalog/phone-a.jpg' },
    { model: 'Phone A', modelImage: '/assets/phone-a.jpg', modelDetails: 'Latest model' },
    { model: 'Phone A', modelImage: '', previewImage: '' },
    { model: 'Phone B', modelImage: '', previewImage: '/assets/phone-b.jpg', modelDetails: 'Compact design' }
  ]), [
    { name: 'Phone A', image: '/catalog/phone-a.jpg', details: 'Latest model' },
    { name: 'Phone B', image: '/assets/phone-b.jpg', details: 'Compact design' }
  ]);
});

test('admin device directory includes common Indian phone brands and brand-specific models', () => {
  const brands = new Map(deviceBrands.map(brand => [brand.name, brand.models]));
  for (const brand of ['Apple', 'Motorola', 'Redmi', 'Vivo', 'Google Pixel', 'Samsung', 'iQOO']) {
    assert.ok(brands.has(brand), `Expected ${brand} in the device directory`);
    assert.ok(brands.get(brand).length > 0, `Expected models for ${brand}`);
  }
  assert.equal(brands.has('Google'), false);
  assert.ok(brands.get('Redmi').includes('Redmi Note 14 Pro+ 5G'));
  assert.ok(brands.get('Motorola').includes('moto g85 5G'));
  assert.ok(brands.get('Google Pixel').includes('Pixel 10 Pro'));
});

test('password reset challenges and IP limits expire automatically in MongoDB', () => {
  assert.equal(PasswordReset.schema.path('expiresAt').options.expires, 0);
  assert.equal(PasswordReset.schema.path('attempts').defaultValue, 0);
  assert.equal(RateLimit.schema.path('expiresAt').options.expires, 0);
});
