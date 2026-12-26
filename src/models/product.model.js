import mongoose from "mongoose";

const nutritionSchema = new mongoose.Schema(
  {
    kcal: { type: Number, required: true },
    proteinG: { type: Number, required: true },
    fiberG: { type: Number, required: true },
  },
  { _id: false },
);

const productSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // es. 'prod-1' o 'prod-<uuid>'
    slug: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    image: { type: Buffer, select: false },
    hasImage: { type: Boolean, default: false },
    category: { type: String, trim: true, index: true },
    priceCents: { type: Number, min: 1 },
    currency: { type: String, default: "EUR" },
    stock: { type: Number, required: true, default: 0, min: 0 },
    storage: {
      type: String,
      enum: ["ambient", "refrigerated", "frozen"],
      default: "ambient",
      index: true,
    },
    shelfLifeDays: { type: Number, default: 30, min: 1 },
    certifications: { type: [String], default: [], index: true },
    allergens: { type: [String], default: [], index: true },
    nutritionPer100g: { type: nutritionSchema, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        return ret;
      },
    },
  },
);

productSchema.index({ slug: 1 }, {
  unique: true,
  partialFilterExpression: { slug: { $type: 'string' } }
});

export const ProductModel = mongoose.model("Product", productSchema);
