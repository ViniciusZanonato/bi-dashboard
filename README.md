# BI Dashboard

Open-source commercial BI dashboard built with Next.js 15, Supabase, Pipefy, Make.com, and Meta Ads.

## Features

- **Multi-dashboard**: Extensão, Vestibular, Consolidado, Marketing, Contratos, Automações, GoTo, Config
- **Auth**: Supabase-backed with RBAC (role-based access control)
- **Real-time**: Supabase Realtime for live data updates
- **TV mode**: Full-screen kiosk display for team TVs
- **Push notifications**: Web Push for contract updates
- **Dark/light theme**: Configurable per user

## Tech Stack

- [Next.js 15](https://nextjs.org/) App Router
- [React 18](https://react.dev/) + TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- [Supabase](https://supabase.com/) — auth, database, realtime
- [Pipefy](https://pipefy.com/) — CRM pipeline data
- [Make.com](https://make.com/) — automation dashboards
- [Meta Ads API](https://developers.facebook.com/docs/marketing-apis/) — ad performance
- [Recharts](https://recharts.org/) — charts
- [Leaflet](https://leafletjs.com/) — geographic heat maps

## Setup

### 1. Clone and install

```bash
git clone <repo-url>
cd bi-dashboard
npm install
```

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

Key variables:

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_ORG_NAME` | Your organization name shown in the UI |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Supabase service role key (server-side only) |
| `PIPEFY_TOKEN` | Pipefy personal API token |
| `SDR_PIPE_ID` | Pipefy pipe ID for SDR pipeline |
| `CLOSER_PIPE_ID` | Pipefy pipe ID for Closer pipeline |
| `VESTIBULAR_PIPE_ID` | Pipefy pipe ID for Vestibular pipeline |
| `MAKE_TOKEN` | Make.com API token |
| `META_ACCESS_TOKEN` | Meta Ads API access token |
| `DASHBOARD_PIN_SESSION_SECRET` | Random secret for session cookies |
| `INTERNAL_API_KEY` | Secret for internal API-to-API calls |

### 3. Pipefy configuration

Edit `src/lib/pipefy/client.ts` and `src/lib/pipefy/reconcile.ts` to configure your own Pipefy pipe IDs and phase IDs. These need to match your Pipefy organization structure.

### 4. Supabase schema

Apply the schema from `supabase/`:

```bash
# Using Supabase CLI
supabase db push
```

### 5. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Lint + build for production |
| `npm run lint` | Run ESLint |
| `npm test` | Run test suite |

## Deploy

Optimized for [Vercel](https://vercel.com). Set all environment variables in your Vercel project settings.

```bash
vercel deploy
```

## Credits

Created by [Vinicius Zanonato](https://viniciuszanonato.github.io).

## License

MIT — see [LICENSE](LICENSE).
