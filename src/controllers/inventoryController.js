//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const inventoryModel = require("../models/InventoryModel");
function respond400(res, code, message, extra) {
    return res.status(400).json({
        error: code,
        message,
        ...(extra ? { debug: extra } : {})
    });
}

function respond404(res, code, message, extra) {
    return res.status(404).json({
        error: code,
        message,
        ...(extra ? { debug: extra } : {})
    });
}

function respond500(res, code, message, err) {
    return res.status(500).json({
        error: code,
        message,
        debug: {
            db_code: err && err.code ? err.code : null,
            db_message: err && err.sqlMessage ? err.sqlMessage : (err ? String(err.message || err) : null)
        }
    });
}
// Auth context helpers
module.exports.requireAuthUser = (req, res, next) => {
    const authUserId = Number(res.locals.authUserId || res.locals.userId);
    if (!authUserId || Number.isNaN(authUserId)) {
        return res.status(401).json({ message: "Unauthorized" });
    }
    res.locals.userId = authUserId;
    next();
};

// GET /inventory/
module.exports.cleanupDepletedInventory = (req, res, next) => {
    const userId = res.locals.userId;

    if (!userId) {
        return respond500(
            res,
            "INV_CTRL_CLEANUP_MISSING_CONTEXT",
            "Internal error: userId missing from res.locals (loadUserContext may not have run).",
            new Error("res.locals.userId missing")
        );
    }

    inventoryModel.deleteDepletedByOwnerId(userId, (err, result) => {
        if (err) {
            return respond500(
                res,
                "INV_CTRL_CLEANUP_DB_ERROR",
                "Database error while deleting depleted inventory items (uses_left <= 0).",
                err
            );
        }

        // Optional: keep count for debugging/visibility (won't show unless you include it)
        res.locals.depletedDeleted = result && typeof result.affectedRows === "number"
            ? result.affectedRows
            : 0;

        next();
    });
};
module.exports.loadInventory = (req, res, next) => {
    const userId = res.locals.userId;

    if (!userId) {
        return respond500(
            res,
            "INV_CTRL_LOAD_INVENTORY_MISSING_CONTEXT",
            "Internal error: userId missing from res.locals (loadUserContext may not have run).",
            new Error("res.locals.userId missing")
        );
    }

    inventoryModel.selectInventoryByOwnerId(userId, (err, rows) => {
        if (err) {
            return respond500(
                res,
                "INV_CTRL_LOAD_INVENTORY_DB_ERROR",
                "Database error while loading inventory rows.",
                err
            );
        }

        res.locals.inventoryRows = rows || [];
        next();
    });
};
module.exports.loadInventoryUsage = (req, res, next) => {
    const userId = res.locals.userId;

    if (!userId) {
        return respond500(
            res,
            "INV_CTRL_LOAD_USAGE_MISSING_CONTEXT",
            "Internal error: userId missing from res.locals (loadUserContext may not have run).",
            new Error("res.locals.userId missing")
        );
    }

    inventoryModel.selectInventoryUsageByOwnerId(userId, (err, rows) => {
        if (err) {
            return respond500(
                res,
                "INV_CTRL_LOAD_USAGE_DB_ERROR",
                "Database error while loading inventory usage (used/capacity).",
                err
            );
        }

        if (!rows || rows.length === 0) {
            return respond404(
                res,
                "INV_CTRL_LOAD_USAGE_USER_NOT_FOUND",
                "User not found; cannot compute inventory capacity."
            );
        }

        const used = Number(rows[0].used || 0);
        const capacity = Number(rows[0].capacity || 0);

        if (!Number.isFinite(used) || used < 0) {
            return respond500(
                res,
                "INV_CTRL_LOAD_USAGE_BAD_USED_VALUE",
                "Internal error: unexpected 'used' value computed from database.",
                new Error("Invalid used count")
            );
        }

        if (!Number.isFinite(capacity) || capacity < 0) {
            return respond500(
                res,
                "INV_CTRL_LOAD_USAGE_BAD_CAPACITY_VALUE",
                "Internal error: unexpected 'capacity' value loaded from database.",
                new Error("Invalid capacity")
            );
        }

        res.locals.usage = { used, capacity };
        next();
    });
};
module.exports.sendInventoryResponse = (req, res) => {
  const rows = res.locals.inventoryRows || [];

  const inventory = rows.map((r) => ({
    inv_id: r.inv_id ?? r.insert_id,           
    insert_id: r.insert_id ?? r.inv_id,        
    owner_id: r.owner_id,
    item_id: r.item_id,

    item_name: r.item_name,
    item_description: r.item_description,      
    buff_type: r.buff_type,                 
    buff_value: r.buff_value,                 
    default_uses: r.default_uses,         

    uses_left: r.uses_left,
    is_equipped: r.is_equipped,   
    acquired_at: r.acquired_at
  }));

  return res.status(200).json({
    count: inventory.length,
    inventory
  });
};

