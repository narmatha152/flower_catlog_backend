const mongoose = require('mongoose');

const designSchema = new mongoose.Schema({
 title: String,
 description: String,
  images: [String]
}, { timestamps: true })

module.exports = mongoose.model("Design", designSchema)