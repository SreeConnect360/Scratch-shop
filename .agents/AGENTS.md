# Workspace Repository Push Rules

Every time changes are committed and need to be pushed to remote repositories, follow these rules:

1. **Main Repository**:
   Push the entire workspace project (both frontend and backend folders) to the primary repository:
   `https://github.com/SreeConnect360/Scratch-shop.git`

2. **Backend Dedicated Repository**:
   Push *only* the contents of the `backend/` folder, and only when it changed, to the root of:
   `https://github.com/SreeConnect360/Scratch-Render`

   **Flow** (never force push; Render deploys from this repository):
   - Fetch its `main` and check that its files match the last pushed `backend/` folder.
   - Create one commit on top of it: `git commit-tree HEAD:backend -p FETCH_HEAD -m "<message>"`
   - Push that commit to `refs/heads/main`.

3. **Website**:
   Netlify is not connected to GitHub. The owner publishes it by hand from `frontend/`.
