require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");
const cloudinary = require("cloudinary").v2;
const multer = require("multer");
let Razorpay = null;
try {
  Razorpay = require("razorpay");
} catch (_error) {
  Razorpay = null;
}
let twilio = null;
try {
  twilio = require("twilio");
} catch (_error) {
  twilio = null;
}

const app = express();

const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || "development";
const JWT_SECRET = process.env.JWT_SECRET || "change-this-jwt-secret";
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/jasmitha-fashions";
const FRONTEND_DIR = path.join(__dirname, "..");
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(FRONTEND_DIR, "uploads");
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@jasmithafashions.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin@123";
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || "";
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || "";
const TWILIO_VERIFY_SERVICE_SID = process.env.TWILIO_VERIFY_SERVICE_SID || "";
const ALLOW_DEV_OTP_FALLBACK = process.env.ALLOW_DEV_OTP_FALLBACK === "true" || NODE_ENV !== "production";
const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES || 10);
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "";
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "";
const RAZORPAY_CHECKOUT_SECONDS = Number(process.env.RAZORPAY_CHECKOUT_SECONDS || 900);
const MAX_PRODUCT_IMAGES = 5;
const MAX_PRODUCT_IMAGE_SIZE_MB = 8;

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PRODUCT_IMAGE_SIZE_MB * 1024 * 1024
  }
});
const twilioClient = twilio && TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN ? twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN) : null;
const razorpayClient = Razorpay && RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : null;
const cloudinaryConfigured = Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

if (JWT_SECRET === "change-this-jwt-secret") {
  console.warn("Warning: JWT_SECRET is using the default placeholder value.");
}

if (ADMIN_PASSWORD === "Admin@123") {
  console.warn("Warning: ADMIN_PASSWORD is still using the default seeded password.");
}

if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
}

app.set("trust proxy", 1);
app.disable("x-powered-by");

const allowedOrigins = ALLOWED_ORIGIN
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }

    if (
      !allowedOrigins.length ||
      allowedOrigins.includes(origin) ||
      /^http:\/\/localhost(?::\d+)?$/i.test(origin) ||
      /^http:\/\/127\.0\.0\.1(?::\d+)?$/i.test(origin)
    ) {
      callback(null, true);
      return;
    }

    callback(new Error("Origin not allowed by CORS"));
  }
}));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  if (NODE_ENV === "production" && req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (req.method !== "GET" || req.headers.authorization) {
    res.setHeader("Cache-Control", "no-store");
  }
  next();
});

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(FRONTEND_DIR));
app.use("/uploads", express.static(UPLOADS_DIR));

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, unique: true, required: true, trim: true, lowercase: true },
    password: { type: String, required: true },
    mobile: { type: String, required: true, trim: true },
    role: { type: String, enum: ["customer", "admin"], default: "customer" },
    addresses: {
      type: [
        new mongoose.Schema(
          {
            label: { type: String, trim: true, default: "Home" },
            fullName: { type: String, required: true, trim: true },
            mobile: { type: String, required: true, trim: true },
            line1: { type: String, required: true, trim: true },
            city: { type: String, required: true, trim: true },
            state: { type: String, required: true, trim: true },
            postalCode: { type: String, required: true, trim: true },
            isDefault: { type: Boolean, default: false }
          },
          { _id: true }
        )
      ],
      default: []
    }
  },
  { timestamps: true }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, min: 0 },
    category: { type: String, trim: true, default: "Collection" },
    size: { type: String, trim: true, default: "Free Size" },
    description: { type: String, trim: true, default: "" },
    image: { type: String, required: true, trim: true },
    images: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: {
        validator(value) {
          return Array.isArray(value) && value.length >= 1 && value.length <= MAX_PRODUCT_IMAGES;
        },
        message: `Products must have between 1 and ${MAX_PRODUCT_IMAGES} images`
      }
    },
    stockQty: { type: Number, default: 10, min: 0 },
    available: { type: Boolean, default: true },
    featured: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
    name: { type: String, required: true },
    image: { type: String, default: "" },
    category: { type: String, default: "Collection" },
    price: { type: Number, required: true, min: 0 },
    qty: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);

const reviewSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, trim: true, default: "" },
    comment: { type: String, trim: true, required: true, maxlength: 800 }
  },
  { timestamps: true }
);

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    label: { type: String, trim: true, default: "" },
    type: { type: String, enum: ["percent", "flat"], required: true },
    value: { type: Number, required: true, min: 0 },
    minOrderAmount: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, default: null, min: 0 },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const storefrontCategoryCardSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true },
    category: { type: String, trim: true, default: "" },
    image: { type: String, trim: true, required: true }
  },
  { _id: false }
);

const storefrontSchema = new mongoose.Schema(
  {
    heroEyebrow: { type: String, trim: true, default: "Welcome back" },
    heroTitle: { type: String, trim: true, default: "Jasmitha Designers" },
    heroSubtitle: {
      type: String,
      trim: true,
      default: "Start from your home page, explore boutique collections, and then open Products when you want the full shopping catalog."
    },
    heroPrimaryLabel: { type: String, trim: true, default: "Open Products" },
    heroPrimaryHref: { type: String, trim: true, default: "products.html" },
    heroSecondaryLabel: { type: String, trim: true, default: "My Account" },
    heroSecondaryHref: { type: String, trim: true, default: "account.html" },
    heroImages: {
      type: [{ type: String, trim: true }],
      default: []
    },
    featuredSectionKicker: { type: String, trim: true, default: "Featured" },
    featuredSectionTitle: { type: String, trim: true, default: "Selected pieces from the catalog." },
    categoryCards: {
      type: [storefrontCategoryCardSchema],
      default: []
    },
    featuredProductIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
      default: []
    }
  },
  { timestamps: true }
);

const orderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    couponCode: { type: String, default: "" },
    paymentMethod: { type: String, default: "Cash on Delivery" },
    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed"],
      default: "Pending"
    },
    paymentProvider: { type: String, default: "cod" },
    razorpayOrderId: { type: String, default: "" },
    razorpayPaymentId: { type: String, default: "" },
    paidAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["Pending", "Confirmed", "Packed", "Shipped", "Delivered", "Cancelled"],
      default: "Pending"
    },
    shippingAddress: {
      fullName: { type: String, required: true },
      mobile: { type: String, required: true },
      line1: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true }
    }
  },
  { timestamps: true }
);

const checkoutSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    couponCode: { type: String, default: "" },
    shippingAddress: {
      fullName: { type: String, required: true },
      mobile: { type: String, required: true },
      line1: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true }
    },
    paymentProvider: { type: String, default: "razorpay" },
    providerOrderId: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);

