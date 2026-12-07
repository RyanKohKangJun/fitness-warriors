//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const pool = require('../services/db');

module.exports.selectAllChallenge = (callback) => {
  const SQLSTATEMENT = `
    SELECT * FROM WellnessChallenge;
  `;

  pool.query(SQLSTATEMENT, callback);
};

module.exports.selectChallengeById = (data, callback) => {
  const SQL = `
    SELECT *
    FROM WellnessChallenge
    WHERE challenge_id = ?;
  `;

  pool.query(SQL, [data.challenge_id], callback);
}

module.exports.insertSingleChallenge = (data, callback) => {
  const SQLSTATEMENT = `
    INSERT INTO WellnessChallenge (creator_id, description, points)
    VALUES (?, ?, ?);
  `;
  const VALUES = [data.creator_id, data.description, data.points];

  pool.query(SQLSTATEMENT, VALUES, callback);
};

module.exports.updateByIdChallenge = (data, callback) => {
  const fields = [];
  const values = [];

  if (data.description != null) {
    fields.push("description = ?");
    values.push(data.description);
  }

  if (data.points != null) {
    fields.push("points = ?");
    values.push(data.points);
  }

  if (fields.length === 0) {
    return callback(null, { affectedRows: 0, changedRows: 0 });
  }

  const SQLSTATEMENT = `
    UPDATE WellnessChallenge
    SET ${fields.join(", ")}
    WHERE challenge_id = ?;
  `;

  values.push(data.id);
  pool.query(SQLSTATEMENT, values, callback);
};

module.exports.findAttemptsByChallengeId = (data, callback) => {
  const SQLSTATEMENT = `
    SELECT * FROM UserCompletion WHERE challenge_id = ?;
  `;
  const VALUES = [data.challenge_id];

  pool.query(SQLSTATEMENT, VALUES, callback);
};

module.exports.checkIDCreator = (data, callback) => {
  const SQLSTATEMENT = `
    SELECT creator_id FROM WellnessChallenge WHERE challenge_id = ?;
  `;
  const VALUES = [data.challenge_id];

  pool.query(SQLSTATEMENT, VALUES, callback);
};

// -------------------------
// Server-day window counters
// -------------------------

module.exports.countUserCompletionsInWindow = (data, callback) => {
  const SQL = `
    SELECT COUNT(*) AS count
    FROM UserCompletion
    WHERE user_id = ?
      AND completed_at >= ?
      AND completed_at < ?;
  `;

  // Controller provides { start, end }
  pool.query(SQL, [data.user_id, data.start, data.end], callback);
};

module.exports.countChallengeCompletionsInWindow = (data, callback) => {
  const SQL = `
    SELECT COUNT(*) AS count
    FROM UserCompletion
    WHERE user_id = ?
      AND challenge_id = ?
      AND completed_at >= ?
      AND completed_at < ?;
  `;

  pool.query(SQL, [data.user_id, data.challenge_id, data.start, data.end], callback);
};

// -------------------------
// Equipped item lookup
// -------------------------

module.exports.selectEquippedItemByUserId = (data, callback) => {
  const SQL = `
    SELECT
    inv.insert_id AS inv_id,
    inv.uses_left,
    inv.is_equipped,
    it.item_id,
    it.item_name,
    it.buff_type,
    it.buff_value,
    it.default_uses
    FROM Inventory inv
    INNER JOIN Item it
    ON it.item_id = inv.item_id
    WHERE inv.owner_id = ?
    AND inv.is_equipped = 1
    ORDER BY inv.insert_id DESC
    LIMIT 1;
  `;

  pool.query(SQL, [data.user_id], callback);
};

// -------------------------
// Completion transaction
// -------------------------

