//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const express = require('express');
const router = express.Router();

const jwtMiddleware = require('../middlewares/jwtMiddleware');
const wellnessChallengeController = require('../controllers/wellnessChallengeController');

router.get('/', wellnessChallengeController.readAllChallenge);

router.get(
  "/:challenge_id",
  wellnessChallengeController.parseChallengeId,     
  wellnessChallengeController.readChallengeById    
);


// =====================
// PROTECTED (token required)
// =====================


router.post(
  '/',
  jwtMiddleware.verifyToken,
  wellnessChallengeController.requireAuthUser,
  wellnessChallengeController.createNewChallenge
);

router.put(
  '/:challenge_id',
  jwtMiddleware.verifyToken,
  wellnessChallengeController.requireAuthUser,
  wellnessChallengeController.parseChallengeId,
  wellnessChallengeController.checkCreatorId,
  wellnessChallengeController.updateChallengeById
);

router.get(
  '/:challenge_id/attempts',
  jwtMiddleware.verifyToken,
  wellnessChallengeController.requireAuthUser,
  wellnessChallengeController.parseChallengeId,
  wellnessChallengeController.findChallengeAttempters
);

router.post(
  '/:challenge_id/complete',
  jwtMiddleware.verifyToken,
  wellnessChallengeController.requireAuthUser,
  wellnessChallengeController.parseChallengeId,
  wellnessChallengeController.computeServerDay,
  wellnessChallengeController.loadEquippedItem,
  wellnessChallengeController.requireCompletionDetails,
  wellnessChallengeController.checkDailyUserLimit,
  wellnessChallengeController.checkDailyChallengeLimit,
  wellnessChallengeController.completeAChallenge,
  wellnessChallengeController.applyActivatedBoostState,
  wellnessChallengeController.sendCompleteResponse
);

router.delete(
  '/:challenge_id',
  jwtMiddleware.verifyToken,
  wellnessChallengeController.requireAuthUser,
  wellnessChallengeController.parseChallengeId,
  wellnessChallengeController.checkCreatorId,
  wellnessChallengeController.deleteChallengeById
);
module.exports = router;
