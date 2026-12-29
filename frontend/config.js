/* config.js — Frontend-to-backend API endpoint configuration.
 *
 * Leave BRIEFREADY_API_URL as "" when serving frontend + backend together via:
 *   python start.py   (http://localhost:8000 serves both /api/* and frontend/)
 *
 * If you host the frontend separately (e.g. Netlify) and the FastAPI backend on
 * another host (e.g. Render / Railway / VPS), set the backend origin below
 * WITHOUT a trailing slash, and add your frontend origin to ALLOWED_ORIGINS
 * in the backend .env file:
 *
 *   window.BRIEFREADY_API_URL = "https://your-backend.example.com";
 */
window.BRIEFREADY_API_URL = window.BRIEFREADY_API_URL || "";
