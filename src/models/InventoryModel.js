//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const pool = require('../services/db');
//GET /inventory/:user_id
module.exports.deleteDepletedByOwnerId = (ownerId, callback) => {
  const SQL = `
    DELETE FROM Inventory
    WHERE owner_id = ?
      AND uses_left <= 0;
  `;

  pool.query(SQL, [ownerId], callback);
};

module.exports.selectInventoryByOwnerId = (ownerId, callback) => {
  const SQL = `
    SELECT
      inv.insert_id AS inv_id,
      inv.owner_id,
      inv.item_id,
      inv.uses_left,
      inv.is_equipped,
      inv.acquired_at,
      it.item_name,
      it.item_description,
      it.buff_type,
      it.buff_value,
      it.default_uses
    FROM Inventory inv
    INNER JOIN Item it
      ON it.item_id = inv.item_id
    WHERE inv.owner_id = ?
    ORDER BY inv.acquired_at DESC, inv.insert_id DESC;
  `;

  pool.query(SQL, [ownerId], callback);
};

module.exports.selectInventoryUsageByOwnerId = (ownerId, callback) => {
  const SQL = `
    SELECT
      u.inventory_capacity AS capacity,
      COUNT(inv.insert_id) AS used
    FROM User u
    LEFT JOIN Inventory inv
      ON inv.owner_id = u.user_id
    WHERE u.user_id = ?
    GROUP BY u.user_id, u.inventory_capacity;
  `;

  pool.query(SQL, [ownerId], callback);
};

//DELETE /inventory/delete

module.exports.deleteInventoryItemByInvId = (data, callback) => {
  const SQL = `
    DELETE FROM Inventory
    WHERE insert_id = ? AND owner_id = ?;
  `;

  pool.query(SQL, [data.inv_id, data.owner_id], callback);
};

//POST (equip)
const USES_EXPIRED_THRESHOLD = 0;

module.exports.equipInventoryItemTx = (data, callback) => {
  const userId = data.userId;
  const inventoryId = data.inventoryId;

  pool.getConnection((connErr, conn) => {
    if (connErr) return callback(connErr);

    const finishRollback = (err) => {
      conn.rollback(() => {
        conn.release();
        callback(err);
      });
    };

    const finishCommit = (result) => {
      conn.commit((commitErr) => {
        if (commitErr) return finishRollback(commitErr);
        conn.release();
        callback(null, result);
      });
    };

    conn.beginTransaction((txErr) => {
      if (txErr) return finishRollback(txErr);

      // 1) Lock user row (prevents overlapping equips for same user)
      const lockUserSQL = `
        SELECT user_id
        FROM User
        WHERE user_id = ?
        FOR UPDATE;
      `;

      conn.query(lockUserSQL, [userId], (userErr, userRows) => {
        if (userErr) return finishRollback(userErr);
        if (!userRows || userRows.length === 0) {
          return finishRollback({ type: "USER_NOT_FOUND", debug: { userId } });
        }

        // 2) Lock currently equipped inventory row (if any)
        const lockCurrentEquippedSQL = `
          SELECT insert_id
          FROM Inventory
          WHERE owner_id = ?
            AND is_equipped = 1
          ORDER BY insert_id DESC
          LIMIT 1
          FOR UPDATE;
        `;

        conn.query(lockCurrentEquippedSQL, [userId], (curErr, curRows) => {
          if (curErr) return finishRollback(curErr);

          const currentEquippedId = (curRows && curRows[0] && curRows[0].insert_id)
            ? Number(curRows[0].insert_id)
            : null;

          // 3) Lock target inventory row + item details
          const lockInventorySQL = `
            SELECT inv.insert_id, inv.owner_id, inv.uses_left,
                   it.item_id, it.item_name, it.buff_type, it.buff_value
            FROM Inventory inv
            JOIN Item it ON it.item_id = inv.item_id
            WHERE inv.insert_id = ?
            FOR UPDATE;
          `;

          conn.query(lockInventorySQL, [inventoryId], (invErr, invRows) => {
            if (invErr) return finishRollback(invErr);

            if (!invRows || invRows.length === 0) {
              return finishRollback({ type: "INVENTORY_NOT_FOUND", debug: { inventoryId } });
            }

            const target = invRows[0];

            if (Number(target.owner_id) !== Number(userId)) {
              return finishRollback({
                type: "NOT_OWNER",
                debug: { userId, inventoryId, owner_id: target.owner_id }
              });
            }

            // expired -> delete and fail
            if (Number(target.uses_left) <= USES_EXPIRED_THRESHOLD) {
              const deleteExpiredSQL = `
                DELETE FROM Inventory
                WHERE insert_id = ? AND owner_id = ?;
              `;

              return conn.query(deleteExpiredSQL, [inventoryId, userId], (delErr) => {
                if (delErr) return finishRollback(delErr);
                return conn.commit((cErr) => {
                  if (cErr) return finishRollback(cErr);
                  conn.release();
                  return callback({ type: "ITEM_EXPIRED", debug: { inventoryId, userId } });
                });
              });
            }

            // already equipped
            if (currentEquippedId && currentEquippedId === inventoryId) {
              return finishCommit({
                didChange: false,
                unequippedInventoryId: null,
                active: {
                  inv_id: Number(target.insert_id),
                  item_id: Number(target.item_id),
                  item_name: target.item_name,
                  buff_type: target.buff_type,
                  buff_value: Number(target.buff_value),
                  uses_left: Number(target.uses_left)
                }
              });
            }

            // 4) Unequip previous (if any)
            const unequipPrevious = (done) => {
              if (!currentEquippedId) return done(null);

              const unequipSQL = `
                UPDATE Inventory
                SET is_equipped = 0
                WHERE insert_id = ? AND owner_id = ?;
              `;

              conn.query(unequipSQL, [currentEquippedId, userId], done);
            };

            unequipPrevious((unErr) => {
              if (unErr) return finishRollback(unErr);

              // 5) Equip target
              const equipSQL = `
                UPDATE Inventory
                SET is_equipped = 1
                WHERE insert_id = ? AND owner_id = ?;
              `;

              conn.query(equipSQL, [inventoryId, userId], (eqErr, eqRes) => {
                if (eqErr) return finishRollback(eqErr);
                if (!eqRes || eqRes.affectedRows === 0) {
                  return finishRollback(new Error("Equip failed: no rows updated"));
                }

                return finishCommit({
                  didChange: true,
                  unequippedInventoryId: currentEquippedId,
                  active: {
                    inv_id: Number(target.insert_id),
                    item_id: Number(target.item_id),
                    item_name: target.item_name,
                    buff_type: target.buff_type,
                    buff_value: Number(target.buff_value),
                    uses_left: Number(target.uses_left)
                  }
                });
              });
            });
          });
        });
      });
    });
  });
};

