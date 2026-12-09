
const express = require('express');
const mysql = require('mysql2/promise');
const session = require('express-session');
const bcrypt = require('bcrypt');
const path = require('path');
const fs = require('fs');

const app = express();

const PORT = process.env.PORT || 3000;

const NO_LOGIN_DIR = path.join(__dirname, 'no-login', 'sniperbot');
const LOGIN_DIR = path.join(__dirname, 'login', 'sniperbot');

app.set('trust proxy', 1);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Check required environment variables
const requiredEnv = [
    'SESSION_SECRET',
    'DB_HOST',
    'DB_USER',
    'DB_PASSWORD',
    'DB_NAME'
];

const missingEnv = requiredEnv.filter(key => !process.env[key]);

if (missingEnv.length) {
    console.error('Missing environment variables:', missingEnv);
    process.exit(1);
}

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 4000),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: {
        rejectUnauthorized: true
    },
    waitForConnections: true,
    connectionLimit: 5
});

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// Authentication middleware
function requireAuth(req, res, next) {
    if (!req.session.userId) {
        return res.redirect('/no-login/login.html');
    }

    next();
}

// Public login and registration files
app.use('/no-login', express.static(NO_LOGIN_DIR));

app.use(express.static(NO_LOGIN_DIR, {
    index: false
}));
app.get('/', (req, res) => {
    res.sendFile(path.join(NO_LOGIN_DIR, 'index.html'));
});

// Registration
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password, password2 } = req.body;

        if (!name || !email || !password || !password2) {
            return res.status(400).send('Užpildyk visus laukus.');
        }

        if (password.length < 6) {
            return res.status(400).send('Slaptažodis per trumpas.');
        }

        if (password !== password2) {
            return res.status(400).send('Slaptažodžiai nesutampa.');
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [existing] = await pool.execute(
            'SELECT id FROM users WHERE email = ?',
            [normalizedEmail]
        );

        if (existing.length) {
            return res.status(409).send('Toks el. paštas jau registruotas.');
        }

        const hash = await bcrypt.hash(password, 12);

        await pool.execute(
            'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
            [name.trim(), normalizedEmail, hash]
        );

        res.redirect('/no-login/login.html');

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).send('Registracijos klaida.');
    }
});

// Login
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).send('Įvesk el. paštą ir slaptažodį.');
        }

        const [users] = await pool.execute(
            'SELECT * FROM users WHERE email = ?',
            [email.trim().toLowerCase()]
        );

        if (!users.length) {
            return res.status(401).send(
                'Neteisingas el. paštas arba slaptažodis.'
            );
        }

        const user = users[0];

        const valid = await bcrypt.compare(password, user.password);

        if (!valid) {
            return res.status(401).send(
                'Neteisingas el. paštas arba slaptažodis.'
            );
        }

        req.session.regenerate((err) => {
            if (err) {
                return res.status(500).send('Sesijos klaida.');
            }

            req.session.userId = user.id;
            req.session.userName = user.name;
            req.session.userEmail = user.email;

            req.session.save((saveErr) => {
                if (saveErr) {
                    return res.status(500).send(
                        'Nepavyko išsaugoti sesijos.'
                    );
                }

res.redirect('/sniperbot/dashboard');            });
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).send('Prisijungimo klaida.');
    }
});

// Protected pages
const protectedPages = [
    'dashboard.html',
    'buy-premium.html',
    'copy-trading.html',
    'copy-whales.html',
    'price-action.html',
    'day-trading.html',
    'profile.html',
    'deposit.html',
    'withdraw.html'
];

const protectedRoutes = [
    '/dashboard',
    '/buy-premium',
    ...protectedPages.map(page => '/' + page),
    ...protectedPages.map(page => '/sniperbot/' + page),
    ...protectedPages.map(page =>
        '/sniperbot/' + page.replace('.html', '')
    )
];

