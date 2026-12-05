# KOFFEIN — Development Setup

## Cloud development with GitHub Codespaces
1. Open the Koffein repository in GitHub.
2. Choose **Code → Codespaces**.
3. Create a codespace from the development branch once established.
4. Use the browser-based VS Code environment.
5. In the integrated terminal run:

```bash
pwd
node --version
npm --version
ls -la
```

6. Run `npm install` only after a reviewed package.json has been committed.

## Local Windows development
The owner confirmed Node.js and VS Code are installed; GitHub Desktop is optional. Back up the project, open the repo folder in VS Code, open a terminal, and check `node --version`, `npm --version`, `dir`. Do not install packages in an unknown folder.

## Current repository status
The GitHub repository was empty when connected on 2026-12-05. The documentation upload initializes the project record. Package configuration, application source and CI workflow should be added in dedicated implementation commits.

## Git discipline
Keep main deployable. Use feature branches and pull requests for catalogue, design, motion and commerce changes. Test on HTTPS staging. Never commit API secrets, passwords or customer data.