const pendingOtpSchema = new mongoose.Schema(
  {
    purpose: { type: String, enum: ["signup", "profile_update", "password_reset"], required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    targetMobile: { type: String, required: true },
    payload: { type: Object, required: true },
    provider: { type: String, enum: ["twilio", "dev"], required: true },
    codeHash: { type: String, default: null },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);

pendingOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
checkoutSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
productSchema.index({ available: 1, featured: -1, createdAt: -1 });
productSchema.index({ category: 1, createdAt: -1 });

productSchema.virtual("isOnSale").get(function isOnSale() {
  return typeof this.originalPrice === "number" && this.originalPrice > this.price;
});

productSchema.virtual("averageRating").get(function averageRating() {
  return this._averageRating ?? 0;
});

productSchema.virtual("reviewCount").get(function reviewCount() {
  return this._reviewCount ?? 0;
});

productSchema.set("toJSON", { virtuals: true });
productSchema.set("toObject", { virtuals: true });

const User = mongoose.model("User", userSchema);
const Product = mongoose.model("Product", productSchema);
const Order = mongoose.model("Order", orderSchema);
const CheckoutSession = mongoose.model("CheckoutSession", checkoutSessionSchema);
const PendingOtp = mongoose.model("PendingOtp", pendingOtpSchema);
const Review = mongoose.model("Review", reviewSchema);
const Coupon = mongoose.model("Coupon", couponSchema);
const Storefront = mongoose.model("Storefront", storefrontSchema);

const starterProducts = [
  {
    name: "Ruby Wedding Saree",
    price: 3499,
    originalPrice: 4299,
    category: "Sarees",
    size: "Free Size",
    description: "A rich woven saree with festive drape and bridal energy.",
    image: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=80",
    images: ["https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=80"],
    stockQty: 8,
    available: true,
    featured: true
  },
  {
    name: "Temple Bridal Necklace Set",
    price: 2399,
    originalPrice: 2999,
    category: "Jewellery",
    size: "Free Size",
    description: "Detailed temple jewellery set with a standout wedding finish.",
    image: "https://images.unsplash.com/photo-1589128777073-263566ae5e4d?auto=format&fit=crop&w=1200&q=80",
    images: ["https://images.unsplash.com/photo-1589128777073-263566ae5e4d?auto=format&fit=crop&w=1200&q=80"],
    stockQty: 12,
    available: true,
    featured: true
  }
];

const starterCoupons = [
  {
    code: "WELCOME200",
    label: "Welcome offer",
    type: "flat",
    value: 200,
    minOrderAmount: 1500,
    active: true
  },
  {
    code: "FESTIVE10",
    label: "Festive savings",
    type: "percent",
    value: 10,
    minOrderAmount: 2000,
    maxDiscount: 500,
    active: true
  }
];

const defaultStorefrontHeroImages = [
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1583391733956-6c78276477e2?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=900&q=80"
];

const defaultStorefrontCategoryCards = [
  {
    title: "Sarees",
    category: "Sarees",
    image: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80"
  },
  {
    title: "Clothing",
    category: "Clothing",
    image: "https://images.unsplash.com/photo-1615874959474-d609969a20ed?auto=format&fit=crop&w=600&q=80"
  },
  {
    title: "Dress Materials",
    category: "Dress Materials",
    image: "https://images.unsplash.com/photo-1611652022419-a9419f74343d?auto=format&fit=crop&w=600&q=80"
  },
  {
    title: "Accessories",
    category: "Accessories",
    image: "https://images.unsplash.com/photo-1621184455862-c163dfb30e0f?auto=format&fit=crop&w=600&q=80"
  },
  {
    title: "Bags",
    category: "Bags",
    image: "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=600&q=80"
  },
  {
    title: "Lehengas",
    category: "Lehengas",
    image: "https://images.unsplash.com/photo-1612423284934-2850a4ea6b0f?auto=format&fit=crop&w=600&q=80"
  }
];

function defaultStorefrontSettings() {
  return {
    heroEyebrow: "Welcome back",
    heroTitle: "Jasmitha Designers",
    heroSubtitle: "Start from your home page, explore boutique collections, and then open Products when you want the full shopping catalog.",
    heroPrimaryLabel: "Open Products",
    heroPrimaryHref: "products.html",
    heroSecondaryLabel: "My Account",
    heroSecondaryHref: "account.html",
    heroImages: [...defaultStorefrontHeroImages],
    featuredSectionKicker: "Featured",
    featuredSectionTitle: "Selected pieces from the catalog.",
    categoryCards: defaultStorefrontCategoryCards.map((card) => ({ ...card })),
    featuredProductIds: []
  };
}

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
}

function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    addresses: Array.isArray(user.addresses) ? user.addresses : []
  };
}

function sanitizeStorefrontSettings(doc) {
  const defaults = defaultStorefrontSettings();
  const source = doc?.toObject ? doc.toObject() : (doc || {});
  const heroImages = dedupeImages(Array.isArray(source.heroImages) ? source.heroImages : defaults.heroImages).slice(0, 3);
  const categoryCards = (Array.isArray(source.categoryCards) ? source.categoryCards : defaults.categoryCards)
    .map((card, index) => ({
      title: String(card?.title || defaults.categoryCards[index]?.title || "").trim(),
      category: String(card?.category || defaults.categoryCards[index]?.category || "").trim(),
      image: String(card?.image || defaults.categoryCards[index]?.image || "").trim()
    }))
    .filter((card) => card.title && card.image)
    .slice(0, 6);

  return {
    heroEyebrow: String(source.heroEyebrow || defaults.heroEyebrow).trim(),
    heroTitle: String(source.heroTitle || defaults.heroTitle).trim(),
    heroSubtitle: String(source.heroSubtitle || defaults.heroSubtitle).trim(),
    heroPrimaryLabel: String(source.heroPrimaryLabel || defaults.heroPrimaryLabel).trim(),
    heroPrimaryHref: String(source.heroPrimaryHref || defaults.heroPrimaryHref).trim(),
    heroSecondaryLabel: String(source.heroSecondaryLabel || defaults.heroSecondaryLabel).trim(),
    heroSecondaryHref: String(source.heroSecondaryHref || defaults.heroSecondaryHref).trim(),
    heroImages: heroImages.length ? heroImages : [...defaults.heroImages],
    featuredSectionKicker: String(source.featuredSectionKicker || defaults.featuredSectionKicker).trim(),
    featuredSectionTitle: String(source.featuredSectionTitle || defaults.featuredSectionTitle).trim(),
    categoryCards: categoryCards.length ? categoryCards : defaults.categoryCards.map((card) => ({ ...card })),
    featuredProductIds: Array.isArray(source.featuredProductIds) ? source.featuredProductIds.map((id) => String(id)).filter(Boolean) : []
  };
}

async function getStorefrontSettingsDoc() {
  let settings = await Storefront.findOne();
  if (!settings) {
    settings = await Storefront.create(defaultStorefrontSettings());
  }
  return settings;
}

function normalizeStorefrontPayload(body = {}) {
  const defaults = defaultStorefrontSettings();
  const heroImages = dedupeImages(Array.isArray(body.heroImages) ? body.heroImages : []).slice(0, 3);
  const categoryCards = (Array.isArray(body.categoryCards) ? body.categoryCards : [])
    .map((card, index) => ({
      title: String(card?.title || "").trim(),
      category: String(card?.category || "").trim(),
      image: String(card?.image || "").trim()
    }))
    .filter((card) => card.title && card.image)
    .slice(0, 6);

  return {
    heroEyebrow: String(body.heroEyebrow || defaults.heroEyebrow).trim(),
    heroTitle: String(body.heroTitle || defaults.heroTitle).trim(),
    heroSubtitle: String(body.heroSubtitle || defaults.heroSubtitle).trim(),
    heroPrimaryLabel: String(body.heroPrimaryLabel || defaults.heroPrimaryLabel).trim(),
    heroPrimaryHref: String(body.heroPrimaryHref || defaults.heroPrimaryHref).trim(),
    heroSecondaryLabel: String(body.heroSecondaryLabel || defaults.heroSecondaryLabel).trim(),
    heroSecondaryHref: String(body.heroSecondaryHref || defaults.heroSecondaryHref).trim(),
    heroImages: heroImages.length ? heroImages : [...defaults.heroImages],
    featuredSectionKicker: String(body.featuredSectionKicker || defaults.featuredSectionKicker).trim(),
    featuredSectionTitle: String(body.featuredSectionTitle || defaults.featuredSectionTitle).trim(),
    categoryCards: categoryCards.length ? categoryCards : defaults.categoryCards.map((card) => ({ ...card })),
    featuredProductIds: dedupeImages(Array.isArray(body.featuredProductIds) ? body.featuredProductIds.map((id) => String(id)) : [])
  };
}

async function resolveStorefrontFeaturedProducts(featuredProductIds = []) {
  const ids = featuredProductIds.map((id) => String(id)).filter(Boolean);
  if (ids.length) {
    const products = await Product.find({ _id: { $in: ids }, available: true });
    const map = new Map(products.map((product) => [String(product._id), product]));
    return attachProductReviewSummary(ids.map((id) => map.get(id)).filter(Boolean));
  }

  const result = await findProductsPage({
    sort: "featured",
    limit: 6
  });
  return result.items;
}

async function uploadStorefrontImage(file, folder, index = 0) {
  if (!cloudinaryConfigured) {
    throw new Error("Cloudinary is required for storefront image uploads. Add Cloudinary keys in backend/.env first.");
  }

  const baseName = path.parse(file.originalname || `storefront-${Date.now()}-${index}`).name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || `storefront-${Date.now()}-${index}`;

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        public_id: `${Date.now()}-${index}-${baseName}`,
        overwrite: false
      },
      (error, uploadResult) => {
        if (error) reject(error);
        else resolve(uploadResult);
      }
    );
    stream.end(file.buffer);
  });

  return result.secure_url;
}

function normalizeStockQty(value, fallback = 0) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (Number.isNaN(parsed) || parsed < 0) throw new Error("Stock quantity must be 0 or more");
  return Math.floor(parsed);
}

function normalizeShippingAddress(shippingAddress = {}) {
  const requiredAddressFields = ["fullName", "mobile", "line1", "city", "state", "postalCode"];
  for (const field of requiredAddressFields) {
    if (!shippingAddress?.[field]) {
      throw new Error("Complete shipping address is required");
    }
  }

  return {
    fullName: String(shippingAddress.fullName).trim(),
    mobile: normalizePhoneNumber(shippingAddress.mobile),
    line1: String(shippingAddress.line1).trim(),
    city: String(shippingAddress.city).trim(),
    state: String(shippingAddress.state).trim(),
    postalCode: String(shippingAddress.postalCode).trim()
  };
}

function normalizeSavedAddress(address = {}) {
  return {
    label: String(address.label || "Home").trim() || "Home",
    ...normalizeShippingAddress(address),
    isDefault: Boolean(address.isDefault)
  };
}

