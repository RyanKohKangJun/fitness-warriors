//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const wellnessChallengeModel = require("../models/wellnessChallengeModel");

// Base limits (without buffs)
const BASE_MAX_DAILY_COMPLETIONS = 10;
const BASE_MAX_REPEAT_PER_CHALLENGE = 3;

// "Server day" starts when the Node server starts.
// Day 0 is [SERVER_START, SERVER_START + 24h).
const SERVER_START = new Date();

function getServerDayIndex(now) {
  const msPerDay = 24 * 60 * 60 * 1000;
  const diff = now.getTime() - SERVER_START.getTime();
  return diff < 0 ? 0 : Math.floor(diff / msPerDay);
}

function getServerDayWindow(now) {
  const msPerDay = 24 * 60 * 60 * 1000;
  const idx = getServerDayIndex(now);
  const start = new Date(SERVER_START.getTime() + idx * msPerDay);
  const end = new Date(start.getTime() + msPerDay);
  return { idx, start, end };
}

// In-memory activation state (resets when server restarts, per your requirement).
// Only ONE limit-boost type (DAILY_LIMIT or REPEAT_CHALLENGE) can be activated per server-day.
// Key: `${userId}:${dayIdx}` => { type, dailyBonus, repeatBonus }
const userDayLimitBoost = new Map();

function getUserDayKey(userId, dayIdx) {
  return `${userId}:${dayIdx}`;
}

function getBoostState(userId, dayIdx) {
  const key = getUserDayKey(userId, dayIdx);
  return userDayLimitBoost.get(key) || { type: null, dailyBonus: 0, repeatBonus: 0 };
}

function setBoostState(userId, dayIdx, nextState) {
  const key = getUserDayKey(userId, dayIdx);
  userDayLimitBoost.set(key, nextState);
}

// -------------------------
// Helpers / auth
// -------------------------

module.exports.requireAuthUser = (req, res, next) => {
  const authUserId = Number(res.locals.authUserId || res.locals.userId);
  if (!authUserId || Number.isNaN(authUserId)) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  res.locals.userId = authUserId;
  next();
};

module.exports.parseChallengeId = (req, res, next) => {
  // Support both :id and :challenge_id param names
  const raw = req.params.challenge_id != null ? req.params.challenge_id : req.params.id;
  const challengeId = Number(raw);
  if (!challengeId || Number.isNaN(challengeId)) {
    return res.status(400).json({ message: "Invalid challenge id" });
  }
  res.locals.challengeId = challengeId;
  next();
};

module.exports.computeServerDay = (req, res, next) => {
  const now = new Date();
  const window = getServerDayWindow(now);
  res.locals.serverDay = window; // { idx, start, end }
  next();
};

module.exports.loadEquippedItem = (req, res, next) => {
  const userId = res.locals.userId;

  wellnessChallengeModel.selectEquippedItemByUserId({ user_id: userId }, (err, rows) => {
    if (err) {
      console.error("Error selectEquippedItemByUserId:", err);
      return res.status(500).json(err);
    }

    if (!rows || rows.length === 0) {
      res.locals.equipped = null;
      res.locals.pointMultiplier = 1;
      return next();
    }

    const eq = rows[0];
    res.locals.equipped = {
      inv_id: Number(eq.inv_id),
      item_id: Number(eq.item_id),
      item_name: eq.item_name,
      buff_type: eq.buff_type,
      buff_value: Number(eq.buff_value),
      uses_left: Number(eq.uses_left)
    };

    // Only POINT_MULTIPLIER affects points directly.
    res.locals.pointMultiplier = eq.buff_type === "POINT_MULTIPLIER" ? Number(eq.buff_value) : 1;
    next();
  });
};

// -------------------------
// CRUD
// -------------------------

module.exports.readAllChallenge = (req, res) => {
  wellnessChallengeModel.selectAllChallenge((error, results) => {
    if (error) {
      console.error("Error readAllChallenge:", error);
      return res.status(500).json(error);
    }
    return res.status(200).json(results);
  });
};

module.exports.readChallengeById = (req, res) => {
  const challengeId = res.locals.challengeId;

  wellnessChallengeModel.selectChallengeById({ challenge_id: challengeId }, (error, results) => {
    if (error) {
      console.error("Error readChallengeById:", error);
      return res.status(500).json(error);
    }

    if (!results || results.length === 0) {
      return res.status(404).json({ message: "Challenge not found" });
    }

    return res.status(200).json(results[0]);
  });
};

module.exports.createNewChallenge = (req, res) => {
  const userId = res.locals.userId;

  if (!req.body || req.body.description == null || String(req.body.description).trim() === "") {
    return res.status(400).json({ message: "description is required" });
  }

  const points = Number(req.body.points);
  if (!Number.isFinite(points) || points <= 0) {
    return res.status(400).json({ message: "points must be a positive number" });
  }

  const data = {
    creator_id: userId,
    description: req.body.description,
    points
  };

  wellnessChallengeModel.insertSingleChallenge(data, (error, results) => {
    if (error) {
      console.error("Error createNewChallenge:", error);
      return res.status(500).json(error);
    }

    return res.status(201).json({
      challenge_id: results.insertId,
      creator_id: userId,
      description: data.description,
      points: data.points
    });
  });
};

