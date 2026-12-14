// Temporary diagnostic: shows which images Printful returns for each variant.
// Only works while SHOP_DEBUG=1 is set in Vercel. Delete the variable when you're done.
import { pf } from '../../../lib/printful';

export default async function handler(req, res) {
  if (process.env.SHOP_DEBUG !== '1') return res.status(404).json({ error: 'Not found' });
  try {
    const list = await pf('/store/products?limit=100');
    const out = [];
    for (const p of list) {
      const d = await pf(`/store/products/${p.id}`);
      out.push({
        name: d.sync_product?.name,
        thumbnail: d.sync_product?.thumbnail_url,
        variants: (d.sync_variants || []).map((v) => ({
          id: v.id,
          color: v.color,
          size: v.size,
          files: (v.files || []).map((f) => ({ type: f.type, preview_url: f.preview_url })),
        })),
      });
    }
    return res.status(200).json(out);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