// DELETE
module.exports.parseInvId = (req, res, next) => {
  const raw = req.params.inv_id;

  if (raw === undefined) {
    return respond400(
      res,
      "INV_CTRL_PARSE_INV_ID_MISSING_PARAM",
      "Missing required param: inv_id."
    );
  }

  const invId = Number(raw);

  if (!Number.isFinite(invId)) {
    return respond400(
      res,
      "INV_CTRL_PARSE_INV_ID_NOT_NUMBER",
      "Invalid inv_id. Must be a number.",
      { received: raw }
    );
  }

  if (!Number.isInteger(invId) || invId <= 0) {
    return respond400(
      res,
      "INV_CTRL_PARSE_INV_ID_NOT_POSITIVE_INT",
      "Invalid inv_id. Must be a positive integer.",
      { received: raw }
    );
  }

  res.locals.invId = invId;
  return next();
};

module.exports.deleteInventoryItem = (req, res) => {
  const userId = res.locals.userId;
  const invId = res.locals.invId;

  if (!userId) {
    return respond500(
      res,
      "INV_CTRL_DELETE_ITEM_MISSING_CONTEXT",
      "Internal error: userId missing from res.locals (loadUserContext may not have run).",
      new Error("res.locals.userId missing")
    );
  }

  inventoryModel.deleteInventoryItemByInvId(
    { owner_id: userId, inv_id: invId },
    (err, dbResult) => {
      if (err) {
        return respond500(
          res,
          "INV_CTRL_DELETE_ITEM_DB_ERROR",
          "Database error while deleting inventory item.",
          err
        );
      }

      // MySQL DELETE returns OkPacket, not rows[]
      // Check affectedRows to know if something was deleted.
      if (!dbResult || dbResult.affectedRows === 0) {
        return respond404(
          res,
          "INV_CTRL_DELETE_ITEM_NOT_FOUND",
          "Inventory item not found; cannot delete."
        );
      }

      // 204 means "success, no content"
      return res.status(200).send();
    }
  );
};

// POST (equip)
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;

module.exports.parseInventoryId = (req, res, next) => {
  const rawInvId = req.params.inv_id;
  const inventoryId = Number(rawInvId);

  if (!Number.isInteger(inventoryId) || inventoryId <= 0) {
    return respond400(res, "BAD_INV_ID", "inv_id must be a positive integer", { rawInvId });
  }

  res.locals.inventoryId = inventoryId;
  next();
};

module.exports.equipInventoryItem = (req, res) => {
  const data = {
    userId: res.locals.userId,
    inventoryId: res.locals.inventoryId
  };

  inventoryModel.equipInventoryItemTx(data, (err, result) => {
    if (err) {
      if (err.type === "USER_NOT_FOUND") {
        return respond404(res, "USER_NOT_FOUND", "User not found", err.debug);
      }

      if (err.type === "INVENTORY_NOT_FOUND") {
        return respond404(res, "INVENTORY_NOT_FOUND", "Inventory item not found", err.debug);
      }

      if (err.type === "NOT_OWNER") {
        return res.status(HTTP_FORBIDDEN).json({
          error: "NOT_OWNER",
          message: "You do not own this inventory item",
          ...(err.debug ? { debug: err.debug } : {})
        });
      }

      if (err.type === "ITEM_EXPIRED") {
        return res.status(HTTP_CONFLICT).json({
          error: "ITEM_EXPIRED",
          message: "That item has no uses left and was removed",
          ...(err.debug ? { debug: err.debug } : {})
        });
      }
      return respond500(res, "DB_ERROR", "Database error while equipping item", err);
    }

    return res.status(200).json({
      message: result.didChange ? "Item equipped" : "Item already equipped",
      unequipped_inv_id: result.unequippedInventoryId,
      active: result.active
    });
  });
};

// POST (unequip)

module.exports.unequipInventoryItem = (req, res) => {
  const data = {
    userId: res.locals.userId,
    inventoryId: res.locals.inventoryId
  };

  inventoryModel.unequipInventoryItemTx(data, (err, result) => {
    if (err) {
      if (err.type === "INVENTORY_NOT_FOUND") {
        return respond404(res, "INVENTORY_NOT_FOUND", "Inventory item not found", err.debug);
      }

      if (err.type === "NOT_OWNER") {
        return res.status(HTTP_FORBIDDEN).json({
          error: "NOT_OWNER",
          message: "You do not own this inventory item",
          ...(err.debug ? { debug: err.debug } : {})
        });
      }

      if (err.type === "ITEM_EXPIRED") {
        return res.status(HTTP_CONFLICT).json({
          error: "ITEM_EXPIRED",
          message: "That item has no uses left and was removed",
          ...(err.debug ? { debug: err.debug } : {})
        });
      }

      return respond500(res, "DB_ERROR", "Database error while unequipping item", err);
    }

    return res.status(200).json({
      message: result.didChange ? "Item unequipped" : "Item already unequipped",
      inv_id: result.inventoryId,
      active: null
    });
  });
};