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
};

export const PRODUCT_OPTIONS = Object.values(PRODUCTS);

export const getProduct = (productId) =>
  PRODUCT_OPTIONS.find((product) => product.id === productId) || null;

export const isProductPage = (pageId) =>
  PRODUCT_OPTIONS.some(
    (product) => product.id !== PRODUCTS.water.id && product.id === pageId,
  );

  ghana-pos-monorepo/
│
├── packages/
│   ├── core/
│   │   ├── db/                    # Dexie.js schema + Outbox sync queue to Supabase
│   │   ├── event-bus/             # Typed Pub/Sub events
│   │   ├── auth/                  # Offline PIN lock + cached Supabase JWT session
│   │   ├── hardware/              # WebUSB / WebSerial thermal printer & barcode listener
│   │   └── types/                 # Shared types (pesewas integers, UUIDv7)
│   ├── ui/                        # Tailwind v4 touch + keyboard-first POS components
│   ├── domain-pos-checkout/       # Fast scan cart, hold/recall, offline receipt print
│   ├── domain-inventory/          # Catalog, multi-UOM barcodes, append-only stock ledger
│   ├── domain-payments/           # Cash, MoMo (online STK + offline ref), split tender
│   ├── domain-tax-ghana/          # VAT/NHIL/GETFund + GRA E-VAT offline queue
│   ├── domain-shifts/             # Till open/close, blind cash count, Z-report
│   └── domain-reports/            # Owner sales & shrinkage dashboards
│
├── tooling/
│   ├── eslint-config/             # Enforces zero cross-domain imports
│   └── tsconfig/