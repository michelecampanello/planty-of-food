import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    name: { type: String, required: true },
    unitPriceCents: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1 },
    storage: {
      type: String,
      enum: ['ambient', 'refrigerated', 'frozen'],
      required: true
    }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // es. 'ord-<uuid>'
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    userIds: { type: [mongoose.Schema.Types.ObjectId], index: true },
    customerEmail: { type: String, required: true, trim: true, lowercase: true },
    status: {
      type: String,
      enum: ['pending_payment', 'paid', 'cancelled'],
      default: 'pending_payment'
    },
    items: { type: [orderItemSchema], required: true },
    subtotalCents: { type: Number, required: true, min: 0 },
    coldChainFeeCents: { type: Number, required: true, min: 0 },
    totalCents: { type: Number, required: true, min: 0 },
    deliverySlot: { type: String, default: null }
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        return ret;
      }
    }
  }
);

export const OrderModel = mongoose.model('Order', orderSchema);
