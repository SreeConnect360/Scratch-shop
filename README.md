# ReeVibes

| Folder | What it is | Goes live through |
| --- | --- | --- |
| `frontend/` | Website and admin portal (React, TanStack Start, Vite) | Netlify, published by hand |
| `backend/` | API server (Spring Boot, Java 17) | Render, from the `Scratch-Render` repository |
| `mobile/` | Android app (Flutter) | APK build |
| `tools/` | Shiprocket MCP server | Runs locally |

`_local/` holds old copies and logs on the developer's computer. It is not in Git.

## Run on this computer

`run_all.bat` starts both, or start them one at a time:

```powershell
cd frontend; npm install; npm run dev
```

```powershell
cd backend; $env:SPRING_JPA_HIBERNATE_DDL_AUTO="none"; ./mvnw.cmd spring-boot:run
```

The website needs `frontend/.env`; `frontend/.env.example` lists the names.

## Check before publishing

```powershell
cd frontend; npm test; npx tsc --noEmit; npm run build
```

## Publish the website

```powershell
cd frontend; npx netlify-cli deploy --build --prod
```

## Page addresses

Pages read filters from search params, and `frontend/src/lib/clean-urls.ts` turns them into plain
paths: `/collections`, `/collections/summer-essentials`, `/new-arrivals`, `/categories/men/shirts`,
`/account/addresses`, `/admin/products`. Old addresses redirect.
