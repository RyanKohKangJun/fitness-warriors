//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const pool = require("../services/db");

function isDuplicateKeyError(err) {
  return err && (err.code === "ER_DUP_ENTRY" || err.errno === 1062);
}

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

module.exports.ensureCycleAndListings = (data, callback) => {
  const startsAt = data.startsAt;
  const endsAt = data.endsAt;
  const listingCount = Number(data.listingCount || 0);

  pool.getConnection((connErr, conn) => {
    if (connErr) return callback(connErr);

    const rollback = (err) => {
      conn.rollback(() => {
        conn.release();
        callback(err);
      });
    };

    conn.beginTransaction((txErr) => {
      if (txErr) {
        conn.release();
        return callback(txErr);
      }

      // ✅ 1) Insert cycle (correct table/columns)
      const insertCycleSQL = `
        INSERT INTO ShopCycle (starts_at, ends_at)
        VALUES (?, ?);
      `;

      conn.query(insertCycleSQL, [startsAt, endsAt], (insErr) => {
        // If duplicate cycle window, ignore it
        if (insErr && !isDuplicateKeyError(insErr)) return rollback(insErr);

        const selectCycleSQL = `
          SELECT cycle_id, starts_at, ends_at
          FROM ShopCycle
          WHERE starts_at = ? AND ends_at = ?
          LIMIT 1;
        `;

        conn.query(selectCycleSQL, [startsAt, endsAt], (selErr, cycleRows) => {
          if (selErr) return rollback(selErr);
          if (!cycleRows || cycleRows.length === 0) {
            return rollback(new Error("ShopCycle missing after insert/select."));
          }

          const cycleRow = cycleRows[0];
          const cycleId = cycleRow.cycle_id;

          const countListingsSQL = `
            SELECT COUNT(*) AS cnt
            FROM ShopDisplay
            WHERE cycle_id = ?;
          `;

          conn.query(countListingsSQL, [cycleId], (cntErr, cntRows) => {
            if (cntErr) return rollback(cntErr);

            const existingCount = Number((cntRows && cntRows[0] && cntRows[0].cnt) || 0);

            // ✅ Use >= not >
            if (existingCount >= listingCount && listingCount > 0) {
              return conn.commit((commitErr) => {
                if (commitErr) return rollback(commitErr);
                conn.release();
                callback(null, cycleRow);
              });
            }

            if (!Number.isFinite(listingCount) || listingCount <= 0) {
              return conn.commit((commitErr) => {
                if (commitErr) return rollback(commitErr);
                conn.release();
                callback(null, cycleRow);
              });
            }

            const selectRandomItemsSQL = `
              SELECT item_id
              FROM Item
              ORDER BY RAND()
              LIMIT ?;
            `;

            conn.query(selectRandomItemsSQL, [listingCount], (itErr, itemRows) => {
              if (itErr) return rollback(itErr);

              if (!itemRows || itemRows.length === 0) {
                return conn.commit((commitErr) => {
                  if (commitErr) return rollback(commitErr);
                  conn.release();
                  callback(null, cycleRow);
                });
              }

              const values = [];
              for (let i = 0; i < itemRows.length; i++) {
                const itemId = itemRows[i].item_id;
                const stock = randInt(1, 5);
                values.push([cycleId, itemId, stock]);
              }

              // ✅ 2) Insert listings in a way that avoids dup errors on refresh races
              // IMPORTANT: VALUES ? requires [[...], [...]] shape, which you have in `values`.
              const insertListingsSQL = `
                INSERT IGNORE INTO ShopDisplay (cycle_id, item_id, stock)
                VALUES ?;
              `;

              conn.query(insertListingsSQL, [values], (listErr) => {
                if (listErr) return rollback(listErr);

                conn.commit((commitErr) => {
                  if (commitErr) return rollback(commitErr);
                  conn.release();
                  callback(null, cycleRow);
                });
              });
            });
          });
        });
      });
    });
  });
};

module.exports.selectListingsByCycleId = (cycleId, callback) => {
  const sql = `
  SELECT
  sd.display_id,
  ROW_NUMBER() OVER (ORDER BY sd.display_id ASC) AS slot,
  sd.cycle_id,
  sd.stock,
  i.item_id,
  i.item_name,
  i.buff_type,
  i.buff_value,
  i.item_description,
  i.price_points,
  i.default_uses
  FROM ShopDisplay sd
  JOIN Item i ON i.item_id = sd.item_id
  WHERE sd.cycle_id = ?
  ORDER BY sd.display_id ASC;
  `;

  pool.query(sql, [cycleId], callback);
};

module.exports.selectListingByDisplayId = (displayId, callback) => {
  const sql = `
    SELECT
      sd.display_id,
      sd.cycle_id,
      sd.item_id,
      sd.stock,

      i.item_name,
      i.buff_type,
      i.buff_value,
      i.price_points,
      i.default_uses
    FROM ShopDisplay sd
    JOIN Item i ON i.item_id = sd.item_id
    WHERE sd.display_id = ?
    LIMIT 1;
  `;

  pool.query(sql, [displayId], callback);
};