function validatePasswordStrength(value) {
  const password = String(value || "");
  if (password.length < 6) {
    throw new Error("Password must be at least 6 characters");
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("Password must include at least one letter and one number");
  }
}

async function buildOrderItems(items) {
  if (!Array.isArray(items) || !items.length) {
    throw new Error("Cart is empty");
  }

  const productIds = items.map((item) => item.id).filter(Boolean);
  const products = await Product.find({ _id: { $in: productIds } });
  const productMap = new Map(products.map((product) => [String(product._id), product]));

  return items.map((item) => {
    const product = productMap.get(String(item.id));
    if (!product) {
      throw new Error(`Product no longer exists: ${item.name || item.id}`);
    }
    if (!product.available) {
      throw new Error(`${product.name} is currently unavailable`);
    }
    const requestedQty = Math.max(1, Number(item.qty) || 1);
    if ((product.stockQty ?? 0) < requestedQty) {
      throw new Error(`${product.name} only has ${product.stockQty} item(s) left in stock`);
    }

    return {
      productId: product._id,
      name: product.name,
      image: product.image,
      category: product.category,
      price: product.price,
      qty: requestedQty
    };
  });
}

async function reduceOrderStock(orderItems) {
  const session = arguments[1]?.session;
  for (const item of orderItems) {
    const updated = await Product.findOneAndUpdate(
      {
        _id: item.productId,
        available: true,
        stockQty: { $gte: item.qty }
      },
      [
        {
          $set: {
            stockQty: { $subtract: ["$stockQty", item.qty] },
            available: { $gt: [{ $subtract: ["$stockQty", item.qty] }, 0] }
          }
        }
      ],
      { returnDocument: "after", session, updatePipeline: true }
    );

    if (!updated) {
      throw new Error(`${item.name} is no longer available in the requested quantity`);
    }
  }
}

async function createCustomerOrder({
  userId,
  items,
  shippingAddress,
  paymentMethod,
  paymentStatus,
  paymentProvider,
  discount = 0,
  couponCode = "",
  razorpayOrderId = "",
  razorpayPaymentId = "",
  paidAt = null,
  session = null
}) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const normalizedDiscount = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - normalizedDiscount);
  await reduceOrderStock(items, { session });

  const order = new Order({
    userId,
    items,
    subtotal,
    discount: normalizedDiscount,
    total,
    couponCode,
    paymentMethod,
    paymentStatus,
    paymentProvider,
    razorpayOrderId,
    razorpayPaymentId,
    paidAt,
    shippingAddress
  });
  return order.save({ session });
}

function verifyRazorpaySignature({ orderId, paymentId, signature }) {
  const expected = crypto
    .createHmac("sha256", RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  return expected === signature;
}

async function attachProductReviewSummary(products) {
  const list = Array.isArray(products) ? products : [products];
  const productIds = list.map((product) => product?._id).filter(Boolean);
  if (!productIds.length) return products;

  const summaries = await Review.aggregate([
    { $match: { productId: { $in: productIds } } },
    {
      $group: {
        _id: "$productId",
        averageRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 }
      }
    }
  ]);

  const summaryMap = new Map(summaries.map((item) => [String(item._id), item]));
  list.forEach((product) => {
    const summary = summaryMap.get(String(product._id));
    product._averageRating = summary ? Number(summary.averageRating.toFixed(1)) : 0;
    product._reviewCount = summary ? summary.reviewCount : 0;
  });

  return products;
}

function normalizeCouponCode(code) {
  return String(code || "").trim().toUpperCase();
}

function calculateCouponDiscount(coupon, subtotal) {
  if (!coupon || subtotal <= 0) return 0;
  let discount = 0;

  if (coupon.type === "percent") {
    discount = Math.round((subtotal * coupon.value) / 100);
  } else {
    discount = Math.round(coupon.value);
  }

  if (coupon.maxDiscount) {
    discount = Math.min(discount, coupon.maxDiscount);
  }

  return Math.max(0, Math.min(discount, subtotal));
}

async function validateCouponForSubtotal(code, subtotal) {
  const normalizedCode = normalizeCouponCode(code);
  if (!normalizedCode) {
    return { coupon: null, discount: 0, subtotal, total: subtotal };
  }

  const coupon = await Coupon.findOne({ code: normalizedCode, active: true });
  if (!coupon) {
    throw new Error("Coupon code is invalid or inactive");
  }

  if (subtotal < Number(coupon.minOrderAmount || 0)) {
    throw new Error(`This coupon requires a minimum order of ${new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(coupon.minOrderAmount)}`);
  }

  const discount = calculateCouponDiscount(coupon, subtotal);
  return {
    coupon,
    discount,
    subtotal,
    total: Math.max(0, subtotal - discount)
  };
}

async function restoreOrderStock(order) {
  const session = arguments[1]?.session;
  for (const item of order.items) {
    if (!item.productId) continue;
    await Product.findByIdAndUpdate(
      item.productId,
      [
        {
          $set: {
            stockQty: { $add: ["$stockQty", item.qty] },
            available: true
          }
        }
      ],
      { session, updatePipeline: true }
    );
  }
}

function buildOtpResponse(verification) {
  const response = {
    verificationId: verification._id,
    expiresAt: verification.expiresAt,
    targetMobile: verification.targetMobile
  };

  if (verification.provider === "dev" && verification.devCode) {
    response.devOtp = verification.devCode;
  }

  return response;
}

function normalizePhoneNumber(value) {
  const raw = String(value || "").trim();
  if (!raw) throw new Error("Mobile number is required");

  const digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) {
    const cleaned = `+${digits.slice(1).replace(/\D/g, "")}`;
    if (cleaned.length < 11 || cleaned.length > 16) throw new Error("Enter a valid mobile number with country code");
    return cleaned;
  }

  const numbersOnly = digits.replace(/\D/g, "");
  if (numbersOnly.length === 10) return `+91${numbersOnly}`;
  if (numbersOnly.length === 12 && numbersOnly.startsWith("91")) return `+${numbersOnly}`;
  throw new Error("Enter a valid mobile number. Use 10 digits or include country code.");
}

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function createPendingOtp({ purpose, userId = null, targetMobile, payload }) {
  const normalizedMobile = normalizePhoneNumber(targetMobile);
  await PendingOtp.deleteMany({ purpose, userId, targetMobile: normalizedMobile });
  const twilioReady = Boolean(twilioClient && TWILIO_VERIFY_SERVICE_SID);

  if (!twilioReady && !ALLOW_DEV_OTP_FALLBACK) {
    throw new Error("OTP service is not configured correctly. Please contact support.");
  }

  const verification = new PendingOtp({
    purpose,
    userId,
    targetMobile: normalizedMobile,
    payload,
    provider: twilioReady ? "twilio" : "dev",
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000)
  });

  let devCode = null;
  if (verification.provider === "twilio") {
    await twilioClient.verify.v2.services(TWILIO_VERIFY_SERVICE_SID).verifications.create({
      to: normalizedMobile,
      channel: "sms"
    });
  } else {
    devCode = generateOtp();
    verification.codeHash = await bcrypt.hash(devCode, 10);
    console.log(`[OTP DEV] ${purpose} for ${normalizedMobile}: ${devCode}`);
  }

  await verification.save();
  verification.devCode = devCode;
  return verification;
}

async function verifyPendingOtp({ verificationId, otp }) {
  const verification = await PendingOtp.findById(verificationId);
  if (!verification) throw new Error("OTP session not found");
  if (verification.expiresAt < new Date()) {
    await PendingOtp.findByIdAndDelete(verification._id);
    throw new Error("OTP expired. Please request a new code.");
  }

  if (verification.provider === "twilio") {
    const result = await twilioClient.verify.v2.services(TWILIO_VERIFY_SERVICE_SID).verificationChecks.create({
      to: verification.targetMobile,
      code: String(otp || "").trim()
    });
    if (result.status !== "approved") {
      throw new Error("Invalid OTP");
    }
  } else {
    const isMatch = await bcrypt.compare(String(otp || "").trim(), verification.codeHash || "");
    if (!isMatch) throw new Error("Invalid OTP");
  }

  return verification;
}

function parseImageList(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item || "").trim()).filter(Boolean);
    }
  } catch (_error) {
    // Fall through to plain-text parsing.
  }
  return String(value)
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function dedupeImages(images) {
  return [...new Set(images.map((item) => String(item || "").trim()).filter(Boolean))];
}

function getProductUploadFiles(req) {
  const allowedFieldNames = new Set(["imageFiles", "imageFile", "productImageFile", "productImageFiles"]);
  if (Array.isArray(req.files)) {
    return req.files.filter((file) => allowedFieldNames.has(file.fieldname));
  }

  return [
    ...(Array.isArray(req.files?.imageFiles) ? req.files.imageFiles : []),
    ...(Array.isArray(req.files?.imageFile) ? req.files.imageFile : []),
    ...(Array.isArray(req.files?.productImageFile) ? req.files.productImageFile : []),
    ...(Array.isArray(req.files?.productImageFiles) ? req.files.productImageFiles : []),
    ...(req.file ? [req.file] : [])
  ].filter(Boolean);
}

