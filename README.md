# Fitness Warriors — Gamified Wellness Challenge Backend & Frontend (CA Submission)

## Overview

**Fitness Warriors** is a full‑stack gamified wellness application built using **Node.js, Express, and MySQL**.  
The system encourages users to build healthy habits by creating and completing wellness challenges, earning points, and using gamification mechanics such as items, buffs, and inventory management.

This project was developed to meet coursework (CA) requirements with a strong emphasis on:

- Correct backend logic and access control
- Secure authentication and password handling
- Clear MVC separation
- Robust frontend–backend integration
- Readable, maintainable, and well‑documented code

This README is written for **markers and reviewers**, to clearly explain how the system works and how to run it.

---

## Core Learning Objectives Demonstrated

- Secure authentication using **JWT + bcrypt**
- Role / ownership based access control
- RESTful API design with proper HTTP status codes
- Middleware‑driven request pipelines
- Relational database design with foreign keys
- Frontend consumption of APIs using HTTP requests
- Defensive programming and error handling

---

## Technology Stack

### Backend
- Node.js
- Express
- MySQL 8+
- bcrypt (password hashing)
- jsonwebtoken (JWT authentication)
- dotenv (environment configuration)

### Frontend
- HTML / CSS / JavaScript
- Served as static files via Express
- Uses a custom `fetchMethod()` helper (callback‑based)

### Architectural Constraints (Intentionally Followed)
- **MVC architecture**
- **Callback‑based database access**
- ❌ No async/await
- ❌ No Promises in backend logic

These constraints were intentionally respected to align with coursework requirements.

---

## Folder Structure

```
src/
  app.js                  # Express app entry point
  routes/                 # Route definitions and middleware chaining
  controllers/            # Request handling and response logic
  models/                 # SQL queries and DB access
  middlewares/            # JWT and bcrypt helpers
  services/db.js          # MySQL connection pool
  configs/
    createSchema.js       # Creates database schema
    initTables.js         # Creates tables and seeds sample data

public/
  index.html              # Landing page
  login.html              # Login UI
  register.html           # Registration UI
  users.html              # Public leaderboard
  shop.html               # Shop and item encyclopedia
  challenges.html         # Challenge creation & completion
  profile.html            # User profile, inventory, history
  css/                    # Styling
  js/                     # Page‑specific scripts + fetch helper
```

---

## Database Design (High Level)

Key tables include:

- `User`
- `WellnessChallenge`
- `UserCompletion`
- `Item`
- `ShopCycle`
- `ShopDisplay`
- `Inventory`
- `PurchaseLog`

Important design decisions:
- Foreign keys are enforced
- `ON DELETE CASCADE` is used where appropriate
- Inventory items reference Items via joins (no duplication)
- User identity is never trusted from request body

---

## Authentication & Security

### Passwords
- Passwords are hashed using **bcrypt**
- Plaintext passwords are never stored

### JWT Authentication
- JWT is issued on login/register
- Token must be provided as:
  ```
  Authorization: Bearer <token>
  ```
- Token expiry is enforced server‑side
- Frontend reacts to 401 responses by locking restricted features

### Identity Model
- User identity always comes from `res.locals.userId`
- User IDs in params/body are never trusted directly

---

## Backend API Design

### Authentication
- `POST /register`
- `POST /login`

Both endpoints:
- Validate input
- Hash/verify passwords
- Issue JWT on success

---

### Users (`/users`)
- `GET /users` — Public leaderboard
- `GET /users/:id` — View own profile (JWT + self check)
- `PUT /users/:id` — Update own profile
- `GET /users/:id/completions` — View completed challenge history (self only)

---

### Challenges (`/challenges`)
- `GET /challenges` — Public list
- `POST /challenges` — Create challenge (logged in)
- `PUT /challenges/:id` — Update (creator only)
- `DELETE /challenges/:id` — Delete (creator only)
- `POST /challenges/:id/complete` — Complete challenge
- `GET /challenges/:id/attempts` — View attempts

Ownership is enforced server‑side using middleware.

---

### Shop (`/shop`)
- `GET /shop/view` — View current shop cycle
- `GET /shop/items` — Item encyclopedia
- `POST /shop/buy/:display_id` — Purchase item

Purchases are handled transactionally:
- Points deducted
- Stock decremented
- Inventory updated

---

### Inventory (`/inventory`)
- `GET /inventory` — View inventory (with item metadata)
- `POST /inventory/equip/:inv_id` — Equip item
- `POST /inventory/unequip/:inv_id` — Unequip item
- `DELETE /inventory/:inv_id` — Delete item (with confirmation)

Only one item can be equipped at a time.

---

## Frontend Behaviour

- Static pages served from `public/`
- Uses Fetch API via a wrapper (`fetchMethod`)
- Dynamically updates UI using DOM manipulation
- Shows/hides buttons based on login state and ownership
- Confirmation dialogs are used for destructive actions (delete)

---

## Setup Instructions

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
Create `.env` in project root:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_DATABASE=bed_ca2

JWT_SECRET_KEY=your_secret
JWT_EXPIRES_IN=15m
JWT_ALGORITHM=HS256
```

### 3. Initialize database
```bash
node src/configs/createSchema.js
node src/configs/initTables.js
```

### 4. Start the server
```bash
npm start
```

Open:
```
http://localhost:3000
```

---

## Error Handling & HTTP Status Codes

- `200 OK` — Successful operations
- `204 No Content` — Successful delete
- `400 Bad Request` — Validation errors
- `401 Unauthorized` — Invalid/expired token
- `403 Forbidden` — Ownership/access violation
- `404 Not Found` — Missing resources
- `500 Internal Server Error` — Database/server errors

---

## Testing Checklist (For Markers)

1. Register a new user
2. Login and receive JWT
3. Create a challenge
4. Complete the challenge with notes
5. View completion history in Profile
6. Buy an item from the shop
7. Equip the item
8. Complete another challenge (buff applied)
9. Delete inventory item (confirmation shown)
10. Delete own challenge

---

## Conclusion

This project demonstrates a complete, secure, and modular full‑stack application that satisfies the coursework requirements.  
The system prioritizes correctness, access control, and clarity over shortcuts, and reflects realistic backend/frontend integration practices.

---

*End of README*
