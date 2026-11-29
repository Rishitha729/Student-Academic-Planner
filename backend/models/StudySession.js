const mongoose = require("mongoose");

const studySessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", default: null },
    date: { type: Date, required: true },
    startTime: { type: String, default: "09:00" },
    durationMinutes: { type: Number, min: 5, max: 1440, default: 60 },
    priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
    completed: { type: Boolean, default: false },
    notes: { type: String, trim: true, default: "", maxlength: 1000 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("StudySession", studySessionSchema);
