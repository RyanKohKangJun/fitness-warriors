//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const pool = require('../services/db');

// Public leaderboard: safe fields only
module.exports.selectAllUserPublic = (callback) => {
  const SQLSTATEMENT = `
    SELECT user_id, username, points, created_on
    FROM User
    ORDER BY user_id ASC;
  `;

  pool.query(SQLSTATEMENT, callback);
};

// Authenticated self profile: safe fields only (no password)
module.exports.selectUserByIdSafe = (data, callback) => {
  const SQLSTATEMENT = `
    SELECT user_id, username, points, email, inventory_capacity, created_on, last_login_on
    FROM User
    WHERE user_id = ?;
  `;

  const VALUES = [data.user_id];
  pool.query(SQLSTATEMENT, VALUES, callback);
};

module.exports.searchUsersByUsername = (data, callback) => {
  const SQL = `
    SELECT
      user_id,
      username,
      points,
      created_on
    FROM User
    WHERE username LIKE ?
    ORDER BY user_id ASC;
  `;

  const VALUES = [`%${data.username}%`];

  pool.query(SQL, VALUES, callback);
};

module.exports.updateByIdUserSafe = (data, callback) => {
  const fields = [];
  const values = [];

  if (data.username != null) {
    fields.push('username = ?');
    values.push(data.username);
  }

  if (data.email != null) {
    fields.push('email = ?');
    values.push(data.email);
  }

  if (fields.length === 0) {
    return callback(null, { affectedRows: 0, changedRows: 0 });
  }

  const SQLSTATEMENT = `
    UPDATE User
    SET ${fields.join(', ')}
    WHERE user_id = ?;
  `;

  values.push(data.user_id);
  pool.query(SQLSTATEMENT, values, callback);
};

module.exports.login = (data, callback) => {
  const SQLSTATEMENT = `
    SELECT user_id, username, password
    FROM User
    WHERE username = ? OR email = ?
    LIMIT 1;
  `;

  const VALUES = [data.identifier, data.identifier];
  pool.query(SQLSTATEMENT, VALUES, callback);
};

module.exports.readUserByEmailAndUsername = (data, callback) => {
  const SQLSTATEMENT = `
    SELECT User.email
    FROM User
    WHERE email = ?;

    SELECT User.username
    FROM User
    WHERE username = ?;
  `;

  const VALUES = [data.email, data.username];
  pool.query(SQLSTATEMENT, VALUES, callback);
};

module.exports.register = (data, callback) => {
  const SQLSTATEMENT = `
    INSERT INTO User (username, email, password)
    VALUES (?, ?, ?);
  `;

  const VALUES = [data.username, data.email, data.password];
  pool.query(SQLSTATEMENT, VALUES, callback);
};

module.exports.selectCompletionsByUserId = (userId, callback) => {
  const SQLSTATEMENT = `
    SELECT
      uc.completion_id,
      uc.challenge_id,
      wc.description AS challenge_description,
      uc.details AS completion_details,
      wc.points AS points_earned,
      uc.completed_at
    FROM UserCompletion uc
    JOIN WellnessChallenge wc
      ON wc.challenge_id = uc.challenge_id
    WHERE uc.user_id = ?
    ORDER BY uc.completed_at DESC;
  `;
  pool.query(SQLSTATEMENT, [userId], callback);
};