const mongoose = require("mongoose");

const assignmentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", default: null },
    dueDate: { type: Date, required: true },
    priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
    status: { type: String, enum: ["Pending", "In progress", "Completed"], default: "Pending" },
    notes: { type: String, trim: true, default: "", maxlength: 1000 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Assignment", assignmentSchema);