module.exports.completeChallengeTx = (data, callback) => {
  const userId = data.user_id;
  const challengeId = data.challenge_id;
  const details = data.details;
  const pointMultiplier = Number(data.point_multiplier || 1);

  const consumeEquipped = !!data.consume_equipped; // true => decrement uses_left by 1

  pool.getConnection((connErr, conn) => {
    if (connErr) return callback(connErr);

    const rollback = (err) => {
      conn.rollback(() => {
        conn.release();
        callback(err);
      });
    };

    const commit = (result) => {
      conn.commit((cErr) => {
        if (cErr) return rollback(cErr);
        conn.release();
        callback(null, result);
      });
    };

    conn.beginTransaction((txErr) => {
      if (txErr) return rollback(txErr);

      const lockUserSQL = `
        SELECT user_id, points
        FROM User
        WHERE user_id = ?
        FOR UPDATE;
      `;

      conn.query(lockUserSQL, [userId], (uErr, uRows) => {
        if (uErr) return rollback(uErr);
        if (!uRows || uRows.length === 0) {
          const e = new Error("User not found");
          e.code = "USER_NOT_FOUND";
          return rollback(e);
        }

        const userRow = uRows[0];
        const currentPoints = Number(userRow.points || 0);

        // 2) Lock challenge row
        const lockChallengeSQL = `
          SELECT challenge_id, points
          FROM WellnessChallenge
          WHERE challenge_id = ?
          FOR UPDATE;
        `;

        conn.query(lockChallengeSQL, [challengeId], (cErr, cRows) => {
          if (cErr) return rollback(cErr);
          if (!cRows || cRows.length === 0) {
            const e = new Error("Challenge not found");
            e.code = "CHALLENGE_NOT_FOUND";
            return rollback(e);
          }

          const basePoints = Number(cRows[0].points || 0);
          const rawAward = basePoints * pointMultiplier;
          const awardedPoints = Math.max(0, Math.round(rawAward));

          // 3) Insert completion
          const insertCompletionSQL = `
            INSERT INTO UserCompletion (challenge_id, user_id, details)
            VALUES (?, ?, ?);
          `;

          conn.query(insertCompletionSQL, [challengeId, userId, details], (insErr, insRes) => {
            if (insErr) return rollback(insErr);

            const completionId = insRes.insertId;

            // 4) Update user points
            const updatePointsSQL = `
              UPDATE User
              SET points = points + ?
              WHERE user_id = ?;
            `;

            conn.query(updatePointsSQL, [awardedPoints, userId], (pErr) => {
              if (pErr) return rollback(pErr);

              const afterPoints = currentPoints + awardedPoints;

              // 5) Optionally consume equipped item (Inventory.is_equipped = 1)
              if (!consumeEquipped) {
                return commit({
                  completion_id: completionId,
                  challenge_id: challengeId,
                  user_id: userId,
                  details,
                  awarded_points: awardedPoints,
                  points_after: afterPoints,
                  consumed: null
                });
              }

              // Lock currently equipped inventory row (if any) for this user
              const lockEquippedSQL = `
                SELECT inv.insert_id, inv.owner_id, inv.uses_left
                FROM Inventory inv
                WHERE inv.owner_id = ?
                AND inv.is_equipped = 1
                ORDER BY inv.insert_id DESC
                LIMIT 1
                FOR UPDATE;
              `;

              conn.query(lockEquippedSQL, [userId], (invErr, invRows) => {
                if (invErr) return rollback(invErr);

                // No equipped item => still commit completion successfully
                if (!invRows || invRows.length === 0) {
                  return commit({
                    completion_id: completionId,
                    challenge_id: challengeId,
                    user_id: userId,
                    details,
                    awarded_points: awardedPoints,
                    points_after: afterPoints,
                    consumed: null
                  });
                }

                const invRow = invRows[0];

                if (Number(invRow.owner_id) !== Number(userId)) {
                  const e = new Error("Not owner of equipped inventory");
                  e.code = "NOT_OWNER";
                  return rollback(e);
                }

                const activeInvId = Number(invRow.insert_id);
                const newUses = Number(invRow.uses_left) - 1;

                if (newUses <= 0) {
                  // Delete inventory item (equipped item depleted)
                  const deleteSQL = `
                    DELETE FROM Inventory
                    WHERE insert_id = ? AND owner_id = ?;
                  `;

                  return conn.query(deleteSQL, [activeInvId, userId], (delErr) => {
                    if (delErr) return rollback(delErr);

                    return commit({
                      completion_id: completionId,
                      challenge_id: challengeId,
                      user_id: userId,
                      details,
                      awarded_points: awardedPoints,
                      points_after: afterPoints,
                      consumed: { inv_id: activeInvId, removed: true, uses_left_after: 0 }
                    });
                  });
                }

                // Update uses_left
                const decSQL = `
                  UPDATE Inventory
                  SET uses_left = ?
                  WHERE insert_id = ? AND owner_id = ?;
                `;

                conn.query(decSQL, [newUses, activeInvId, userId], (decErr) => {
                  if (decErr) return rollback(decErr);

                  return commit({
                    completion_id: completionId,
                    challenge_id: challengeId,
                    user_id: userId,
                    details,
                    awarded_points: awardedPoints,
                    points_after: afterPoints,
                    consumed: { inv_id: activeInvId, removed: false, uses_left_after: newUses }
                  });
                });
              });
            });
          });
        });
      });
    });
  });
};

module.exports.deleteChallengeByIdTx = (data, callback) => {

  const SQLSTATEMENT = `
    DELETE FROM WellnessChallenge
    WHERE challenge_id = ?
      AND creator_id = ?;
  `;

  const VALUES = [data.challenge_id, data.creator_id];

  pool.query(SQLSTATEMENT, VALUES, (error, results) => {
    if (error) return callback(error);
    if (!results || results.affectedRows === 0) {
      const err = new Error("Delete failed");
      err.code = "NOT_FOUND_OR_FORBIDDEN";
      return callback(err);
    }

    return callback(null, results);
  });
};