//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const shopModel = require("../models/shopModel");

const SHOP_CONFIG = {
  refreshMinutes: 10,
  defaultLimit: 4,
  maxLimit: 12
};

function floorToInterval(date, minutes) {
  const ms = minutes * 60 * 1000;
  return new Date(Math.floor(date.getTime() / ms) * ms);
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}


// GET /shop/view (public)
module.exports.parseLimit = (req, res, next) => {
  const raw = req.query && req.query.limit != null ? Number(req.query.limit) : SHOP_CONFIG.defaultLimit;
  const n = Number.isFinite(raw) ? raw : SHOP_CONFIG.defaultLimit;

  res.locals.limit = Math.max(1, Math.min(SHOP_CONFIG.maxLimit, Math.floor(n)));
  next();
};

module.exports.ensureActiveCycle = (req, res, next) => {
  const now = new Date();

  const windowStart = floorToInterval(now, SHOP_CONFIG.refreshMinutes);
  const windowEnd = addMinutes(windowStart, SHOP_CONFIG.refreshMinutes);

  shopModel.ensureCycleAndListings(
    {
      startsAt: windowStart,
      endsAt: windowEnd,
      listingCount: res.locals.limit
    },
    (err, cycleRow) => {
      if (err) return next(err);
      res.locals.cycle = cycleRow;
      next();
    }
  );
};

module.exports.loadActiveListings = (req, res, next) => {
  const cycleId = res.locals.cycle.cycle_id;

  shopModel.selectListingsByCycleId(cycleId, (err, listingRows) => {
    if (err) return next(err);

    res.locals.listings = listingRows;
    next();
  });
};

module.exports.sendShopResponse = (req, res) => {
  const cycle = res.locals.cycle;
  const listings = res.locals.listings;

  res.status(200).json({
    cycle: {
      cycle_id: cycle.cycle_id,
      starts_at: cycle.starts_at,
      ends_at: cycle.ends_at
    },
    count: listings.length,
    listings
  });
};

// GET /shop/items (public)
module.exports.loadAllItems = (req, res, next) => {
  shopModel.selectAllItems((err, rows) => {
    if (err) return next(err);
    res.locals.items = rows || [];
    next();
  });
};

module.exports.sendItemsResponse = (req, res) => {
  const items = (res.locals.items || []).map((r) => ({
    item_id: r.item_id,
    item_name: r.item_name,
    item_description: r.item_description,   
    default_uses: r.default_uses,
    price_points: r.price_points,
    buff_type: r.buff_type,
    buff_value: r.buff_value
  }));

  res.status(200).json({ count: items.length, items });
};

// POST /shop/buy/:display_id (auth)
module.exports.loadUserContext = (req, res, next) => {
  const userId = Number(res.locals.authUserId || res.locals.userId);

  if (!userId || Number.isNaN(userId)) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  req.user = { user_id: userId };
  next();
};

module.exports.loadListingByDisplayId = (req, res, next) => {
  const displayId = Number(req.params.display_id);

  if (!displayId || Number.isNaN(displayId)) {
    return res.status(400).json({ message: "display_id must be a number" });
  }

  shopModel.selectListingByDisplayId(displayId, (err, rows) => {
    if (err) return next(err);

    if (!rows || rows.length === 0) {
      return res.status(404).json({ message: "Listing not found" });
    }

    res.locals.listing = rows[0];
    next();
  });
};

module.exports.checkListingInActiveCycle = (req, res, next) => {
  const cycle = res.locals.cycle;
  const listing = res.locals.listing;

  if (!cycle || !cycle.cycle_id) {
    return res.status(500).json({ message: "Active cycle missing on server" });
  }

  if (Number(listing.cycle_id) !== Number(cycle.cycle_id)) {
    return res.status(409).json({
      message: "This listing is not in the active shop cycle (shop refreshed). Reload /shop/view.",
      active_cycle_id: cycle.cycle_id,
      listing_cycle_id: listing.cycle_id
    });
  }

  next();
};

module.exports.performPurchaseTransaction = (req, res, next) => {
  const userId = req.user.user_id;
  const cycle = res.locals.cycle;
  const listing = res.locals.listing;

  shopModel.purchaseFromDisplayTx(
    {
      user_id: userId,
      cycle_id: cycle.cycle_id,
      display_id: listing.display_id,
      item_id: listing.item_id,
      price_points: listing.price_points,
      default_uses: listing.default_uses
    },
    (err, result) => {
      if (err) {
        if (err.code === "OUT_OF_STOCK") {
          return res.status(409).json({ message: "Out of stock" });
        }
        if (err.code === "INSUFFICIENT_POINTS") {
          return res.status(409).json({ message: "Not enough points" });
        }
        if (err.code === "INVENTORY_FULL") {
          return res.status(409).json({ message: "Inventory is full" });
        }
        return next(err);
      }

      res.locals.purchase = result;
      next();
    }
  );
};

module.exports.sendPurchaseResponse = (req, res) => {
  const cycle = res.locals.cycle;
  const listing = res.locals.listing;
  const purchase = res.locals.purchase;

  res.status(201).json({
    message: "Purchase successful",
    cycle: {
      cycle_id: cycle.cycle_id,
      ends_at: cycle.ends_at
    },
    bought: {
      display_id: listing.display_id,
      item_id: listing.item_id,
      item_name: listing.item_name,
      price_points: listing.price_points,
      default_uses: listing.default_uses,
      buff_type: listing.buff_type,
      buff_value: listing.buff_value
    },
    inventory: {
      insert_id: purchase.insert_id,
      uses_left: purchase.uses_left
    },
    after: {
      points: purchase.points_after,
      stock: purchase.stock_after
    }
  });
};