async function uploadCloudinaryImage(file, index = 0) {
  if (!cloudinaryConfigured) {
    throw new Error("Cloudinary is required for laptop image uploads. Add Cloudinary keys in backend/.env first.");
  }

  const baseName = path.parse(file.originalname || `product-${Date.now()}-${index}`).name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || `product-${Date.now()}-${index}`;

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "jasmitha-fashions/products",
        resource_type: "image",
        public_id: `${Date.now()}-${index}-${baseName}`,
        overwrite: false
      },
      (error, uploadResult) => {
        if (error) reject(error);
        else resolve(uploadResult);
      }
    );
    stream.end(file.buffer);
  });

  return result.secure_url;
}

async function collectProductImages(req, { requireAtLeastOne = false } = {}) {
  const existingImages = parseImageList(req.body.existingImages);
  const imageUrls = dedupeImages([
    ...parseImageList(req.body.imageUrls),
    ...parseImageList(req.body.image)
  ]);
  const files = getProductUploadFiles(req);

  if (files.length > MAX_PRODUCT_IMAGES) {
    throw new Error(`You can upload up to ${MAX_PRODUCT_IMAGES} images at a time`);
  }

  const uploadedImages = await Promise.all(files.map((file, index) => uploadCloudinaryImage(file, index)));
  const images = dedupeImages([...existingImages, ...imageUrls, ...uploadedImages]);

  if (images.length > MAX_PRODUCT_IMAGES) {
    throw new Error(`Each product can have a maximum of ${MAX_PRODUCT_IMAGES} images`);
  }

  if (requireAtLeastOne && !images.length) {
    throw new Error("Add at least one product image");
  }

  return images;
}

function normalizeProductImageFields(images) {
  const normalized = dedupeImages(images).slice(0, MAX_PRODUCT_IMAGES);
  if (!normalized.length) {
    throw new Error("Add at least one product image");
  }
  return {
    image: normalized[0],
    images: normalized
  };
}

