const StudySession = require("../models/StudySession");
const { createResourceService } = require("../services/resourceService");
const resourceRouter = require("./resourceRouter");

module.exports = resourceRouter(
  createResourceService(StudySession),
  ["title", "subjectId", "date", "startTime", "durationMinutes", "priority", "completed", "notes"],
  "study-sessions"
);
