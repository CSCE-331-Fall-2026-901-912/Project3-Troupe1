require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;

const app = express();
const port = process.env.PORT || 3000;

const managerRoutes = require('./server/managerServer.js');
const kioskRoutes = require('./server/kioskServer.js');
const cashierRoutes = require('./server/cashierServer.js');

const isProduction = process.env.NODE_ENV === 'production';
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
}, (accessToken, refreshToken, profile, done) => {
    const email = profile.emails && profile.emails[0] ? profile.emails[0].value : null;
    done(null, { id: profile.id, name: profile.displayName, email });
}));

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

function safeNext(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
    return value;
}

function requireLogin(req, res, next) {
    if (req.isAuthenticated()) return next();
    if (req.originalUrl.startsWith('/api/')) {
        return res.status(401).json({ error: 'Login required' });
    }
    res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
}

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
    res.json({ name: req.user.name, email: req.user.email });
});

app.get('/auth/logout', (req, res, next) => {
    req.logout((err) => {
        if (err) return next(err);
        req.session.destroy(() => res.redirect('/'));
    });
});

app.use('/images', express.static(path.join(__dirname, 'images')));
app.use('/hub', express.static(path.join(__dirname, 'hub')));
app.use('/manager', requireLogin, express.static(path.join(__dirname, 'manager')));
app.use('/cashier', requireLogin, express.static(path.join(__dirname, 'cashier')));
app.use('/kiosk', express.static(path.join(__dirname, 'kiosk')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'hub', 'hub.html'));
});

app.use('/api/manager', requireLogin, managerRoutes);
app.use('/api/kiosk', kioskRoutes);
app.use('/api/cashier', requireLogin, cashierRoutes);

app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on port ${port}`);
});