app.get(protectedRoutes, requireAuth, (req, res) => {
    let page = path.basename(req.path);

    if (!page.endsWith('.html')) {
        page += '.html';
    }

    if (!protectedPages.includes(page)) {
        return res.sendStatus(404);
    }

    res.sendFile(path.join(LOGIN_DIR, page), (error) => {
        if (error && !res.headersSent) {
            res.sendStatus(error.statusCode || 404);
        }
    });
});

// Protected CSS, JS and images
app.use('/sniperbot/public', requireAuth,
    express.static(path.join(LOGIN_DIR, 'public'))
);

app.use('/public', requireAuth,
    express.static(path.join(LOGIN_DIR, 'public'))
);

app.use('/sniperbot/images', requireAuth,
    express.static(path.join(LOGIN_DIR, 'images'))
);

app.use('/images', requireAuth,
    express.static(path.join(LOGIN_DIR, 'images'))
);

// Current user
app.get('/api/me', requireAuth, async (req, res) => {
    try {
        const [rows] = await pool.execute(
            'SELECT id, name, email FROM users WHERE id = ?',
            [req.session.userId]
        );

        if (!rows.length) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        res.json(rows[0]);

    } catch (error) {
        console.error('API me error:', error);
        res.status(500).json({
            error: 'Could not load user'
        });
    }
});

// Logout
app.get('/api/logout', (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).send('Logout error');
        }

        res.clearCookie('connect.sid');
        res.redirect('/no-login/login.html');
    });
});

// Buy premium
app.post('/sniperbot/buy-premium', requireAuth, async (req, res) => {
    try {
        const currency = req.body.currency;
        const allowedCurrencies = ['ETH', 'BNB', 'USDT', 'SOL'];

        if (!allowedCurrencies.includes(currency)) {
            return res.status(400).send('Invalid currency');
        }

        const [rows] = await pool.execute(
            'SELECT balance FROM users WHERE id = ?',
            [req.session.userId]
        );

        if (!rows.length) {
            return res.status(404).send('User not found');
        }

        const balance = Number(rows[0].balance);

        if (balance < 99) {
            return res.redirect('/buy-premium?error=insufficient');
        }

        res.send(
            'Balance sufficient. Payment processing is not configured.'
        );

    } catch (error) {
        console.error('Premium error:', error);
        res.status(500).send('Server error');
    }
});






let ratesCache = null;
let ratesCacheAt = 0;
let ratesRequest = null;
let ratesRetryAfter = 0;

const RATES_CACHE_TIME = 60 * 1000;
const RATES_RETRY_TIME = 60 * 1000;
const RATES_TIMEOUT = 10000;


