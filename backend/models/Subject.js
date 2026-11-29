const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, trim: true, default: "", maxlength: 24 },
    description: { type: String, trim: true, default: "", maxlength: 500 },
    color: { type: String, default: "#5b7cfa" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Subject", subjectSchema);
