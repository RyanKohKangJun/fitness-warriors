//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const express = require('express');
const router = express.Router();

const jwtMiddleware = require('../middlewares/jwtMiddleware');
const userController = require('../controllers/userController');

// Public leaderboard
router.get('/', userController.readAllUser);
router.get(
  "/search",
  userController.searchUsersByUsername
);

// Authenticated self-only routes
router.get('/:id', jwtMiddleware.verifyToken, userController.ensureSelf, userController.readUserById);
router.get('/:id/completions', jwtMiddleware.verifyToken, userController.getMyCompletions);
router.put('/:id', jwtMiddleware.verifyToken, userController.ensureSelf, userController.updateUser);


module.exports = router;