app.get('/api/rates', async (req, res) => {

    const now = Date.now();

    // Return cached prices
    if (ratesCache && now - ratesCacheAt < RATES_CACHE_TIME) {
        return res.json({
            ...ratesCache,
            updatedAt: new Date(ratesCacheAt).toISOString(),
            cached: true
        });
    }

    // Cooldown after API failure
    if (!ratesRequest && now < ratesRetryAfter) {

        if (ratesCache) {
            return res.json({
                ...ratesCache,
                updatedAt: new Date(ratesCacheAt).toISOString(),
                cached: true,
                stale: true
            });
        }

        return res.status(503).json({
            error: 'Rates temporarily unavailable',
            retryAfter: Math.ceil((ratesRetryAfter - now) / 1000)
        });
    }

    // Reuse existing request
    if (!ratesRequest) {

        ratesRequest = (async () => {

            const apiKey = process.env.COINMARKETCAP_API_KEY;

            if (!apiKey) {
                throw new Error('COINMARKETCAP_API_KEY is missing');
            }

            const url = new URL(
                'https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/latest'
            );

            url.searchParams.set('symbol', 'ETH,BNB,SOL,USDT');
            url.searchParams.set('convert', 'USD');
            url.searchParams.set('skip_invalid', 'true');

            const response = await fetch(url, {
                signal: AbortSignal.timeout(RATES_TIMEOUT),
                headers: {
                    'X-CMC_PRO_API_KEY': apiKey,
                    'Accept': 'application/json'
                }
            });

            if (!response.ok) {
                const body = await response.text();

                throw new Error(
                    `CoinMarketCap HTTP ${response.status}: ${body.slice(0, 500)}`
                );
            }

            const data = await response.json();

            if (String(data.status?.error_code) !== '0') {
                throw new Error(
                    data.status?.error_message || 'CoinMarketCap API error'
                );
            }

            const coins = data.data;

            if (!Array.isArray(coins)) {
                throw new Error('Invalid CoinMarketCap response');
            }

            const prices = {};

            for (const coin of coins) {

                const symbol = coin.symbol;

                const price = coin.quote?.find(
                    quote => quote.symbol === 'USD'
                )?.price;

                if (
                    typeof price === 'number' &&
                    Number.isFinite(price) &&
                    price > 0
                ) {
                    prices[symbol] = price;
                }
            }

            // Validate all required coins
            for (const symbol of ['ETH', 'BNB', 'SOL', 'USDT']) {
                if (typeof prices[symbol] !== 'number') {
                    throw new Error(`Missing ${symbol} price`);
                }
            }

            const result = {
                ETH: prices.ETH,
                BNB: prices.BNB,
                SOL: prices.SOL,
                USDT: prices.USDT,
                source: 'coinmarketcap'
            };

            // Save successful prices
            ratesCache = result;
            ratesCacheAt = Date.now();
            ratesRetryAfter = 0;

            return result;

        })();
    }

    try {

        const prices = await ratesRequest;

        return res.json({
            ...prices,
            updatedAt: new Date(ratesCacheAt).toISOString(),
            cached: false
        });

    } catch (error) {

        console.error('Rates error:', error.message);

        ratesRetryAfter = Date.now() + RATES_RETRY_TIME;

        // Return previous prices if available
        if (ratesCache) {
            return res.json({
                ...ratesCache,
                updatedAt: new Date(ratesCacheAt).toISOString(),
                cached: true,
                stale: true
            });
        }

        return res.status(503).json({
            error: 'Rates temporarily unavailable',
            retryAfter: RATES_RETRY_TIME / 1000
        });

    } finally {
        ratesRequest = null;
    }
});

// Create deposit
app.post('/api/deposit', requireAuth, async (req, res) => {
    try {
        const { currency, amount } = req.body;

        const allowedCurrencies = ['ETH', 'BNB', 'USDT', 'SOL'];
        const value = Number(amount);

        if (!allowedCurrencies.includes(currency)) {
            return res.status(400).json({
                error: 'Invalid currency'
            });
        }

        if (!Number.isFinite(value) || value <= 0) {
            return res.status(400).json({
                error: 'Invalid amount'
            });
        }

        const [result] = await pool.execute(
            `INSERT INTO deposits
             (user_id, currency, amount, status)
             VALUES (?, ?, ?, 'pending')`,
            [req.session.userId, currency, value]
        );

        res.json({
            success: true,
            id: result.insertId
        });

    } catch (error) {
        console.error('Deposit error:', error);
        res.status(500).json({
            error: 'Could not create deposit'
        });
    }
});

// Deposit history
app.get('/api/deposits', requireAuth, async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT currency, amount, status, created_at
             FROM deposits
             WHERE user_id = ?
             ORDER BY created_at DESC`,
            [req.session.userId]
        );

        res.json(rows);

    } catch (error) {
        console.error('Deposit history error:', error);
        res.status(500).json({
            error: 'Could not load deposit history'
        });
    }
});

// Update profile
app.post('/api/profile', requireAuth, async (req, res) => {
    try {
        const name = req.body.name?.trim();

        if (!name) {
            return res.status(400).send('Name is required');
        }

        const [result] = await pool.execute(
            'UPDATE users SET name = ? WHERE id = ?',
            [name, req.session.userId]
        );

        if (!result.affectedRows) {
            return res.status(404).send('User not found');
        }

        req.session.userName = name;

        res.redirect('/sniperbot/profile.html?success=1');

    } catch (error) {
        console.error('Profile update error:', error);
        res.status(500).send('Could not update profile');
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
