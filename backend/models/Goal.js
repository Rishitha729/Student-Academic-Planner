const mongoose = require("mongoose");

const goalSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, trim: true, default: "Study", maxlength: 40 },
    targetDate: { type: Date, required: true },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    completed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

goalSchema.pre("validate", function setCompletedFromProgress() {
  if (this.progress === 100) this.completed = true;
});

module.exports = mongoose.model("Goal", goalSchema);
