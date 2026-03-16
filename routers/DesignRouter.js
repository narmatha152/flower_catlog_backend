const express = require("express");
const fs = require("fs");
const path = require("path");
const Design = require("../models/DesignSchema");
const upload = require("../Uploads/middleware/upload");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// ── GET all designs (PUBLIC — no auth required) ─────────
router.get("/designs", async (req, res) => {
  try {
    const designs = await Design.find().sort({ createdAt: -1 });

    // Map images filenames to full URL paths
    const BASE_URL = process.env.BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
    const result = designs.map((design) => ({
      ...design.toObject(),
      images: design.images.map((img) =>
        img.startsWith("http") ? img : `${BASE_URL}/uploads/${img}`
      ),
    }));

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── POST add design (PROTECTED) ─────────────────────────
router.post("/add", authMiddleware, upload.array("images", 4), async (req, res) => {
  try {
    const { title, description } = req.body;

    if (!title) {
      return res.status(400).json({ message: "Title is required" });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: "At least one image is required" });
    }

    const images = req.files.map((file) => file.filename);

    const newDesign = new Design({ title, description, images });
    await newDesign.save();

    res.json({ message: "Design added successfully", design: newDesign });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── PUT update design (PROTECTED) ──────────────────────
router.put("/update/:id", authMiddleware, upload.array("images", 4), async (req, res) => {
  try {
    const { title, description, existingImages } = req.body;

    const design = await Design.findById(req.params.id);
    if (!design) {
      return res.status(404).json({ message: "Design not found" });
    }

    // Parse kept existing images
    let keptImages = [];
    if (existingImages) {
      try {
        keptImages = JSON.parse(existingImages);
        // Strip base URL to get just filenames
        const BASE_URL = process.env.BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
        keptImages = keptImages.map((img) =>
          img.startsWith("http") ? img.replace(`${BASE_URL}/uploads/`, "") : img
        );
      } catch {
        keptImages = [];
      }
    }

    // File names of newly uploaded images
    const newImageFiles = req.files ? req.files.map((file) => file.filename) : [];

    // Delete images from disk that are no longer kept
    const uploadsDir = path.join(__dirname, "../uploads");
    design.images.forEach((img) => {
      if (!keptImages.includes(img)) {
        const filePath = path.join(uploadsDir, img);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
    });

    design.title = title || design.title;
    design.description = description !== undefined ? description : design.description;
    design.images = [...keptImages, ...newImageFiles];

    await design.save();

    res.json({ message: "Design updated successfully", design });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── DELETE design (PROTECTED) ───────────────────────────
router.delete("/delete/:id", authMiddleware, async (req, res) => {
  try {
    const design = await Design.findById(req.params.id);
    if (!design) {
      return res.status(404).json({ message: "Design not found" });
    }

    // Delete all image files from disk
    const uploadsDir = path.join(__dirname, "../uploads");
    design.images.forEach((img) => {
      const filePath = path.join(uploadsDir, img);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    });

    await Design.findByIdAndDelete(req.params.id);

    res.json({ message: "Design deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── DELETE single image from design (PROTECTED) ────────
router.delete("/designs/:designId/image", authMiddleware, async (req, res) => {
  try {
    const { designId } = req.params;
    const { imageUrl } = req.body;

    const design = await Design.findById(designId);
    if (!design) {
      return res.status(404).json({ message: "Design not found" });
    }

    // Extract just filename from full URL if needed
    const BASE_URL = process.env.BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
    const imageName = imageUrl.startsWith("http")
      ? imageUrl.replace(`${BASE_URL}/uploads/`, "")
      : imageUrl;

    // Remove from DB
    design.images = design.images.filter((img) => img !== imageName);
    await design.save();

    // Delete from disk
    const uploadsDir = path.join(__dirname, "../uploads");
    const imagePath = path.join(uploadsDir, imageName);
    if (fs.existsSync(imagePath)) {
      fs.unlinkSync(imagePath);
    }

    res.json({ message: "Image deleted successfully", design });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;