const Attendance = require("../models/Attendance");
const { createResourceService } = require("../services/resourceService");
const resourceRouter = require("./resourceRouter");

module.exports = resourceRouter(
  createResourceService(Attendance),
  ["subjectId", "date", "present", "note"],
  "attendance"
);
