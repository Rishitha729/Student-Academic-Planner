const Goal = require("../models/Goal");
const { createResourceService } = require("../services/resourceService");
const resourceRouter = require("./resourceRouter");

module.exports = resourceRouter(
  createResourceService(Goal),
  ["title", "category", "targetDate", "progress", "completed"],
  "goals"
);
