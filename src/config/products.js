export const PRODUCTS = {
  water: {
    id: "water",
    name: "Water Factory",
  },
  electricalShop: {
    id: "electrical-shop",
    name: "Electrical Shop",
  },
  supermarket: {
    id: "supermarket",
    name: "Supermarket",
  },
  pharmacy: {
    id: "pharmacy",
    name: "Pharmacy & Dispensary",
    label: "Pharmacy & Dispensary",
    navItems: [
      { id: "pharmacy:pos", label: "Dispensary & POS", roles: ["owner", "manager", "cashier"] },
      { id: "pharmacy:inventory", label: "Drugs & Batches", roles: ["owner", "manager"] },
      { id: "pharmacy:clinical", label: "Expiry & Rx Register", roles: ["owner", "manager"] },
      { id: "pharmacy:cashbook", label: "Sales & Cashbook", roles: ["owner", "manager", "cashier"] },
      { id: "pharmacy:settings", label: "Pharmacy Settings", roles: ["owner"] },
    ],
  },
};

export const PRODUCT_OPTIONS = Object.values(PRODUCTS);

export const getProduct = (productId) =>
  PRODUCT_OPTIONS.find((product) => product.id === productId) || null;

export const isProductPage = (pageId) =>
  PRODUCT_OPTIONS.some(
    (product) => product.id !== PRODUCTS.water.id && product.id === pageId,
  );
