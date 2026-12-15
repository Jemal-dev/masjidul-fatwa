// Vercel routes API requests through this catch-all function to the same
// Express application used by the local Node server.
const app = require("../server");

module.exports = app;
