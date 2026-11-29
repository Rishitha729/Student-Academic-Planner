const express = require("express");
const mongoose = require("mongoose");
const { getCached, setCached, invalidatePlannerCache } = require("../services/redisService");

function resourceRouter(service, allowedFields, cacheBucket) {
  const router = express.Router();
  const pick = (body) => Object.fromEntries(allowedFields
    .filter((field) => body[field] !== undefined)
    .map((field) => [field, body[field]]));

  router.get("/", async (req, res, next) => {
    try {
      const key = `planner:${req.user.id}:${cacheBucket}`;
      const cached = await getCached(key);
      if (cached !== null) return res.json(cached);
      const result = await service.list(req.user.id);
      await setCached(key, result);
      res.json(result);
    } catch (error) { next(error); }
  });
  router.post("/", async (req, res, next) => {
    try {
      const data = pick(req.body);
      if (!Object.keys(data).length) return res.status(400).json({ message: "Add at least one field to create this item." });
      const item = await service.create(req.user.id, data);
      await invalidatePlannerCache(req.user.id);
      res.status(201).json(item);
    } catch (error) { next(error); }
  });
  router.get("/:id", async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid item ID." });
      const item = await service.get(req.user.id, req.params.id);
      if (!item) return res.status(404).json({ message: "Item not found." });
      res.json(item);
    } catch (error) { next(error); }
  });
  router.patch("/:id", async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid item ID." });
      const item = await service.update(req.user.id, req.params.id, pick(req.body));
      if (!item) return res.status(404).json({ message: "Item not found." });
      await invalidatePlannerCache(req.user.id);
      res.json(item);
    } catch (error) { next(error); }
  });
  router.delete("/:id", async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid item ID." });
      const item = await service.remove(req.user.id, req.params.id);
      if (!item) return res.status(404).json({ message: "Item not found." });
      await invalidatePlannerCache(req.user.id);
      res.json({ message: "Deleted." });
    } catch (error) { next(error); }
  });
  return router;
}

module.exports = resourceRouter;
