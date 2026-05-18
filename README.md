# PulsePilot SaaS

PulsePilot is a lightweight SaaS app idea for creators and small brands to plan social media posts, track publishing status, and view quick analytics.

## Features
- User signup/login (JWT)
- Create and manage content tasks
- Dashboard analytics (scheduled, published, draft)
- Modern responsive frontend
- Local JSON database (lowdb) for rapid MVP

## Run locally
1. Copy `.env.example` to `.env` and set `JWT_SECRET`
2. Install dependencies: `npm install`
3. Start app: `npm start`
4. Open: `http://localhost:3000`

## Tech
- Node.js + Express
- Lowdb (JSON storage)
- Vanilla HTML/CSS/JS frontend
