//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const express = require('express');
const router = express.Router();

const jwtMiddleware = require('../middlewares/jwtMiddleware');
const shopController = require('../controllers/shopController');

// Public: view current shop cycle + listings
router.get(
  "/view",
  shopController.parseLimit,
  shopController.ensureActiveCycle,
  shopController.loadActiveListings,
  shopController.sendShopResponse
);

// Public: item catalog (name/description/buffs)
router.get(
  "/items",
  shopController.loadAllItems,
  shopController.sendItemsResponse
);

// Protected: buy an item from the active shop cycle
router.post(
  "/buy/:display_id",
  jwtMiddleware.verifyToken,
  shopController.loadUserContext,
  shopController.ensureActiveCycle,
  shopController.loadListingByDisplayId,
  shopController.checkListingInActiveCycle,
  shopController.performPurchaseTransaction,
  shopController.sendPurchaseResponse
);

module.exports = router;
