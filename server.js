
const express = require('express');
const mysql = require('mysql2/promise');
const session = require('express-session');
const bcrypt = require('bcrypt');
const path = require('path');

const app = express();

const NO_LOGIN_DIR = 'C:/xampp/htdocs/no-login/sniperbot';
const LOGIN_DIR = 'C:/xampp/htdocs/login/sniperbot';
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const fs = require('fs');

console.log(
    'QR FILE EXISTS:',
    fs.existsSync(path.join(LOGIN_DIR, 'images', 'qr-sol.png'))
);

console.log('LOGIN_DIR:', LOGIN_DIR);
console.log('IMAGES PATH:', path.join(LOGIN_DIR, 'images'));
console.log('FILES:', require('fs').readdirSync(path.join(LOGIN_DIR, 'images')));


app.use('/sniperbot/images', express.static(
    path.join(LOGIN_DIR, 'images')
));
app.use('/images', express.static(path.join(LOGIN_DIR, 'images')));
app.use('/sniperbot/images', express.static(path.join(LOGIN_DIR, 'images')));

app.use(session({
    secret: 'CHANGE-THIS-TO-A-LONG-RANDOM-SECRET',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        maxAge: 24 * 60 * 60 * 1000
    }
}));

const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'claude_bot',
    waitForConnections: true,
    connectionLimit: 10
});

function requireAuth(req, res, next) {
    if (!req.session.userId) {
        return res.redirect('/no-login/login.html');
    }
    next();
}

// Vieši login ir register puslapiai
app.use('/no-login', express.static(NO_LOGIN_DIR));

app.get('/', (req, res) => {
    res.redirect('/no-login/login.html');
});

// Registracija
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

        const [existing] = await db.execute(
            'SELECT id FROM users WHERE email = ?',
            [normalizedEmail]
        );

        if (existing.length) {
            return res.status(409).send('Toks el. paštas jau registruotas.');
        }

        const hash = await bcrypt.hash(password, 12);

        await db.execute(
            'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
            [name.trim(), normalizedEmail, hash]
        );

        res.redirect('/no-login/login.html');

    } catch (error) {
        console.error(error);
        res.status(500).send('Registracijos klaida.');
    }
});

// Prisijungimas
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).send('Įvesk el. paštą ir slaptažodį.');
        }

        const [users] = await db.execute(
            'SELECT * FROM users WHERE email = ?',
            [email.trim().toLowerCase()]
        );

        if (!users.length) {
            return res.status(401).send('Neteisingas el. paštas arba slaptažodis.');
        }

        const user = users[0];
        const valid = await bcrypt.compare(password, user.password);

        if (!valid) {
            return res.status(401).send('Neteisingas el. paštas arba slaptažodis.');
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
                    return res.status(500).send('Nepavyko išsaugoti sesijos.');
                }

                res.redirect('/dashboard');
            });
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Prisijungimo klaida.');
    }
});



// Apsaugoti dashboard ir kiti puslapiai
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
    ...protectedPages.map(page => '/sniperbot/' + page.replace('.html', ''))
];

app.get(protectedRoutes, requireAuth, (req, res) => {
    let page = path.basename(req.path);

    if (!page.endsWith('.html')) {
        page += '.html';
    }

    if (!protectedPages.includes(page)) {
        return res.sendStatus(404);
    }

    res.sendFile(path.join(LOGIN_DIR, page));
});

// Apsaugoti CSS ir paveikslėliai
app.use('/sniperbot/public', requireAuth,
    express.static(path.join(LOGIN_DIR, 'public'))
);

app.use('/sniperbot/images', requireAuth,
    express.static(path.join(LOGIN_DIR, 'images'))
);

app.use('/public', requireAuth,
    express.static(path.join(LOGIN_DIR, 'public'))
);