function normalizePositiveInteger(value, fallback, { min = 1, max = 100 } = {}) {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function productSortStage(sortBy = "featured") {
  if (sortBy === "price-asc") return { price: 1, createdAt: -1 };
  if (sortBy === "price-desc") return { price: -1, createdAt: -1 };
  if (sortBy === "newest") return { createdAt: -1 };
  if (sortBy === "name") return { name: 1, createdAt: -1 };
  if (sortBy === "rating") return { averageRating: -1, reviewCount: -1, createdAt: -1 };
  return { featured: -1, isOnSale: -1, createdAt: -1 };
}

async function findProductsPage({
  includeUnavailable = false,
  availability = "",
  search = "",
  category = "",
  size = "",
  maxPrice = "",
  sort = "featured",
  page = 1,
  limit = 12
} = {}) {
  const filter = {};
  if (availability === "available") {
    filter.available = true;
  } else if (availability === "unavailable") {
    filter.available = false;
  } else if (!includeUnavailable) {
    filter.available = true;
  }

  const safeSearch = String(search || "").trim();
  if (safeSearch) {
    const regex = new RegExp(escapeRegex(safeSearch), "i");
    filter.$or = [
      { name: regex },
      { description: regex },
      { category: regex }
    ];
  }

  const safeCategory = String(category || "").trim();
  if (safeCategory) {
    filter.category = safeCategory;
  }

  const safeSize = String(size || "").trim();
  if (safeSize) {
    filter.size = safeSize;
  }

  const parsedMaxPrice = Number(maxPrice);
  if (!Number.isNaN(parsedMaxPrice) && parsedMaxPrice > 0) {
    filter.price = { $lte: parsedMaxPrice };
  }

  const normalizedPage = normalizePositiveInteger(page, 1, { min: 1, max: 100000 });
  const normalizedLimit = normalizePositiveInteger(limit, 12, { min: 1, max: 48 });
  const skip = (normalizedPage - 1) * normalizedLimit;

  const [products, totalItems] = await Promise.all([
    Product.find(filter).sort(productSortStage(sort)).skip(skip).limit(normalizedLimit),
    Product.countDocuments(filter)
  ]);

  await attachProductReviewSummary(products);

  if (sort === "rating") {
    products.sort((a, b) => {
      const ratingDiff = Number(b.averageRating || 0) - Number(a.averageRating || 0);
      if (ratingDiff !== 0) return ratingDiff;
      const reviewDiff = Number(b.reviewCount || 0) - Number(a.reviewCount || 0);
      if (reviewDiff !== 0) return reviewDiff;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  } else if (sort === "featured") {
    products.sort((a, b) => {
      const featuredDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
      if (featuredDiff !== 0) return featuredDiff;
      const saleDiff = Number(Boolean((b.originalPrice || 0) > (b.price || 0))) - Number(Boolean((a.originalPrice || 0) > (a.price || 0)));
      if (saleDiff !== 0) return saleDiff;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / normalizedLimit));

  return {
    items: products,
    pagination: {
      page: normalizedPage,
      limit: normalizedLimit,
      totalItems,
      totalPages,
      hasNextPage: normalizedPage < totalPages,
      hasPreviousPage: normalizedPage > 1
    }
  };
}

async function productFilterOptions(includeUnavailable = false) {
  const baseFilter = includeUnavailable ? {} : { available: true };

  const [categories, sizes] = await Promise.all([
    Product.distinct("category", baseFilter),
    Product.distinct("size", baseFilter)
  ]);

  return {
    categories: categories.filter(Boolean).sort((a, b) => String(a).localeCompare(String(b))),
    sizes: sizes.filter(Boolean).sort((a, b) => String(a).localeCompare(String(b)))
  };
}

function normalizeOrderStatus(value) {
  const allowed = ["Pending", "Confirmed", "Packed", "Shipped", "Delivered", "Cancelled"];
  return allowed.includes(String(value || "").trim()) ? String(value).trim() : "";
}

function normalizePaymentStatus(value) {
  const allowed = ["Pending", "Paid", "Failed"];
  return allowed.includes(String(value || "").trim()) ? String(value).trim() : "";
}

function csvCell(value) {
  const normalized = value === undefined || value === null ? "" : String(value);
  return `"${normalized.replace(/"/g, '""')}"`;
}

function toCsv(rows) {
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

async function findAdminOrdersPage({
  search = "",
  status = "",
  paymentStatus = "",
  page = 1,
  limit = 10
} = {}) {
  const filter = {};
  const normalizedStatus = normalizeOrderStatus(status);
  const normalizedPaymentStatus = normalizePaymentStatus(paymentStatus);
  if (normalizedStatus) {
    filter.status = normalizedStatus;
  }
  if (normalizedPaymentStatus) {
    filter.paymentStatus = normalizedPaymentStatus;
  }

  const safeSearch = String(search || "").trim();
  if (safeSearch) {
    const regex = new RegExp(escapeRegex(safeSearch), "i");
    const userIds = await User.find({
      $or: [
        { name: regex },
        { email: regex },
        { mobile: regex }
      ]
    }).distinct("_id");

    filter.$or = [
      { couponCode: regex },
      { "shippingAddress.fullName": regex },
      { "shippingAddress.mobile": regex },
      { "items.name": regex },
      ...(userIds.length ? [{ userId: { $in: userIds } }] : [])
    ];
  }

  const normalizedPage = normalizePositiveInteger(page, 1, { min: 1, max: 100000 });
  const normalizedLimit = normalizePositiveInteger(limit, 10, { min: 1, max: 50 });
  const skip = (normalizedPage - 1) * normalizedLimit;

  const [orders, totalItems] = await Promise.all([
    Order.find(filter)
      .populate("userId", "name email mobile")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(normalizedLimit),
    Order.countDocuments(filter)
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / normalizedLimit));

  return {
    items: orders,
    pagination: {
      page: normalizedPage,
      limit: normalizedLimit,
      totalItems,
      totalPages,
      hasNextPage: normalizedPage < totalPages,
      hasPreviousPage: normalizedPage > 1
    }
  };
}

async function buildAdminAnalytics() {
  const [productCount, availableProductCount, customerCount, orders, topProducts, recentRevenue] = await Promise.all([
    Product.countDocuments(),
    Product.countDocuments({ available: true }),
    User.countDocuments({ role: "customer" }),
    Order.find().select("total status paymentStatus createdAt items"),
    Order.aggregate([
      { $match: { status: { $ne: "Cancelled" } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          productName: { $first: "$items.name" },
          unitsSold: { $sum: "$items.qty" },
          revenue: { $sum: { $multiply: ["$items.price", "$items.qty"] } }
        }
      },
      { $sort: { unitsSold: -1, revenue: -1 } },
      { $limit: 5 }
    ]),
    Order.aggregate([
      {
        $match: {
          status: { $ne: "Cancelled" },
          createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$total" }
        }
      }
    ])
  ]);

  const paidOrders = orders.filter((order) => order.paymentStatus === "Paid" || order.paymentMethod === "Cash on Delivery");
  const completedOrders = orders.filter((order) => order.status === "Delivered");
  const activeOrders = orders.filter((order) => order.status !== "Delivered" && order.status !== "Cancelled");
  const cancelledOrders = orders.filter((order) => order.status === "Cancelled");
  const totalRevenue = orders
    .filter((order) => order.status !== "Cancelled")
    .reduce((sum, order) => sum + (Number(order.total) || 0), 0);

  return {
    totals: {
      products: productCount,
      availableProducts: availableProductCount,
      customers: customerCount,
      orders: orders.length,
      activeOrders: activeOrders.length,
      deliveredOrders: completedOrders.length,
      cancelledOrders: cancelledOrders.length,
      paidOrders: paidOrders.length,
      totalRevenue,
      recentRevenue: recentRevenue[0]?.revenue || 0
    },
    topProducts: topProducts.map((item) => ({
      productId: item._id,
      productName: item.productName || "Product",
      unitsSold: item.unitsSold || 0,
      revenue: item.revenue || 0
    }))
  };
}

function getTokenFromRequest(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  return header.slice(7);
}

async function requireAuth(req, res, next) {
  try {
    const token = getTokenFromRequest(req);
    if (!token) return res.status(401).json({ message: "Authentication required" });
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.id);
    if (!user) return res.status(401).json({ message: "Invalid session" });
    req.user = user;
    next();
  } catch (error) {
    res.status(401).json({ message: "Invalid or expired token" });
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
}

async function seedData() {
  const admin = await User.findOne({ email: ADMIN_EMAIL.toLowerCase() });
  if (!admin) {
    const hashed = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await User.create({
      name: "Jasmitha Admin",
      email: ADMIN_EMAIL.toLowerCase(),
      mobile: "9999999999",
      password: hashed,
      role: "admin"
    });
    console.log(`Seeded admin account: ${ADMIN_EMAIL}`);
  }

  const productCount = await Product.countDocuments();
  if (!productCount) {
    await Product.insertMany(starterProducts);
    console.log("Seeded starter products");
  }

  for (const coupon of starterCoupons) {
    await Coupon.findOneAndUpdate(
      { code: coupon.code },
      { $setOnInsert: coupon },
      { upsert: true, returnDocument: "after" }
    );
  }

  await Product.updateMany(
    { stockQty: { $exists: false } },
    { $set: { stockQty: 10 } }
  );

  const productsNeedingImages = await Product.find({
    $or: [
      { images: { $exists: false } },
      { images: { $size: 0 } }
    ]
  }).select("_id image images");

  for (const product of productsNeedingImages) {
    const normalizedImages = dedupeImages([...(product.images || []), product.image]).slice(0, MAX_PRODUCT_IMAGES);
    if (!normalizedImages.length) continue;

    await Product.updateOne(
      { _id: product._id },
      {
        $set: {
          image: normalizedImages[0],
          images: normalizedImages
        }
      }
    );
  }

  const storefront = await Storefront.findOne();
  if (!storefront) {
    const featuredProducts = await Product.find({ featured: true, available: true }).sort({ createdAt: -1 }).limit(6).select("_id");
    await Storefront.create({
      ...defaultStorefrontSettings(),
      featuredProductIds: featuredProducts.map((product) => product._id)
    });
  }
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/register", async (req, res) => {
  try {
    const { name, email, password, mobile } = req.body;
    if (!name || !email || !password || !mobile) {
      return res.status(400).json({ message: "All fields are required" });
    }
    validatePasswordStrength(password);

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password: hashedPassword,
      mobile,
      role: "customer"
    });

    res.status(201).json({ message: "User registered successfully", user: sanitizeUser(user) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to register user" });
  }
});

app.post("/auth/request-signup-otp", async (req, res) => {
  try {
    const { name, email, password, mobile } = req.body;
    if (!name || !email || !password || !mobile) {
      return res.status(400).json({ message: "All fields are required" });
    }
    validatePasswordStrength(password);

    const normalizedEmail = String(email).toLowerCase();
    const normalizedMobile = normalizePhoneNumber(mobile);
    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { mobile: normalizedMobile }]
    });
    if (existingUser) {
      return res.status(400).json({ message: "An account with this email or mobile already exists" });
    }

    const verification = await createPendingOtp({
      purpose: "signup",
      targetMobile: normalizedMobile,
      payload: {
        name: String(name).trim(),
        email: normalizedEmail,
        password,
        mobile: normalizedMobile
      }
    });

    res.json({
      message: verification.provider === "twilio" ? "OTP sent to your mobile number" : "OTP generated in dev mode",
      ...buildOtpResponse(verification)
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Failed to send OTP" });
  }
});

app.post("/auth/verify-signup-otp", async (req, res) => {
  try {
    const { verificationId, otp } = req.body;
    const verification = await verifyPendingOtp({ verificationId, otp });

    if (verification.purpose !== "signup") {
      return res.status(400).json({ message: "Invalid OTP purpose" });
    }

    const existingUser = await User.findOne({
      $or: [{ email: verification.payload.email }, { mobile: verification.payload.mobile }]
    });
    if (existingUser) {
      await PendingOtp.findByIdAndDelete(verification._id);
      return res.status(400).json({ message: "Account already exists" });
    }

    const hashedPassword = await bcrypt.hash(verification.payload.password, 10);
    const user = await User.create({
      name: verification.payload.name,
      email: verification.payload.email,
      password: hashedPassword,
      mobile: verification.payload.mobile,
      role: "customer"
    });

    await PendingOtp.findByIdAndDelete(verification._id);

    res.status(201).json({
      message: "Mobile verified and account created successfully",
      user: sanitizeUser(user)
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "OTP verification failed" });
  }
});

app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    res.json({
      message: "Login successful",
      token: signToken(user),
      user: sanitizeUser(user)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Login failed" });
  }
});

app.post("/auth/request-password-reset-otp", async (req, res) => {
  try {
    const { identifier } = req.body;
    if (!identifier) {
      return res.status(400).json({ message: "Email or mobile is required" });
    }

    const trimmedIdentifier = String(identifier).trim();
    const normalizedEmail = trimmedIdentifier.includes("@") ? trimmedIdentifier.toLowerCase() : null;
    const normalizedMobile = normalizedEmail ? null : normalizePhoneNumber(trimmedIdentifier);

    const user = await User.findOne(
      normalizedEmail ? { email: normalizedEmail } : { mobile: normalizedMobile }
    );

    if (!user) {
      return res.status(404).json({ message: "No account found for that email or mobile number" });
    }

    const verification = await createPendingOtp({
      purpose: "password_reset",
      userId: user._id,
      targetMobile: user.mobile,
      payload: { userId: user._id }
    });

    res.json({
      message: verification.provider === "twilio" ? "OTP sent to your registered mobile number" : "OTP generated in dev mode",
      ...buildOtpResponse(verification)
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Failed to send password reset OTP" });
  }
});

app.post("/auth/verify-password-reset-otp", async (req, res) => {
  try {
    const { verificationId, otp, newPassword } = req.body;
    validatePasswordStrength(newPassword);

    const verification = await verifyPendingOtp({ verificationId, otp });
    if (verification.purpose !== "password_reset") {
      return res.status(400).json({ message: "Invalid OTP session" });
    }

    const hashedPassword = await bcrypt.hash(String(newPassword), 10);
    await User.findByIdAndUpdate(verification.payload.userId, { password: hashedPassword });
    await PendingOtp.findByIdAndDelete(verification._id);

    res.json({ message: "Password reset successfully" });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Password reset failed" });
  }
});

app.get("/me", requireAuth, async (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

app.put("/users/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (req.user.role !== "admin" && String(req.user._id) !== id) {
      return res.status(403).json({ message: "You can only update your own account" });
    }

    if (req.user.role !== "admin" && (
      String(req.body.email || "").trim().toLowerCase() !== req.user.email
      || String(req.body.mobile || "").trim() !== req.user.mobile
    )) {
      return res.status(403).json({ message: "Use OTP verification to change your email or mobile number" });
    }

    const updated = await User.findByIdAndUpdate(
      id,
      {
        name: req.body.name,
        email: String(req.body.email || "").toLowerCase(),
        mobile: req.body.mobile
      },
      { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ message: "User updated successfully", user: sanitizeUser(updated) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error during update" });
  }
});

app.get("/users/:id/addresses", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (req.user.role !== "admin" && String(req.user._id) !== id) {
      return res.status(403).json({ message: "You can only view your own saved addresses" });
    }

    const user = await User.findById(id).select("addresses");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ addresses: user.addresses || [] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load saved addresses" });
  }
});

app.post("/users/:id/addresses", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (req.user.role !== "admin" && String(req.user._id) !== id) {
      return res.status(403).json({ message: "You can only update your own saved addresses" });
    }

    const normalizedAddress = normalizeSavedAddress(req.body);
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (normalizedAddress.isDefault || !user.addresses.length) {
      user.addresses = user.addresses.map((address) => ({
        ...address.toObject(),
        isDefault: false
      }));
      normalizedAddress.isDefault = true;
    }

    user.addresses.push(normalizedAddress);
    await user.save();

    res.status(201).json({ message: "Address saved successfully", addresses: user.addresses });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not save address" });
  }
});

app.put("/users/:id/addresses/:addressId", requireAuth, async (req, res) => {
  try {
    const { id, addressId } = req.params;
    if (req.user.role !== "admin" && String(req.user._id) !== id) {
      return res.status(403).json({ message: "You can only update your own saved addresses" });
    }

    const normalizedAddress = normalizeSavedAddress(req.body);
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const address = user.addresses.id(addressId);
    if (!address) {
      return res.status(404).json({ message: "Address not found" });
    }

    if (normalizedAddress.isDefault) {
      user.addresses.forEach((item) => {
        item.isDefault = false;
      });
    }

    Object.assign(address, normalizedAddress);
    await user.save();

    res.json({ message: "Address updated successfully", addresses: user.addresses });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not update address" });
  }
});

app.delete("/users/:id/addresses/:addressId", requireAuth, async (req, res) => {
  try {
    const { id, addressId } = req.params;
    if (req.user.role !== "admin" && String(req.user._id) !== id) {
      return res.status(403).json({ message: "You can only update your own saved addresses" });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const address = user.addresses.id(addressId);
    if (!address) {
      return res.status(404).json({ message: "Address not found" });
    }

    const removedDefault = Boolean(address.isDefault);
    address.deleteOne();

    if (removedDefault && user.addresses.length) {
      user.addresses[0].isDefault = true;
    }

    await user.save();

    res.json({ message: "Address removed successfully", addresses: user.addresses });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not remove address" });
  }
});

app.post("/auth/request-profile-otp", requireAuth, async (req, res) => {
  try {
    const { name, email, mobile } = req.body;
    const normalizedEmail = String(email || "").toLowerCase();
    const normalizedMobile = normalizePhoneNumber(mobile);

    if (!name || !normalizedEmail || !normalizedMobile) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const emailChanged = normalizedEmail !== req.user.email;
    const mobileChanged = normalizedMobile !== req.user.mobile;
    if (!emailChanged && !mobileChanged && String(name).trim() === req.user.name) {
      return res.status(400).json({ message: "No changes detected" });
    }

    const emailOwner = await User.findOne({ email: normalizedEmail, _id: { $ne: req.user._id } });
    if (emailOwner) {
      return res.status(400).json({ message: "That email address is already in use" });
    }

    const mobileOwner = await User.findOne({ mobile: normalizedMobile, _id: { $ne: req.user._id } });
    if (mobileOwner) {
      return res.status(400).json({ message: "That mobile number is already in use" });
    }

    const otpTarget = mobileChanged ? normalizedMobile : req.user.mobile;
    const verification = await createPendingOtp({
      purpose: "profile_update",
      userId: req.user._id,
      targetMobile: otpTarget,
      payload: {
        name: String(name).trim(),
        email: normalizedEmail,
        mobile: normalizedMobile
      }
    });

    res.json({
      message: verification.provider === "twilio"
        ? `OTP sent to ${mobileChanged ? "your new mobile number" : "your current mobile number"}`
        : "OTP generated in dev mode",
      ...buildOtpResponse(verification)
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Failed to send OTP" });
  }
});

app.post("/auth/verify-profile-otp", requireAuth, async (req, res) => {
  try {
    const { verificationId, otp } = req.body;
    const verification = await verifyPendingOtp({ verificationId, otp });
    if (verification.purpose !== "profile_update" || String(verification.userId) !== String(req.user._id)) {
      return res.status(400).json({ message: "Invalid OTP session" });
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      {
        name: verification.payload.name,
        email: verification.payload.email,
        mobile: verification.payload.mobile
      },
      { new: true, runValidators: true }
    );

    await PendingOtp.findByIdAndDelete(verification._id);

    res.json({
      message: "Profile updated successfully",
      user: sanitizeUser(updated)
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "OTP verification failed" });
  }
});

app.post("/orders", requireAuth, async (req, res) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const { items, shippingAddress, paymentMethod, couponCode } = req.body;
    const normalizedAddress = normalizeShippingAddress(shippingAddress);
    const orderItems = await buildOrderItems(items);
    const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const couponResult = await validateCouponForSubtotal(couponCode, subtotal);
    const normalizedPaymentMethod = String(paymentMethod || "Cash on Delivery");
    if (normalizedPaymentMethod === "Razorpay") {
      await session.abortTransaction();
      return res.status(400).json({ message: "Use the Razorpay payment flow to pay online" });
    }

    const order = await createCustomerOrder({
      userId: req.user._id,
      items: orderItems,
      shippingAddress: normalizedAddress,
      paymentMethod: normalizedPaymentMethod,
      paymentStatus: "Pending",
      paymentProvider: "cod",
      discount: couponResult.discount,
      couponCode: couponResult.coupon?.code || "",
      session
    });

    await session.commitTransaction();
    res.status(201).json({ message: "Order placed successfully", order });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    console.error(error);
    res.status(400).json({ message: error.message || "Could not place order" });
  } finally {
    await session.endSession();
  }
});

app.get("/payments/config", (_req, res) => {
  res.json({
    razorpayEnabled: Boolean(razorpayClient),
    razorpayKeyId: razorpayClient ? RAZORPAY_KEY_ID : ""
  });
});

app.post("/coupons/validate", requireAuth, async (req, res) => {
  try {
    const orderItems = await buildOrderItems(req.body.items || []);
    const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const result = await validateCouponForSubtotal(req.body.couponCode, subtotal);
    if (!result.coupon) {
      return res.status(400).json({ message: "Enter a coupon code" });
    }

    res.json({
      message: `${result.coupon.code} applied successfully`,
      coupon: {
        code: result.coupon.code,
        label: result.coupon.label,
        type: result.coupon.type,
        value: result.coupon.value
      },
      subtotal: result.subtotal,
      discount: result.discount,
      total: result.total
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not apply coupon" });
  }
});

app.post("/payments/razorpay/create-order", requireAuth, async (req, res) => {
  try {
    if (!razorpayClient) {
      return res.status(503).json({ message: "Razorpay is not configured yet. Add your Razorpay keys in backend/.env first." });
    }

    const normalizedAddress = normalizeShippingAddress(req.body.shippingAddress);
    const orderItems = await buildOrderItems(req.body.items);
    const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const couponResult = await validateCouponForSubtotal(req.body.couponCode, subtotal);
    const receipt = `jf_${Date.now()}`;

    const providerOrder = await razorpayClient.orders.create({
      amount: Math.round(couponResult.total * 100),
      currency: "INR",
      receipt,
      notes: {
        userId: String(req.user._id),
        mobile: normalizedAddress.mobile
      }
    });

    await CheckoutSession.findOneAndDelete({
      userId: req.user._id,
      paymentProvider: "razorpay"
    });

    const checkoutSession = await CheckoutSession.create({
      userId: req.user._id,
      items: orderItems,
      subtotal,
      discount: couponResult.discount,
      total: couponResult.total,
      couponCode: couponResult.coupon?.code || "",
      shippingAddress: normalizedAddress,
      paymentProvider: "razorpay",
      providerOrderId: providerOrder.id,
      expiresAt: new Date(Date.now() + RAZORPAY_CHECKOUT_SECONDS * 1000)
    });

    res.json({
      message: "Razorpay checkout created",
      checkoutSessionId: checkoutSession._id,
      amount: couponResult.total,
      currency: "INR",
      orderId: providerOrder.id,
      keyId: RAZORPAY_KEY_ID,
      user: sanitizeUser(req.user)
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not start Razorpay checkout" });
  }
});

app.post("/payments/razorpay/verify", requireAuth, async (req, res) => {
  const session = await mongoose.startSession();
  try {
    if (!razorpayClient) {
      return res.status(503).json({ message: "Razorpay is not configured yet" });
    }

    const {
      checkoutSessionId,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature
    } = req.body;

    if (!checkoutSessionId || !orderId || !paymentId || !signature) {
      return res.status(400).json({ message: "Incomplete Razorpay verification details" });
    }

    const checkoutSession = await CheckoutSession.findOne({
      _id: checkoutSessionId,
      userId: req.user._id,
      providerOrderId: orderId
    });

    if (!checkoutSession) {
      return res.status(404).json({ message: "Checkout session not found or expired" });
    }

    if (checkoutSession.expiresAt < new Date()) {
      await CheckoutSession.findByIdAndDelete(checkoutSession._id);
      return res.status(400).json({ message: "This payment session expired. Please try checkout again." });
    }

    if (!verifyRazorpaySignature({ orderId, paymentId, signature })) {
      return res.status(400).json({ message: "Payment signature verification failed" });
    }

    const existingOrder = await Order.findOne({ razorpayPaymentId: paymentId, userId: req.user._id });
    if (existingOrder) {
      await CheckoutSession.findByIdAndDelete(checkoutSession._id);
      return res.json({ message: "Payment already verified", order: existingOrder });
    }

    session.startTransaction();
    const order = await createCustomerOrder({
      userId: req.user._id,
      items: checkoutSession.items,
      shippingAddress: checkoutSession.shippingAddress,
      paymentMethod: "Razorpay",
      paymentStatus: "Paid",
      paymentProvider: "razorpay",
      discount: checkoutSession.discount || 0,
      couponCode: checkoutSession.couponCode || "",
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      paidAt: new Date(),
      session
    });

    await CheckoutSession.findByIdAndDelete(checkoutSession._id, { session });
    await session.commitTransaction();

    res.status(201).json({
      message: "Payment verified and order placed successfully",
      order
    });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    console.error(error);
    res.status(400).json({ message: error.message || "Could not verify payment" });
  } finally {
    await session.endSession();
  }
});

app.get("/orders/my", requireAuth, async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load your orders" });
  }
});

app.patch("/orders/:id/cancel", requireAuth, async (req, res) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const order = await Order.findOne({ _id: req.params.id, userId: req.user._id }).session(session);
    if (!order) {
      await session.abortTransaction();
      return res.status(404).json({ message: "Order not found" });
    }

    if (!["Pending", "Confirmed"].includes(order.status)) {
      return res.status(400).json({ message: "This order can no longer be cancelled" });
    }

    order.status = "Cancelled";
    await order.save({ session });
    await restoreOrderStock(order, { session });
    await session.commitTransaction();

    res.json({ message: "Order cancelled successfully", order });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    console.error(error);
    res.status(400).json({ message: error.message || "Could not cancel order" });
  } finally {
    await session.endSession();
  }
});

app.get("/admin/orders", requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await findAdminOrdersPage({
      search: req.query.search,
      status: req.query.status,
      paymentStatus: req.query.paymentStatus,
      page: req.query.page,
      limit: req.query.limit
    });
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load orders" });
  }
});

