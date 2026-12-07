//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
const pool = require("../services/db");

const bcrypt = require("bcrypt");
const saltRounds = 10;

const callback = (error, results, fields) => {
  if (error) {
    console.error("Error creating tables:", error);
  } else {
    console.log("Tables created successfully");
  }
  process.exit();
}

bcrypt.hash('1234', saltRounds, (error, hash) => {
  if (error) {
    console.error("Error hashing password:", error);
  } else {
    console.log("Hashed password:", hash);
    
    const SQLSTATEMENT = `
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS PurchaseLog;
DROP TABLE IF EXISTS UserCompletion;
DROP TABLE IF EXISTS Inventory;
DROP TABLE IF EXISTS ShopDisplay;
DROP TABLE IF EXISTS ShopCycle;
DROP TABLE IF EXISTS Item;
DROP TABLE IF EXISTS WellnessChallenge;
DROP TABLE IF EXISTS User;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE User (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(255) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  points INT NOT NULL DEFAULT 0,
  inventory_capacity INT NOT NULL DEFAULT 10,
  created_on DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_login_on DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE WellnessChallenge (
  challenge_id INT AUTO_INCREMENT PRIMARY KEY,
  creator_id INT NOT NULL,
  description TEXT NOT NULL,
  points INT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (creator_id) REFERENCES User(user_id)
    ON DELETE CASCADE
);

CREATE TABLE UserCompletion (
  completion_id INT AUTO_INCREMENT PRIMARY KEY,
  challenge_id INT NOT NULL,
  user_id INT NOT NULL,
  details TEXT,
  completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (challenge_id) REFERENCES WellnessChallenge(challenge_id)
    ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES User(user_id)
    ON DELETE CASCADE
);

CREATE TABLE Item (
  item_id INT AUTO_INCREMENT PRIMARY KEY,
  item_name VARCHAR(255) NOT NULL UNIQUE,
  buff_type ENUM(
    'DAILY_LIMIT',
    'REPEAT_CHALLENGE',
    'POINT_MULTIPLIER'
  ) NOT NULL,
  buff_value DECIMAL(6,2) NOT NULL,
  item_description TEXT NOT NULL,
  default_uses INT NOT NULL,
  price_points INT NOT NULL
);

CREATE TABLE ShopCycle (
  cycle_id INT AUTO_INCREMENT PRIMARY KEY,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  UNIQUE (starts_at, ends_at)
);

CREATE TABLE ShopDisplay (
  display_id INT AUTO_INCREMENT PRIMARY KEY,
  cycle_id INT NOT NULL,
  item_id INT NOT NULL,
  stock INT NOT NULL,
  FOREIGN KEY (cycle_id) REFERENCES ShopCycle(cycle_id)
    ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES Item(item_id)
    ON DELETE CASCADE,
  UNIQUE (cycle_id, item_id)
);

CREATE TABLE Inventory (
  insert_id INT AUTO_INCREMENT PRIMARY KEY,
  owner_id INT NOT NULL,
  item_id INT NOT NULL,
  uses_left INT NOT NULL,
  is_equipped TINYINT NOT NULL DEFAULT 0,
  acquired_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id) REFERENCES User(user_id)
    ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES Item(item_id)
    ON DELETE CASCADE
);

CREATE TABLE PurchaseLog (
  purchase_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  cycle_id INT NOT NULL,
  item_id INT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES User(user_id)
    ON DELETE CASCADE,
  FOREIGN KEY (cycle_id) REFERENCES ShopCycle(cycle_id)
    ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES Item(item_id)
    ON DELETE CASCADE
);

INSERT INTO Item (item_name, buff_type, buff_value, item_description, default_uses, price_points)
VALUES
("Energy drink can", "DAILY_LIMIT", 1, "A small boost to help you do an extra challenge today", 1, 30),
("Energy drink bottle", "DAILY_LIMIT", 3, "With a large drink comes the ability to do a lot more challenges in a day!", 1, 70),
("Vitamin gummies", "REPEAT_CHALLENGE", 1, "Adds one to the number of times you can repeat a single challenge while being tasty. Yum!", 1, 20),
("Vitamin supplements", "REPEAT_CHALLENGE", 3, "Not so yummy, but a lot more op! Lets you repeat a challenge 3 times!", 1, 20),
("Energy bar", "POINT_MULTIPLIER", 1.15, "To kill hunger. Provides a 1.15x buff to the next 3 challenges.",3, 70),
("Creatine", "POINT_MULTIPLIER", 1.5, "Big boy creatine gives big buffs. Provides a 1.5x buff for the next challenge",  1, 100);

Insert into User ( username, email, password, points, inventory_capacity)
VALUES
('John', 'John@2', '$2b$10$5GsrEp.fyVMlCiITGzXRSumvkoWROp5y9EoNbGyicT5RxG6UjV6k.', 200, 10),
('abc', 'abc@', '$2b$10$5GsrEp.fyVMlCiITGzXRSumvkoWROp5y9EoNbGyicT5RxG6UjV6k.', 200, 10)
;

INSERT INTO wellnesschallenge (creator_id, description, points)
VALUES
(1, "SLEEP at least 7 hours per night", 15),
(2, "Walk for half an hour", 15),
(1, "Spend at least an hour in the gym working out", 30),
(1, "Swim 10 laps of a swimming pool", 10)
;
    `;

    pool.query(SQLSTATEMENT, callback);
  }
});
