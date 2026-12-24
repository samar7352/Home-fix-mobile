function modelsForBrand(services) {
  const models = new Map();
  services.forEach(service => {
    const model = models.get(service.model);
    if (!model) {
      models.set(service.model, {
        name: service.model,
        image: service.modelImage || service.previewImage || '',
        details: service.modelDetails || ''
      });
      return;
    }
    if (!model.image) model.image = service.modelImage || service.previewImage || '';
    if (!model.details) model.details = service.modelDetails || '';
  });
  return [...models.values()];
}

module.exports = { modelsForBrand };
