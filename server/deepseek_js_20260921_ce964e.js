import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { Schema, model } = mongoose;

/* ---------- User ---------- */
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    discreet: { type: Boolean, default: false }
  },
  { timestamps: true }
);

userSchema.methods.setPassword = async function (pw) {
  this.passwordHash = await bcrypt.hash(pw, 12);
};
userSchema.methods.verifyPassword = function (pw) {
  return bcrypt.compare(pw, this.passwordHash);
};

export const User = model('User', userSchema);

/* ---------- Contact ---------- */
const contactSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true }
  },
  { timestamps: true }
);
contactSchema.pre('validate', function (next) {
  if (!this.phone && !this.email) return next(new Error('Phone or email required'));
  next();
});

export const Contact = model('Contact', contactSchema);

/* ---------- Alert ---------- */
const logSchema = new Schema(
  { at: { type: Date, default: Date.now }, message: String },
  { _id: false }
);

const alertSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    publicId: { type: String, required: true, index: true },
    status: { type: String, enum: ['sent', 'acknowledged', 'resolved'], default: 'sent', index: true },
    location: {
      lat: Number,
      lng: Number,
      accuracy: Number,
      demo: Boolean,
      updatedAt: Date
    },
    acknowledgedAt: Date,
    resolvedAt: Date,
    escalated: { type: Boolean, default: false },
    deliveryMs: Number,
    log: [logSchema]
  },
  { timestamps: true }
);

export const Alert = model('Alert', alertSchema);