module.exports.checkCreatorId = (req, res, next) => {
  const challengeId = res.locals.challengeId;
  const userId = res.locals.userId;

  wellnessChallengeModel.checkIDCreator({ challenge_id: challengeId }, (error, results) => {
    if (error) {
      console.error("Error checkIDCreator:", error);
      return res.status(500).json(error);
    }

    if (!results || results.length === 0) {
      return res.status(404).json({ message: "Challenge not found" });
    }

    if (Number(results[0].creator_id) !== Number(userId)) {
      return res.status(403).json({ message: "Forbidden: you are not the creator" });
    }

    next();
  });
};

module.exports.updateChallengeById = (req, res) => {
  const challengeId = res.locals.challengeId;

  if (!req.body || (req.body.description == null && req.body.points == null)) {
    return res.status(400).json({
      message: "At least one field (description or points) must be provided"
    });
  }

  const data = {
    id: challengeId,
    description: req.body.description,
    points: req.body.points
  };

  wellnessChallengeModel.updateByIdChallenge(data, (error, results) => {
    if (error) {
      console.error("Error updateChallengeById:", error);
      return res.status(500).json(error);
    }

    if (!results || results.affectedRows === 0) {
      return res.status(404).json({ message: "Challenge not found" });
    }

    return res.status(204).send();
  });
};

module.exports.findChallengeAttempters = (req, res) => {
  const challengeId = res.locals.challengeId;

  wellnessChallengeModel.findAttemptsByChallengeId({ challenge_id: challengeId }, (error, results) => {
    if (error) {
      console.error("Error findAttemptsByChallengeId:", error);
      return res.status(500).json(error);
    }

    return res.status(200).json(results);
  });
};

// -------------------------
// Completion pipeline
// -------------------------

module.exports.requireCompletionDetails = (req, res, next) => {
  // details can be optional, but I normalize to null or string
  if (!req.body) req.body = {};
  if (req.body.details == null) {
    res.locals.details = null;
  } else {
    res.locals.details = String(req.body.details);
  }
  next();
};

module.exports.checkDailyUserLimit = (req, res, next) => {
  const userId = res.locals.userId;
  const { idx: dayIdx, start, end } = res.locals.serverDay;
  const state = getBoostState(userId, dayIdx);

  wellnessChallengeModel.countUserCompletionsInWindow({ user_id: userId, start, end }, (err, rows) => {
    if (err) {
      console.error("Error countUserCompletionsInWindow:", err);
      return res.status(500).json(err);
    }

    const count = Number((rows && rows[0] && rows[0].count) || 0);
    const currentLimit = BASE_MAX_DAILY_COMPLETIONS + Number(state.dailyBonus || 0);

    if (count < currentLimit) {
      return next();
    }

    // At base+bonus limit: can I activate DAILY_LIMIT boost?
    const eq = res.locals.equipped;

    if (eq && eq.buff_type === "DAILY_LIMIT" && Number(eq.uses_left) > 0) {
      // Only one limit boost type per day
      if (state.type && state.type !== "DAILY_LIMIT") {
        return res.status(409).json({
          message: "A different limit boost type was already activated today",
          activated_type: state.type
        });
      }

      if (!state.dailyBonus) {
        const boostedLimit = BASE_MAX_DAILY_COMPLETIONS + Number(eq.buff_value);
        if (count < boostedLimit) {
          // Allow this completion and consume AFTER completion succeeds
          res.locals.pendingLimitBoost = {
            type: "DAILY_LIMIT",
            dailyBonus: Number(eq.buff_value),
            repeatBonus: 0,
            consume_equipped: true
          };
          return next();
        }
      }
    }

    return res.status(429).json({ message: "Daily challenge limit reached" });
  });
};