app.use('/images', requireAuth,
    express.static(path.join(LOGIN_DIR, 'images'))
);
// Prisijungusio vartotojo informacija
app.get('/api/me', requireAuth, async (req, res) => {
    try {
        const [rows] = await db.execute(
            'SELECT id, name, email FROM users WHERE id = ?',
            [req.session.userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json(rows[0]);

    } catch (error) {
        console.error('API me error:', error);
        res.status(500).json({ error: 'Could not load user' });
    }
});
// Atsijungimas
app.get('/api/logout', (req, res) => {
    req.session.destroy(() => {
        res.clearCookie('connect.sid');
        res.redirect('/no-login/login.html');
    });
});

app.post('/sniperbot/buy-premium', requireAuth, async (req, res) => {
    try {
        const currency = req.body.currency;
        const allowedCurrencies = ['ETH', 'BNB', 'USDT', 'SOL'];

        if (!allowedCurrencies.includes(currency)) {
            return res.status(400).send('Invalid currency');
        }

        const [rows] = await db.execute(
            'SELECT balance FROM users WHERE id = ?',
            [req.session.userId]
        );

        if (rows.length === 0) {
            return res.status(404).send('User not found');
        }

        const balance = Number(rows[0].balance);

        if (balance < 99) {
            return res.redirect('/buy-premium?error=insufficient');
        }

        res.send('Balance sufficient. Payment processing is not configured.');

    } catch (error) {
        console.error('Premium error:', error);
        res.status(500).send('Server error');
    }
});
console.log('LOGIN_DIR:', LOGIN_DIR);

app.get('/api/rates', async (req, res) => {
    try {
        const response = await fetch(
            'https://api.binance.com/api/v3/ticker/price?symbols=%5B%22ETHUSDT%22,%22BNBUSDT%22,%22SOLUSDT%22%5D'
        );

        if (!response.ok) {
            throw new Error(`Binance API error: ${response.status}`);
        }

        const data = await response.json();

        const prices = {};
        data.forEach(item => {
            prices[item.symbol.replace('USDT', '')] = Number(item.price);
        });

        res.json({
            ETH: prices.ETH,
            BNB: prices.BNB,
            SOL: prices.SOL,
            updatedAt: new Date().toISOString()
        });

    } catch (error) {
        console.error('Rates error:', error.message);
        res.status(503).json({
            error: error.message
        });
    }
});

app.post('/api/deposit', requireAuth, async (req, res) => {
    try {
        const { currency, amount } = req.body;

        const allowedCurrencies = ['ETH', 'BNB', 'USDT', 'SOL'];
        const value = Number(amount);

        if (!allowedCurrencies.includes(currency)) {
            return res.status(400).json({ error: 'Invalid currency' });
        }

        if (!Number.isFinite(value) || value <= 0) {
            return res.status(400).json({ error: 'Invalid amount' });
        }

const [result] = await db.execute(
    `INSERT INTO deposits (user_id, currency, amount, status)
             VALUES (?, ?, ?, 'pending')`,
            [req.session.userId, currency, value]
        );

        res.json({
            success: true,
            id: result.insertId
        });

    } catch (error) {
        console.error('Deposit error:', error);
        res.status(500).json({ error: 'Could not create deposit' });
    }
});

app.get('/api/deposits', requireAuth, async (req, res) => {
    try {
const [rows] = await db.execute(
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

app.post('/api/profile', requireAuth, async (req, res) => {
    try {
        const name = req.body.name?.trim();

        if (!name) {
            return res.status(400).send('Name is required');
        }

        const [result] = await db.execute(
            'UPDATE users SET name = ? WHERE id = ?',
            [name, req.session.userId]
        );

        console.log('Profile updated:', {
            userId: req.session.userId,
            name,
            affectedRows: result.affectedRows
        });

        res.redirect('/sniperbot/profile.html?success=1');

    } catch (error) {
        console.error('Profile update error:', error);
        res.status(500).send('Could not update profile');
    }
});



app.listen(3000, () => {
    console.log('Serveris veikia: http://localhost:3000');
});