app.get("/admin/export/orders.csv", requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await findAdminOrdersPage({
      search: req.query.search,
      status: req.query.status,
      paymentStatus: req.query.paymentStatus,
      page: 1,
      limit: 5000
    });

    const rows = [
      [
        "Order ID",
        "Created At",
        "Customer Name",
        "Customer Email",
        "Customer Mobile",
        "Items",
        "Coupon",
        "Subtotal",
        "Discount",
        "Total",
        "Payment Method",
        "Payment Status",
        "Order Status",
        "Shipping Name",
        "Shipping Mobile",
        "Shipping Address"
      ],
      ...result.items.map((order) => [
        order._id,
        order.createdAt,
        order.userId?.name || "",
        order.userId?.email || "",
        order.userId?.mobile || "",
        (order.items || []).map((item) => `${item.name} x ${item.qty}`).join(" | "),
        order.couponCode || "",
        order.subtotal || 0,
        order.discount || 0,
        order.total || 0,
        order.paymentMethod || "",
        order.paymentStatus || "",
        order.status || "",
        order.shippingAddress?.fullName || "",
        order.shippingAddress?.mobile || "",
        [order.shippingAddress?.line1, order.shippingAddress?.city, order.shippingAddress?.state, order.shippingAddress?.postalCode].filter(Boolean).join(", ")
      ])
    ];

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="orders-export-${Date.now()}.csv"`);
    res.send(toCsv(rows));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to export orders" });
  }
});

app.get("/admin/analytics", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const analytics = await buildAdminAnalytics();
    res.json(analytics);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load analytics" });
  }
});

app.get("/admin/export/products.csv", requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await findProductsPage({
      includeUnavailable: true,
      availability: req.query.availability,
      search: req.query.search,
      category: req.query.category,
      size: req.query.size,
      maxPrice: req.query.maxPrice,
      sort: req.query.sort || "newest",
      page: 1,
      limit: 5000
    });

    const rows = [
      [
        "Product ID",
        "Name",
        "Category",
        "Size",
        "Price",
        "Original Price",
        "Stock",
        "Available",
        "Featured",
        "Image Count",
        "Primary Image",
        "Description",
        "Created At"
      ],
      ...result.items.map((product) => [
        product._id,
        product.name || "",
        product.category || "",
        product.size || "",
        product.price || 0,
        product.originalPrice || "",
        product.stockQty ?? 0,
        product.available ? "Yes" : "No",
        product.featured ? "Yes" : "No",
        Array.isArray(product.images) ? product.images.length : (product.image ? 1 : 0),
        product.image || "",
        product.description || "",
        product.createdAt || ""
      ])
    ];

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="products-export-${Date.now()}.csv"`);
    res.send(toCsv(rows));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to export products" });
  }
});

