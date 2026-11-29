const Subject = require("../models/Subject");
const { createResourceService } = require("../services/resourceService");
const resourceRouter = require("./resourceRouter");

module.exports = resourceRouter(
  createResourceService(Subject),
  ["name", "code", "description", "color"],
  "subjects"
);
