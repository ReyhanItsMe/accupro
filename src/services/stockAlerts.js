/** Produk yang stoknya dilacak dan sudah sampai batas peringatan. */
export function lowStockProducts(products = [], threshold = 5) {
  return (Array.isArray(products) ? products : []).filter(product => (
    product && product.tracks_stock && !product.stock_in_trash && Number(product.stock) <= Number(threshold)
  ))
}