module.exports.purchaseFromDisplayTx = (data, callback) => {
  pool.getConnection((connErr, conn) => {
    if (connErr) return callback(connErr);

    const rollback = (err) => {
      conn.rollback(() => {
        conn.release();
        callback(err);
      });
    };

    conn.beginTransaction((txErr) => {
      if (txErr) {
        conn.release();
        return callback(txErr);
      }

      // 1) Inventory capacity check (prevents hoarding abuse)
      const capSQL = `
        SELECT
        u.inventory_capacity AS cap,
        COUNT(inv.insert_id) AS used,
        (u.inventory_capacity - COUNT(inv.insert_id)) AS capacity_left
        FROM \`User\` u
        LEFT JOIN \`Inventory\` inv ON inv.owner_id = u.user_id
        WHERE u.user_id = ?
        GROUP BY u.user_id;
`;

      conn.query(capSQL, [data.user_id], (capErr, capRows) => {
        if (capErr) return rollback(capErr);

        const cap = Number((capRows && capRows[0] && capRows[0].cap) || 0);
        const used = Number((capRows && capRows[0] && capRows[0].used) || 0);
        const capacityLeft = Number((capRows && capRows[0] && capRows[0].capacity_left) || 0);
        
        if (cap > 0 && used >= cap) {
          const e = new Error("Inventory full");
          e.code = "INVENTORY_FULL";
          return rollback(e);
        }
        if (!capRows || capRows.length === 0) {
          const e = new Error("User not found");
          e.code = "USER_NOT_FOUND";
          return rollback(e);
        }
        // 2) Decrement stock ONLY if stock > 0 and listing is in active cycle
        const decStockSQL = `
          UPDATE ShopDisplay
          SET stock = stock - 1
          WHERE display_id = ?
            AND cycle_id = ?
            AND stock > 0;
        `;

        conn.query(decStockSQL, [data.display_id, data.cycle_id], (sErr, sRes) => {
          if (sErr) return rollback(sErr);

          if (!sRes || sRes.affectedRows !== 1) {
            const e = new Error("Out of stock or not in active cycle");
            e.code = "OUT_OF_STOCK";
            return rollback(e);
          }

          // 3) Decrement points ONLY if user has enough points
          const decPointsSQL = `
            UPDATE User
            SET points = points - ?
            WHERE user_id = ?
              AND points >= ?;
          `;

          conn.query(
            decPointsSQL,
            [data.price_points, data.user_id, data.price_points],
            (pErr, pRes) => {
              if (pErr) return rollback(pErr);

              if (!pRes || pRes.affectedRows !== 1) {
                const e = new Error("Insufficient points");
                e.code = "INSUFFICIENT_POINTS";
                return rollback(e);
              }

              // 4) Insert inventory row (uses_left starts at default_uses)
              const insInvSQL = `
                INSERT INTO Inventory (owner_id, item_id, uses_left)
                VALUES (?, ?, ?);
              `;

              conn.query(
                insInvSQL,
                [data.user_id, data.item_id, data.default_uses],
                (iErr, iRes) => {
                  if (iErr) return rollback(iErr);

                  const insertId = iRes.insertId;

                  // 5) Insert purchase log (useful for audits / future purchase caps)
                  const insLogSQL = `
                    INSERT INTO PurchaseLog (user_id, cycle_id, item_id)
                    VALUES (?, ?, ?);
                  `;

                  conn.query(insLogSQL, [data.user_id, data.cycle_id, data.item_id], (lErr) => {
                    if (lErr) return rollback(lErr);

                    // 6) Read back “after” values for response
                    // NOTE: Some MySQL configs might not allow multi-statements.
                    // To stay safest, do two separate queries.

                    const pointsSQL = `SELECT points AS points_after FROM User WHERE user_id = ? LIMIT 1;`;
                    conn.query(pointsSQL, [data.user_id], (ptErr, ptRows) => {
                      if (ptErr) return rollback(ptErr);

                      const stockSQL = `SELECT stock AS stock_after FROM ShopDisplay WHERE display_id = ? LIMIT 1;`;
                      conn.query(stockSQL, [data.display_id], (stErr, stRows) => {
                        if (stErr) return rollback(stErr);

                        const pointsAfter = Number((ptRows && ptRows[0] && ptRows[0].points_after) || 0);
                        const stockAfter = Number((stRows && stRows[0] && stRows[0].stock_after) || 0);

                        conn.commit((cErr) => {
                          if (cErr) return rollback(cErr);

                          conn.release();
                          callback(null, {
                            insert_id: insertId,
                            uses_left: data.default_uses,
                            points_after: pointsAfter,
                            stock_after: stockAfter
                          });
                        });
                      });
                    });
                  });
                }
              );
            }
          );
        });
      });
    });
  });
};
// Public items catalog
module.exports.selectAllItems = (callback) => {
  const SQL = `
    SELECT item_id, item_name, item_description, buff_type, buff_value, default_uses, price_points
    FROM Item
    ORDER BY item_id ASC;
  `;

  pool.query(SQL, callback);
};
