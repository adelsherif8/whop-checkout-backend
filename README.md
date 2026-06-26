# Whop Checkout Backend

A lightweight serverless backend for handling **Whop** checkout / authentication
flows, designed to deploy on Vercel as API functions.

## Tech Stack

- **Node.js** serverless functions (Vercel)
- `api/` route handlers (incl. `api/auth`)

## Project Layout

```
api/
  └─ auth/         auth & checkout endpoints
public/            static assets / .well-known
vercel.json        Vercel config
```

## Getting Started

```bash
npm install
vercel dev          # run the functions locally
vercel              # deploy
```

## Configuration

Set required secrets (Whop API keys, etc.) as environment variables in your
Vercel project settings — never commit them.