app.patch("/admin/orders/:id/status", requireAuth, requireAdmin, async (req, res) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const order = await Order.findById(req.params.id).session(session);
    if (!order) {
      await session.abortTransaction();
      return res.status(404).json({ message: "Order not found" });
    }

    const nextStatus = req.body.status;
    const previousStatus = order.status;

    if (previousStatus === "Cancelled" && nextStatus !== "Cancelled") {
      await reduceOrderStock(order.items, { session });
    }

    if (previousStatus !== "Cancelled" && nextStatus === "Cancelled") {
      await restoreOrderStock(order, { session });
    }

    order.status = nextStatus;
    await order.save({ session });
    await order.populate("userId", "name email mobile");
    await session.commitTransaction();

    res.json({ message: "Order status updated", order });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    console.error(error);
    res.status(400).json({ message: error.message || "Failed to update order status" });
  } finally {
    await session.endSession();
  }
});

app.get("/admin/coupons", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    res.json(coupons);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load coupons" });
  }
});

app.post("/admin/coupons", requireAuth, requireAdmin, async (req, res) => {
  try {
    const coupon = await Coupon.create({
      code: normalizeCouponCode(req.body.code),
      label: String(req.body.label || "").trim(),
      type: req.body.type,
      value: Number(req.body.value),
      minOrderAmount: Number(req.body.minOrderAmount || 0),
      maxDiscount: req.body.maxDiscount ? Number(req.body.maxDiscount) : null,
      active: req.body.active !== false && req.body.active !== "false"
    });
    res.status(201).json(coupon);
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not create coupon" });
  }
});

app.put("/admin/coupons/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const coupon = await Coupon.findByIdAndUpdate(
      req.params.id,
      {
        code: normalizeCouponCode(req.body.code),
        label: String(req.body.label || "").trim(),
        type: req.body.type,
        value: Number(req.body.value),
        minOrderAmount: Number(req.body.minOrderAmount || 0),
        maxDiscount: req.body.maxDiscount ? Number(req.body.maxDiscount) : null,
        active: req.body.active !== false && req.body.active !== "false"
      },
      { new: true, runValidators: true }
    );
    if (!coupon) {
      return res.status(404).json({ message: "Coupon not found" });
    }
    res.json(coupon);
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not update coupon" });
  }
});

app.delete("/admin/coupons/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const coupon = await Coupon.findByIdAndDelete(req.params.id);
    if (!coupon) {
      return res.status(404).json({ message: "Coupon not found" });
    }
    res.json({ message: "Coupon deleted successfully" });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not delete coupon" });
  }
});

