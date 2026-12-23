export function slugify(name) {
  return name.normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'prodotto';
}

// L'indice univoco decide anche in caso di creazioni concorrenti.
export async function withProductSlug(name, write) {
  const base = slugify(name);
  for (let n = 1; ; n++) {
    try {
      return await write(n === 1 ? base : `${base}-${n}`);
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.slug) throw error;
    }
  }
}
