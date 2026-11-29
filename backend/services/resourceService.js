function createResourceService(Model) {
  return {
    list(userId) {
      return Model.find({ userId }).sort({ createdAt: -1 });
    },
    get(userId, id) {
      return Model.findOne({ _id: id, userId });
    },
    create(userId, data) {
      return Model.create({ ...data, userId });
    },
    update(userId, id, data) {
      return Model.findOneAndUpdate({ _id: id, userId }, data, { new: true, runValidators: true });
    },
    remove(userId, id) {
      return Model.findOneAndDelete({ _id: id, userId });
    },
  };
}

module.exports = { createResourceService };
