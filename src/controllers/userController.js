//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const userModel = require("../models/userModel");

// -------------------------
// Public endpoints
// -------------------------

// GET /users (public)
module.exports.readAllUser = (req, res) => {
  const callback = (error, results) => {
    if (error) {
      console.error("Error readAllUser:", error);
      return res.status(500).json(error);
    }
    return res.status(200).json(results);
  };

  userModel.selectAllUserPublic(callback);
};

// -------------------------
// Auth helpers
// -------------------------

// Ensures the :id in the route matches the Bearer token user
module.exports.ensureSelf = (req, res, next) => {
  const authUserId = Number(res.locals.authUserId || res.locals.userId);
  const paramId = Number(req.params.id);

  if (!authUserId || Number.isNaN(authUserId)) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  if (!paramId || Number.isNaN(paramId)) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  if (authUserId !== paramId) {
    return res.status(403).json({ message: "Forbidden: not your user" });
  }

  return next();
};

// -------------------------
// Authenticated endpoints
// -------------------------

// GET /users/:id 
module.exports.readUserById = (req, res) => {
  const data = {
    user_id: Number(req.params.id)
  };

  const callback = (error, results) => {
    if (error) {
      console.error("Error readUserById:", error);
      return res.status(500).json(error);
    }

    if (!results || results.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json(results[0]);
  };

  userModel.selectUserByIdSafe(data, callback);
};

// PUT /users/:id (auth; self only)
module.exports.updateUser = (req, res) => {
  // Points are earned only through challenge completion and spent through shop.
  if (!req.body || (req.body.username == null && req.body.email == null)) {
    return res.status(400).json({
      message: "At least one field (username or email) must be provided"
    });
  }

  const data = {
    user_id: Number(req.params.id),
    username: req.body.username,
    email: req.body.email
  };

  const callback = (error, results) => {
    if (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ message: "Username or email already in use" });
      }
      console.error("Error updateUser:", error);
      return res.status(500).json(error);
    }

    if (!results || results.affectedRows === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(204).send();
  };

  userModel.updateByIdUserSafe(data, callback);
};

// -------------------------
// Auth (login/register) pipeline middlewares
// -------------------------

module.exports.login = (req, res, next) => {
  try {
    if (!req.body) req.body = {};

    const password = req.body.password;
    const identifier =
      typeof req.body.username === "string" && req.body.username.trim() !== ""
        ? req.body.username.trim()
        : (typeof req.body.email === "string" && req.body.email.trim() !== ""
          ? req.body.email.trim()
          : null);

    if (!identifier) {
      return res.status(400).json({
        message: "username or email is required"
      });
    }
    if (password === undefined || password === "") {
      return res.status(400).json({ message: "password is undefined or empty" });
    }

    userModel.login({ identifier }, (error, results) => {
      if (error) {
        console.error("Error login callback: ", error);
        return res.status(500).json(error);
      }

      if (!results || results.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      // For bcryptMiddleware.comparePassword
      res.locals.userId = results[0].user_id;
      res.locals.hash = results[0].password;
      return next();
    });
  } catch (error) {
    console.error("Error login: ", error);
    return res.status(500).json(error);
  }
};

module.exports.checkUsernameOrEmailExist = (req, res, next) => {
  try {
    const requiredFields = ["username", "email", "password"];

    for (const field of requiredFields) {
      if (req.body[field] === undefined || req.body[field] === "") {
        return res.status(400).json({ message: `${field} is undefined or empty` });
      }
    }

    const data = {
      email: req.body.email,
      username: req.body.username
    };

    const callback = (error, results) => {
      if (error) {
        console.error("Error readUserByEmailAndUsername callback: ", error);
        return res.status(500).json(error);
      }

      // mysql2 multi-statement returns [rows1, rows2, ...]
      if ((results[0] && results[0].length) || (results[1] && results[1].length)) {
        return res.status(409).json({ message: "Username or email already exists" });
      }

      return next();
    };

    userModel.readUserByEmailAndUsername(data, callback);
  } catch (error) {
    console.error("Error readUserByEmailAndUsername: ", error);
    return res.status(500).json(error);
  }
};

module.exports.register = (req, res, next) => {
  try {
    const data = {
      email: req.body.email,
      username: req.body.username,
      password: res.locals.hash
    };

    const callback = (error, results) => {
      if (error) {
        console.error("Error register callback: ", error);
        return res.status(500).json(error);
      }

      res.locals.userId = results.insertId;
      return next();
    };

    userModel.register(data, callback);
  } catch (error) {
    console.error("Error register: ", error);
    return res.status(500).json(error);
  }
};


module.exports.searchUsersByUsername = (req, res) => {
  try {
    const username = req.query.username || req.body.username;

    if (!username || typeof username !== "string") {
      return res.status(400).json({
        message: "Parameter 'username' is required"
      });
    }

    userModel.searchUsersByUsername({ username }, (error, results) => {
      if (error) {
        console.error("Error searching users:", error);
        return res.status(500).json(error);
      }

      return res.status(200).json({
        count: results.length,
        users: results
      });
    });
  } catch (error) {
    console.error("Error searchUsersByUsername:", error);
    return res.status(500).json(error);
  }
};

module.exports.getMyCompletions = (req, res) => {
  const tokenUserId = res.locals.userId;
  const paramId = Number(req.params.id);

  if (tokenUserId !== paramId) {
    return res.status(403).json({ error: "FORBIDDEN" });
  }

  userModel.selectCompletionsByUserId(paramId, (err, rows) => {
    if (err) {
      return res.status(500).json({
        error: "DB_ERROR",
        message: "Database error while fetching completions",
        debug: err
      });
    }

    return res.status(200).json({
      count: rows.length,
      completions: rows
    });
  });
};