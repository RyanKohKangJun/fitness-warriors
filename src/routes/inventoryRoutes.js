//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const express = require('express');
const router = express.Router();

const jwtMiddleware = require('../middlewares/jwtMiddleware');
const inventoryController = require('../controllers/inventoryController');

// All inventory endpoints require auth
router.use(jwtMiddleware.verifyToken);

// GET /inventory/
router.get(
  "/",
  inventoryController.requireAuthUser,
  inventoryController.cleanupDepletedInventory,
  inventoryController.loadInventory,
  inventoryController.loadInventoryUsage,
  inventoryController.sendInventoryResponse
);

// POST /inventory/use/:inv_id (equip)
router.post(
  "/equip/:inv_id",
  inventoryController.requireAuthUser,
  inventoryController.parseInventoryId,
  inventoryController.equipInventoryItem
);

// DELETE /inventory/:inv_id
router.delete(
  "/:inv_id",
  inventoryController.requireAuthUser,
  inventoryController.parseInvId,
  inventoryController.deleteInventoryItem
);

// POST /inventory/unequip/:inv_id (unequip)
router.post(
  "/unequip/:inv_id",
  inventoryController.requireAuthUser,
  inventoryController.parseInventoryId,
  inventoryController.unequipInventoryItem
);

module.exports = router;
