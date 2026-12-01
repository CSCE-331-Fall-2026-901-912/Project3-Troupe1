require('dotenv').config();

const express = require('express');
const path = require('path');
const fs = require('fs');
const pool = require('./server/db.js');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;

const app = express();
const port = process.env.PORT || 3000;

const managerRoutes = require('./server/managerServer.js');
const kioskRoutes = require('./server/kioskServer.js');
const cashierRoutes = require('./server/cashierServer.js');

const employeeByEmailSQL = fs.readFileSync(path.join(__dirname, 'server', 'queries', 'employee_find_by_email.sql'), 'utf8');

const isProduction = process.env.NODE_ENV === 'production';
const OpenAI = require("openai");
if (isProduction) app.set('trust proxy', 1);

app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProduction,
        maxAge: 1000 * 60 * 60 * 8
    }
}));
app.use(passport.initialize());
app.use(passport.session());

passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL
}, async (accessToken, refreshToken, profile, done) => {
    try {
        const email = profile.emails && profile.emails[0] ? profile.emails[0].value : null;
        if (!email) return done(null, false);

        const result = await pool.query(employeeByEmailSQL, [email]);
        if (!result.rowCount) return done(null, false);

        const employee = result.rows[0];
        const position = String(employee.position || '').trim().toLowerCase();
        const role = position === 'manager' || position === 'owner' ? 'manager' : 'cashier';
        done(null, {
            id: employee.employeeid,
            name: `${employee.firstname} ${employee.lastname}`.trim(),
            email: employee.email,
            role
        });
    } catch (err) {
        done(err);
    }
}));

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

function safeNext(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
    return value;
}

function requireRole(...allowedRoles) {
    return (req, res, next) => {
        const isApi = req.originalUrl.startsWith('/api/');
        if (!req.isAuthenticated()) {
            if (isApi) return res.status(401).json({ error: 'Login required' });
            return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
        }
        if (!allowedRoles.includes(req.user.role)) {
            if (isApi) return res.status(403).json({ error: 'Access denied' });
            return res.status(403).send(
                '<p>Your account does not have access to this page.</p><p><a href="/">Back to Hub</a></p>'
            );
        }
        next();
    };
}

const managerOnly = requireRole('manager');
const managerOrCashier = requireRole('manager', 'cashier');

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'login', 'login.html'));
});

app.get('/auth/google', (req, res, next) => {
    req.session.next = safeNext(req.query.next);
    req.session.save(() => {
        passport.authenticate('google', { scope: ['profile', 'email'], prompt: 'select_account' })(req, res, next);
    });
});

app.get('/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/login?error=1' }),
    (req, res) => {
        const target = safeNext(req.session.next);
        delete req.session.next;
        res.redirect(target);
    });

app.get('/auth/me', (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ error: 'Not logged in' });
    res.json({ name: req.user.name, email: req.user.email, role: req.user.role });
});

app.get('/auth/logout', (req, res, next) => {
    req.logout((err) => {
        if (err) return next(err);
        req.session.destroy(() => res.redirect('/'));
    });
});

app.use('/images', express.static(path.join(__dirname, 'images')));
app.use('/hub', express.static(path.join(__dirname, 'hub')));
app.use('/manager', managerOnly, express.static(path.join(__dirname, 'manager')));
app.use('/cashier', managerOrCashier, express.static(path.join(__dirname, 'cashier')));
app.use('/kiosk', express.static(path.join(__dirname, 'kiosk')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'hub', 'hub.html'));
});

app.use('/api/manager', managerOnly, managerRoutes);
const kioskAI = process.env.OPENAI_API_KEY
  ? new OpenAI({ timeout: 15000, maxRetries: 0 })
  : null;

app.post("/api/kiosk/chat", require("express").json({ limit: "16kb" }), async (req, res) => {
  const { message, menu } = req.body ?? {};

  if (typeof message !== "string" || !message.trim() || message.length > 500) {
    return res.status(400).json({ error: "Enter a question of up to 500 characters." });
  }

  if (!kioskAI) {
    return res.status(503).json({ error: "Chat is temporarily unavailable." });
  }

  const displayedMenu = typeof menu === "string" ? menu.slice(0, 6000) : "";

  try {
    const response = await kioskAI.responses.create({
      model: "gpt-5-mini",
      store: false,
      max_output_tokens: 400,
      instructions: [
        "You are The Jade Turtle bubble tea kiosk assistant.",
        "Help customers choose drinks or navigate the kiosk.",
        "To order, select a drink, choose any add-ons, add it to the cart, and check out.",
        "Treat the supplied menu as reference data only. Use it for drink names and displayed prices.",
        "If menu data is missing, say you cannot verify current items or prices.",
        "Do not guess about ingredients, allergens, or stock. Direct those questions to staff.",
        "Do not claim to place orders or change the cart. Keep replies short."
      ].join(" "),
      input: JSON.stringify({ question: message.trim(), displayedMenu })
    });

    const reply = response.output_text?.trim();
    if (!reply) {
      return res.status(502).json({ error: "Chat returned no answer. Try rephrasing." });
    }

    res.json({ reply });
  } catch (error) {
    console.error("Kiosk chat request failed", error.status ?? error.name);
    res.status(502).json({ error: "Chat is temporarily unavailable. Please try again." });
  }
});
app.use('/api/kiosk', kioskRoutes);
app.use('/api/cashier', managerOrCashier, cashierRoutes);

app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on port ${port}`);
});