module.exports.checkDailyChallengeLimit = (req, res, next) => {
  const userId = res.locals.userId;
  const challengeId = res.locals.challengeId;
  const { idx: dayIdx, start, end } = res.locals.serverDay;
  const state = getBoostState(userId, dayIdx);

  wellnessChallengeModel.countChallengeCompletionsInWindow(
    { user_id: userId, challenge_id: challengeId, start, end },
    (err, rows) => {
      if (err) {
        console.error("Error countChallengeCompletionsInWindow:", err);
        return res.status(500).json(err);
      }

      const count = Number((rows && rows[0] && rows[0].count) || 0);
      const currentLimit = BASE_MAX_REPEAT_PER_CHALLENGE + Number(state.repeatBonus || 0);

      if (count < currentLimit) {
        return next();
      }

      // At base+bonus repeat limit: can I activate REPEAT_CHALLENGE boost?
      const eq = res.locals.equipped;

      if (eq && eq.buff_type === "REPEAT_CHALLENGE" && Number(eq.uses_left) > 0) {
        if (state.type && state.type !== "REPEAT_CHALLENGE") {
          return res.status(409).json({
            message: "A different limit boost type was already activated today",
            activated_type: state.type
          });
        }

        if (!state.repeatBonus) {
          const boostedLimit = BASE_MAX_REPEAT_PER_CHALLENGE + Number(eq.buff_value);
          if (count < boostedLimit) {
            res.locals.pendingLimitBoost = {
              type: "REPEAT_CHALLENGE",
              dailyBonus: 0,
              repeatBonus: Number(eq.buff_value),
              consume_equipped: true
            };
            return next();
          }
        }
      }

      return res.status(429).json({ message: "Challenge daily repeat limit reached" });
    }
  );
};

module.exports.completeAChallenge = (req, res, next) => {
  const userId = res.locals.userId;
  const challengeId = res.locals.challengeId;
  const details = res.locals.details;

  const eq = res.locals.equipped;
  const pending = res.locals.pendingLimitBoost;

  // Consumption rule:
  // - POINT_MULTIPLIER: consume on EVERY completion.
  // - DAILY_LIMIT / REPEAT_CHALLENGE: consume only when the boost activates (pendingLimitBoost set).
  const consumeEquipped = (eq && eq.buff_type === "POINT_MULTIPLIER" && Number(eq.uses_left) > 0)
    ? true
    : !!(pending && pending.consume_equipped);

  wellnessChallengeModel.completeChallengeTx(
    {
      user_id: userId,
      challenge_id: challengeId,
      details,
      point_multiplier: res.locals.pointMultiplier || 1,
      consume_equipped: consumeEquipped
    },
    (err, result) => {
      if (err) {
        if (err.code === "USER_NOT_FOUND") {
          return res.status(404).json({ message: "User not found" });
        }
        if (err.code === "CHALLENGE_NOT_FOUND") {
          return res.status(404).json({ message: "Challenge not found" });
        }
        if (err.code === "NOT_OWNER") {
          return res.status(403).json({ message: "Forbidden: not owner" });
        }
        console.error("Error completeChallengeTx:", err);
        return res.status(500).json(err);
      }

      res.locals.completion = result;
      return next();
    }
  );
};

module.exports.applyActivatedBoostState = (req, res, next) => {
  const pending = res.locals.pendingLimitBoost;
  if (!pending) return next();

  const userId = res.locals.userId;
  const dayIdx = res.locals.serverDay.idx;

  const current = getBoostState(userId, dayIdx);

  // Only set if not already set (idempotent-ish)
  const nextState = {
    type: pending.type,
    dailyBonus: pending.dailyBonus || current.dailyBonus || 0,
    repeatBonus: pending.repeatBonus || current.repeatBonus || 0
  };

  setBoostState(userId, dayIdx, nextState);
  next();
};

module.exports.sendCompleteResponse = (req, res) => {
  const completion = res.locals.completion;
  const pending = res.locals.pendingLimitBoost;
  const eq = res.locals.equipped;

  res.status(201).json({
    message: "Challenge completed",
    completion,
    equipped: eq
      ? {
        inv_id: eq.inv_id,
        item_name: eq.item_name,
        buff_type: eq.buff_type,
        buff_value: eq.buff_value
      }
      : null,
    activated_limit_boost: pending
      ? {
        type: pending.type,
        dailyBonus: pending.dailyBonus,
        repeatBonus: pending.repeatBonus
      }
      : null,
    server_day: {
      index: res.locals.serverDay.idx,
      starts_at: res.locals.serverDay.start,
      ends_at: res.locals.serverDay.end,
      server_started_at: SERVER_START
    }
  });
};

module.exports.deleteChallengeById = (req, res) => {
  const challengeId = res.locals.challengeId;
  const userId = res.locals.userId;

  // Safety: even though checkCreatorId already ran, I still pass creator_id
  // so the model can enforce it too.
  wellnessChallengeModel.deleteChallengeByIdTx(
    { challenge_id: challengeId, creator_id: userId },
    (error, result) => {
      if (error) {
        console.error("Error deleteChallengeByIdTx:", error);

        // If someone removed checkCreatorId from route later, enforce behavior:
        if (error.code === "NOT_FOUND") {
          return res.status(404).json({ message: "Challenge not found" });
        }
        if (error.code === "FORBIDDEN") {
          return res.status(403).json({ message: "Forbidden: you are not the creator" });
        }
        if (error.code === "NOT_FOUND_OR_FORBIDDEN") {
          return res.status(404).json({ message: "Challenge not found" });
        }

        return res.status(500).json(error);
      }

      return res.status(204).send();
    }
  );
};