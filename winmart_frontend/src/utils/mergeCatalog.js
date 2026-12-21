export function mergeCatalogPreservingExisting(existingProducts = []) {
  return Array.isArray(existingProducts) ? existingProducts : [];
}