//POST (unequip)

module.exports.unequipInventoryItemTx = (data, callback) => {
  const userId = data.userId;
  const inventoryId = data.inventoryId;

  pool.getConnection((connErr, conn) => {
    if (connErr) return callback(connErr);

    const finishRollback = (err) => {
      conn.rollback(() => {
        conn.release();
        callback(err);
      });
    };

    const finishCommit = (result) => {
      conn.commit((commitErr) => {
        if (commitErr) return finishRollback(commitErr);
        conn.release();
        callback(null, result);
      });
    };

    conn.beginTransaction((txErr) => {
      if (txErr) return finishRollback(txErr);

      // 1) Lock the target inventory row
      const lockInventorySQL = `
        SELECT inv.insert_id, inv.owner_id, inv.uses_left, inv.is_equipped
        FROM Inventory inv
        WHERE inv.insert_id = ?
        FOR UPDATE;
      `;

      conn.query(lockInventorySQL, [inventoryId], (invErr, invRows) => {
        if (invErr) return finishRollback(invErr);

        if (!invRows || invRows.length === 0) {
          return finishRollback({
            type: "INVENTORY_NOT_FOUND",
            debug: { inventoryId }
          });
        }

        const row = invRows[0];

        // 2) Ownership check
        if (Number(row.owner_id) !== Number(userId)) {
          return finishRollback({
            type: "NOT_OWNER",
            debug: { userId, inventoryId, owner_id: row.owner_id }
          });
        }

        // 3) If item is depleted, delete it (matches your "cleanup depleted" rule)
        const usesLeft = Number(row.uses_left);
        if (!Number.isFinite(usesLeft) || usesLeft <= USES_EXPIRED_THRESHOLD) {
          const delSQL = `
            DELETE FROM Inventory
            WHERE insert_id = ? AND owner_id = ?;
          `;
          return conn.query(delSQL, [inventoryId, userId], (delErr) => {
            if (delErr) return finishRollback(delErr);
            return finishRollback({
              type: "ITEM_EXPIRED",
              debug: { inventoryId, userId, uses_left: row.uses_left }
            });
          });
        }

        // 4) If already unequipped, no-op
        const isEquipped = Number(row.is_equipped) === 1;
        if (!isEquipped) {
          return finishCommit({
            didChange: false,
            inventoryId
          });
        }

        // 5) Unequip
        const unequipSQL = `
          UPDATE Inventory
          SET is_equipped = 0
          WHERE insert_id = ? AND owner_id = ?;
        `;

        conn.query(unequipSQL, [inventoryId, userId], (unErr, unRes) => {
          if (unErr) return finishRollback(unErr);

          return finishCommit({
            didChange: (unRes && unRes.affectedRows > 0),
            inventoryId
          });
        });
      });
    });
  });
};