import api from "./api";

// Ambil daftar baris item transaksi (satu baris = satu item di satu invoice).
// Mengembalikan { items, meta } dari backend.
export const getTransactionItems = async (params = {}) => {
  const res = await api.get("/transactions", { params });
  return res.data.data;
};

// Daftar nama produk untuk dropdown filter.
export const getTransactionProducts = async () => {
  const res = await api.get("/transactions/products");
  return res.data.data;
};

// Detail satu baris item beserta item lain pada invoice yang sama.
export const getTransactionItemDetail = async (itemId) => {
  const res = await api.get(`/transactions/items/${itemId}`);
  return res.data.data;
};
