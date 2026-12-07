//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const express = require('express');
const router = express.Router();


const bcryptMiddleware = require('../middlewares/bcryptMiddleware');
const jwtMiddleware = require('../middlewares/jwtMiddleware');
const userController = require('../controllers/userController');

const userRoutes = require('./userRoute');
const wellnessChallengeRoutes = require('./wellnessChallengeRoutes');
const shopRoutes = require('./shopRoutes');
const inventoryRoutes = require('./inventoryRoutes');

router.use("/users", userRoutes);
router.use("/challenges", wellnessChallengeRoutes);
router.use("/shop", shopRoutes);
router.use("/inventory", inventoryRoutes);


router.post("/login", 
    userController.login, 
    bcryptMiddleware.comparePassword, 
    jwtMiddleware.generateToken, 
    jwtMiddleware.sendToken);
router.post("/register", 
    userController.checkUsernameOrEmailExist, 
    bcryptMiddleware.hashPassword, 
    userController.register, 
    jwtMiddleware.generateToken, 
    jwtMiddleware.sendToken);

module.exports = router;