app.get("/products/:id/reviews", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const reviews = await Review.find({ productId: product._id })
      .populate("userId", "name")
      .sort({ createdAt: -1 });

    const summary = await Review.aggregate([
      { $match: { productId: product._id } },
      {
        $group: {
          _id: "$productId",
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 }
        }
      }
    ]);

    const aggregate = summary[0] || { averageRating: 0, reviewCount: 0 };
    res.json({
      averageRating: Number((aggregate.averageRating || 0).toFixed(1)),
      reviewCount: aggregate.reviewCount || 0,
      reviews: reviews.map((review) => ({
        _id: review._id,
        rating: review.rating,
        title: review.title,
        comment: review.comment,
        createdAt: review.createdAt,
        userName: review.userId?.name || "Customer",
        userId: review.userId?._id || null
      }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load reviews" });
  }
});

app.post("/products/:id/reviews", requireAuth, async (req, res) => {
  try {
    if (req.user.role === "admin") {
      return res.status(403).json({ message: "Admins cannot post customer reviews" });
    }

    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const rating = Math.max(1, Math.min(5, Number(req.body.rating) || 0));
    const comment = String(req.body.comment || "").trim();
    const title = String(req.body.title || "").trim();

    if (!rating) {
      return res.status(400).json({ message: "Please choose a rating" });
    }
    if (!comment) {
      return res.status(400).json({ message: "Please write a short review" });
    }

    const purchased = await Order.findOne({
      userId: req.user._id,
      status: { $ne: "Cancelled" },
      "items.productId": product._id
    });

    if (!purchased) {
      return res.status(403).json({ message: "You can review a product only after placing an order for it" });
    }

    const review = await Review.findOneAndUpdate(
      { productId: product._id, userId: req.user._id },
      {
        rating,
        title,
        comment
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, runValidators: true }
    ).populate("userId", "name");

    res.status(201).json({
      message: "Review saved successfully",
      review: {
        _id: review._id,
        rating: review.rating,
        title: review.title,
        comment: review.comment,
        createdAt: review.createdAt,
        userName: review.userId?.name || req.user.name,
        userId: review.userId?._id || req.user._id
      }
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Could not save review" });
  }
});

app.get("/products", async (req, res) => {
  try {
    const useCatalogMode = ["page", "limit", "search", "category", "size", "maxPrice", "sort", "availability"].some((key) => key in req.query);
    if (!useCatalogMode) {
      const result = await findProductsPage({
        includeUnavailable: req.query.includeUnavailable === "true",
        limit: 48,
        sort: "featured"
      });
      return res.json(result.items);
    }

    const result = await findProductsPage({
      includeUnavailable: req.query.includeUnavailable === "true",
      availability: req.query.availability,
      search: req.query.search,
      category: req.query.category,
      size: req.query.size,
      maxPrice: req.query.maxPrice,
      sort: req.query.sort,
      page: req.query.page,
      limit: req.query.limit
    });
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load products" });
  }
});

app.get("/products/filter-options", async (req, res) => {
  try {
    const options = await productFilterOptions(req.query.includeUnavailable === "true");
    res.json(options);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load product filters" });
  }
});

app.get("/storefront-settings", async (_req, res) => {
  try {
    const settings = sanitizeStorefrontSettings(await getStorefrontSettingsDoc());
    const featuredProducts = await resolveStorefrontFeaturedProducts(settings.featuredProductIds);
    res.json({
      ...settings,
      featuredProducts
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load storefront settings" });
  }
});

app.get("/admin/storefront-settings", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const settings = sanitizeStorefrontSettings(await getStorefrontSettingsDoc());
    res.json(settings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load storefront settings" });
  }
});

app.put("/admin/storefront-settings", requireAuth, requireAdmin, upload.any(), async (req, res) => {
  try {
    const rawPayload = req.body?.storefrontData ? JSON.parse(req.body.storefrontData) : req.body;
    const payload = normalizeStorefrontPayload(rawPayload);
    const files = Array.isArray(req.files) ? req.files : [];

    for (let index = 1; index <= 3; index += 1) {
      const heroFile = files.find((file) => file.fieldname === `heroImageFile${index}`);
      if (heroFile) {
        payload.heroImages[index - 1] = await uploadStorefrontImage(heroFile, "jasmitha-fashions/storefront/hero", index);
      }
    }

    payload.heroImages = dedupeImages(payload.heroImages).slice(0, 3);

    for (let index = 1; index <= Math.min(payload.categoryCards.length, 6); index += 1) {
      const categoryFile = files.find((file) => file.fieldname === `categoryCardImageFile${index}`);
      if (categoryFile) {
        payload.categoryCards[index - 1].image = await uploadStorefrontImage(categoryFile, "jasmitha-fashions/storefront/categories", index);
      }
    }

    const validFeaturedIds = payload.featuredProductIds.length
      ? await Product.find({ _id: { $in: payload.featuredProductIds } }).distinct("_id")
      : [];
    payload.featuredProductIds = validFeaturedIds.map((id) => String(id));

    const existing = await getStorefrontSettingsDoc();
    existing.set(payload);
    await existing.save();

    res.json({
      message: "Storefront updated successfully",
      settings: sanitizeStorefrontSettings(existing)
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Failed to update storefront settings" });
  }
});

app.get("/admin/products", requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await findProductsPage({
      includeUnavailable: true,
      availability: req.query.availability,
      search: req.query.search,
      category: req.query.category,
      size: req.query.size,
      sort: req.query.sort || "newest",
      page: req.query.page,
      limit: req.query.limit || 12
    });
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load admin products" });
  }
});

app.get("/admin/products/options", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const products = await Product.find()
      .sort({ createdAt: -1 })
      .select("_id name category image featured available");
    res.json(products);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load product options" });
  }
});

app.post(
  "/admin/products",
  requireAuth,
  requireAdmin,
  upload.any(),
  async (req, res) => {
    try {
      const images = await collectProductImages(req, { requireAtLeastOne: true });
      const imageFields = normalizeProductImageFields(images);
      const stockQty = normalizeStockQty(req.body.stockQty, 10);

      const product = await Product.create({
        name: req.body.name,
        price: Number(req.body.price),
        originalPrice: req.body.originalPrice ? Number(req.body.originalPrice) : undefined,
        category: req.body.category,
        size: req.body.size,
        description: req.body.description,
        ...imageFields,
        stockQty,
        available: (req.body.available !== "false" && req.body.available !== false) && stockQty > 0,
        featured: req.body.featured === "true" || req.body.featured === true
      });

      res.status(201).json(product);
    } catch (error) {
      console.error(error);
      res.status(400).json({ message: error.message || "Server error adding product" });
    }
  }
);

app.put(
  "/admin/products/:id",
  requireAuth,
  requireAdmin,
  upload.any(),
  async (req, res) => {
    try {
      const images = await collectProductImages(req);
      const stockQty = normalizeStockQty(req.body.stockQty, 0);
      const update = {
        name: req.body.name,
        price: Number(req.body.price),
        originalPrice: req.body.originalPrice ? Number(req.body.originalPrice) : null,
        category: req.body.category,
        size: req.body.size,
        description: req.body.description,
        stockQty,
        available: stockQty > 0 ? !(req.body.available === "false" || req.body.available === false) : false,
        featured: req.body.featured === "true" || req.body.featured === true
      };

      if (images.length) {
        Object.assign(update, normalizeProductImageFields(images));
      }

      if (!update.originalPrice || update.originalPrice <= update.price) {
        update.originalPrice = null;
      }

      const updated = await Product.findByIdAndUpdate(req.params.id, update, { returnDocument: "after", runValidators: true });
      if (!updated) {
        return res.status(404).json({ message: "Product not found" });
      }

      res.json(updated);
    } catch (error) {
      console.error(error);
      res.status(400).json({ message: error.message || "Server error updating product" });
    }
  }
);

app.patch("/admin/products/:id/availability", requireAuth, requireAdmin, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    if (Boolean(req.body.available) && product.stockQty <= 0) {
      return res.status(400).json({ message: "Cannot mark product available when stock is 0" });
    }
    const updated = await Product.findByIdAndUpdate(
      req.params.id,
      { available: Boolean(req.body.available) },
      { returnDocument: "after" }
    );
    if (!updated) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to update availability" });
  }
});

app.delete("/admin/products/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.json({ message: "Product deleted successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to delete product" });
  }
});

app.use((error, _req, res, next) => {
  if (!error) {
    next();
    return;
  }

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: `Each image must be ${MAX_PRODUCT_IMAGE_SIZE_MB}MB or smaller` });
    }
    return res.status(400).json({ message: error.message || "Upload failed" });
  }

  if (error.http_code && error.message) {
    return res.status(400).json({ message: error.message });
  }

  if (error.message === "Origin not allowed by CORS") {
    return res.status(403).json({ message: "This origin is not allowed to access the server" });
  }

  next(error);
});

app.use((req, res, next) => {
  const apiLikePath = /^\/(auth|users|products|orders|admin|payments|coupons|reviews|api)(\/|$)/.test(req.path);
  if (apiLikePath) {
    return res.status(404).json({ message: `Route not found: ${req.method} ${req.path}` });
  }
  return next();
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

app.get(/^\/(?!api|login|register|products|users|me|admin).*/, (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  return res.status(500).json({ message: "Unexpected server error" });
});

async function start() {
  try {
    if (!process.env.MONGODB_URI) {
      console.warn("MONGODB_URI is not set in backend/.env. Falling back to local MongoDB at mongodb://127.0.0.1:27017/jasmitha-fashions");
    }
    await mongoose.connect(MONGODB_URI);
    console.log("MongoDB connected");
    await seedData();
    app.listen(PORT, "0.0.0.0", () => console.log(`Server running on port ${PORT}`));
  } catch (error) {
    console.error("Failed to start server", error);
    process.exit(1);
  }
}

start();
