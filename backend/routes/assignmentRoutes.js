const Assignment = require("../models/Assignment");
const { createResourceService } = require("../services/resourceService");
const resourceRouter = require("./resourceRouter");

module.exports = resourceRouter(
  createResourceService(Assignment),
  ["title", "subjectId", "dueDate", "priority", "status", "notes"],
  "assignments"
);
