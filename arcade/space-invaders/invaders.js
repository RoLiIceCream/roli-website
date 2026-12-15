
(() => {

    const $ = id => document.getElementById(id);

    const canvas = $('game');
    const ctx = canvas.getContext('2d');

    const W = canvas.width;
    const H = canvas.height;

    const CYAN = '#00FFFF';
    const BLACK = '#000000';

    const HIGH_KEY = 'roli-invaders-highscore';

    let highscore = 0;

    try {
        highscore = Number(
            localStorage.getItem(HIGH_KEY)
        ) || 0;
    } catch {}

    let score = 0;
    let lives = 3;
    let wave = 1;

    let state = 'ready';

    let player;
    let enemies = [];
    let bullets = [];
    let enemyBullets = [];
    let shields = [];
    let particles = [];

    let direction = 1;
    let enemyTimer = 0;
    let fireTimer = 0;
    let playerCooldown = 0;
    let invincible = 0;
    let animation = 0;

    let ufo = null;
    let ufoTimer = 20;

    let lastTime = performance.now();

    const keys = new Set();

    const touch = {
        left: false,
        right: false,
        fire: false
    };

    // ORIGINAL PIXEL SPRITES

    const sprites = [
        [
            '00011110000',
            '00111111000',
            '01111111100',
            '11011011010',
            '11111111110',
            '00101101000',
            '01000000100'
        ],
        [
            '00100000100',
            '00010001000',
            '00111111100',
            '01101110110',
            '11111111111',
            '10111111101',
            '10100000101',
            '00011011000'
        ],
        [
            '00011111000',
            '01111111110',
            '11111111111',
            '11100100111',
            '11111111111',
            '00111011100',
            '01100100110'
        ]
    ];

    function drawSprite(sprite, x, y, scale = 2) {

        ctx.fillStyle = CYAN;

        sprite.forEach((row, ry) => {

            [...row].forEach((pixel, rx) => {

                if (pixel === '1') {

                    ctx.fillRect(
                        Math.round(x + rx * scale),
                        Math.round(y + ry * scale),
                        scale,
                        scale
                    );

                }

            });

        });

    }

    // SCORE AND HIGH SCORE

    function updateStats() {

        $('score').textContent = score;
        $('highscore').textContent = highscore;
        $('lives').textContent = lives;
        $('wave').textContent = wave;

        $('pause').textContent =
            state === 'paused' ? 'Resume' : 'Pause';

        $('pause').disabled =
            !['running', 'paused'].includes(state);

        $('start').disabled =
            ['running', 'paused'].includes(state);

    }

    function addScore(amount) {

        score += amount;

        if (score > highscore) {

            highscore = score;

            try {
                localStorage.setItem(
                    HIGH_KEY,
                    String(highscore)
                );
            } catch {}

        }

        updateStats();

    }

    // PLAYER

    function createPlayer() {

        player = {
            x: W / 2 - 15,
            y: H - 42,
            w: 30,
            h: 18,
            speed: 280
        };

    }

    // ENEMY FORMATION

    function createEnemies() {

        enemies = [];

        const rows = 5;
        const columns = 10;

        for (let row = 0; row < rows; row++) {

            for (let col = 0; col < columns; col++) {

                enemies.push({

                    x: 30 + col * 43,

                    y: 65 + row * 32 +
                        Math.min((wave - 1) * 8, 64),

                    w: 22,
                    h: 16,

                    type: row === 0
                        ? 0
                        : row < 3 ? 1 : 2,

                    points: row === 0
                        ? 30
                        : row < 3 ? 20 : 10

                });

            }

        }

        direction = 1;
        enemyTimer = 0;
        fireTimer = 1;
        animation = 0;

    }

    // DESTRUCTIBLE SHIELDS

    function createShields() {

        shields = [];

        const pattern = [
            '001111111100',
            '011111111110',
            '111111111111',
            '111111111111',
            '111111111111',
            '111100001111',
            '111000000111'
        ];

        const size = 5;

        for (let i = 0; i < 4; i++) {

            const startX = 30 + i * 120;
            const startY = H - 115;

            pattern.forEach((row, ry) => {

                [...row].forEach((pixel, rx) => {

                    if (pixel === '1') {

                        shields.push({
                            x: startX + rx * size,
                            y: startY + ry * size,
                            w: size,
                            h: size
                        });

                    }

                });

            });

        }

    }

    // GAME STATE

    function clearInput() {

        keys.clear();

        touch.left = false;
        touch.right = false;
        touch.fire = false;

    }

    function resetGame() {

        score = 0;
        lives = 3;
        wave = 1;

        bullets = [];
        enemyBullets = [];
        particles = [];

        playerCooldown = 0;
        invincible = 0;

        ufo = null;
        ufoTimer = 20;

        clearInput();

        createPlayer();
        createEnemies();
        createShields();

        updateStats();

    }

    function startGame() {

        state = 'running';

        resetGame();

        lastTime = performance.now();

        updateStats();

    }

    function togglePause() {

        if (state === 'running') {

            state = 'paused';

        } else if (state === 'paused') {

            state = 'running';

            lastTime = performance.now();

        }

        clearInput();
        updateStats();

    }

    function gameOver() {

        state = 'over';

        clearInput();
        updateStats();

    }

    function nextWave() {

        wave++;

        bullets = [];
        enemyBullets = [];

        ufo = null;
        ufoTimer = 15;

        createPlayer();
        createEnemies();
        createShields();

        invincible = 1.5;

        updateStats();

    }

    // COLLISION DETECTION

    function collision(a, b) {

        return (
            a.x < b.x + b.w &&
            a.x + a.w > b.x &&
            a.y < b.y + b.h &&
            a.y + a.h > b.y
        );

    }

    // PARTICLE EFFECTS

    function explode(x, y, count = 12) {

        for (let i = 0; i < count; i++) {

            const angle = Math.random() * Math.PI * 2;
            const speed = 25 + Math.random() * 100;

            particles.push({

                x,
                y,

                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,

                life: 0.25 + Math.random() * 0.4

            });

        }

    }

    // SHOOTING

    function shoot() {

        if (playerCooldown > 0) return;

        if (bullets.length >= 3) return;

        bullets.push({

            x: player.x + player.w / 2 - 1.5,
            y: player.y - 10,

            w: 3,
            h: 12,

            speed: 440

        });

        playerCooldown = 0.22;

    }

    function enemyShoot() {

        if (!enemies.length) return;

        // Only the lowest enemy in each
        // column is allowed to shoot.

        const shooters = enemies.filter(e =>

            !enemies.some(other =>

                Math.abs(other.x - e.x) < 2 &&
                other.y > e.y

            )

        );

        const e = shooters[
            Math.floor(Math.random() * shooters.length)
        ];

        if (!e) return;

        enemyBullets.push({

            x: e.x + e.w / 2 - 1.5,
            y: e.y + e.h,

            w: 3,
            h: 10,

            speed: Math.min(
                155 + wave * 20,
                350
            )

        });

    }

    function damagePlayer() {

        if (invincible > 0) return;

        explode(
            player.x + player.w / 2,
            player.y + player.h / 2,
            30
        );

        lives--;

        if (lives <= 0) {

            gameOver();

        } else {

            createPlayer();

            enemyBullets = [];

            invincible = 2;

        }

        updateStats();

    }

    // BONUS UFO

    function updateUFO(dt) {

        if (!ufo) {

            ufoTimer -= dt;

            if (ufoTimer <= 0) {

                const fromLeft = Math.random() < 0.5;

                ufo = {

                    x: fromLeft ? -36 : W,
                    y: 20,

                    w: 36,
                    h: 14,

                    vx: fromLeft ? 100 : -100

                };

            }

            return;

        }

        ufo.x += ufo.vx * dt;

        if (ufo.x > W + 40 || ufo.x < -80) {

            ufo = null;

            ufoTimer = 15 + Math.random() * 15;

        }

    }

    // MAIN PHYSICS AND GAMEPLAY

    function update(dt) {

        playerCooldown = Math.max(
            0,
            playerCooldown - dt
        );

        invincible = Math.max(
            0,
            invincible - dt
        );

        const left =
            keys.has('arrowleft') ||
            keys.has('a') ||
            touch.left;

        const right =
            keys.has('arrowright') ||
            keys.has('d') ||
            touch.right;

        if (left) player.x -= player.speed * dt;
        if (right) player.x += player.speed * dt;

        player.x = Math.max(
            5,
            Math.min(W - player.w - 5, player.x)
        );

        if (keys.has(' ') || touch.fire) {

            shoot();

        }

        // Enemies accelerate as their
        // formation becomes smaller.

        const interval = Math.max(
            0.045,
            (0.08 + enemies.length / 85) /
                (1 + (wave - 1) * 0.16)
        );

        enemyTimer += dt;

        if (enemyTimer >= interval) {

            enemyTimer = 0;

            animation = 1 - animation;

            const step = 9 * direction;

            const edge = enemies.some(e =>

                e.x + step < 8 ||
                e.x + e.w + step > W - 8

            );

            if (edge) {

                direction *= -1;

                enemies.forEach(e => {
                    e.y += 14;
                });

            } else {

                enemies.forEach(e => {
                    e.x += step;
                });

            }

        }

        // Enemy shooting frequency.

        fireTimer -= dt;

        if (fireTimer <= 0) {

            if (enemyBullets.length < 8) {

                enemyShoot();

            }

            fireTimer =
                Math.max(0.25, 1.3 - wave * 0.09) *
                (0.6 + Math.random() * 0.8);

        }

        updateUFO(dt);

        // Player bullets.

        for (let i = bullets.length - 1; i >= 0; i--) {

            const b = bullets[i];

            b.y -= b.speed * dt;

            if (b.y + b.h < 0) {

                bullets.splice(i, 1);
                continue;

            }

            const shieldIndex = shields.findIndex(
                s => collision(b, s)
            );

            if (shieldIndex !== -1) {

                shields.splice(shieldIndex, 1);
                bullets.splice(i, 1);
                continue;

            }

            const enemyIndex = enemies.findIndex(
                e => collision(b, e)
            );

            if (enemyIndex !== -1) {

                const e = enemies[enemyIndex];

                explode(
                    e.x + e.w / 2,
                    e.y + e.h / 2
                );

                addScore(e.points);

                enemies.splice(enemyIndex, 1);
                bullets.splice(i, 1);

                continue;

            }

            if (ufo && collision(b, ufo)) {

                explode(
                    ufo.x + ufo.w / 2,
                    ufo.y + ufo.h / 2,
                    25
                );

                addScore(100);

                ufo = null;
                ufoTimer = 20;

                bullets.splice(i, 1);

            }

        }

        // Enemy bullets.

        for (
            let i = enemyBullets.length - 1;
            i >= 0;
            i--
        ) {

            const b = enemyBullets[i];

            b.y += b.speed * dt;

            if (b.y > H) {

                enemyBullets.splice(i, 1);
                continue;

            }

            const shieldIndex = shields.findIndex(
                s => collision(b, s)
            );

            if (shieldIndex !== -1) {

                shields.splice(shieldIndex, 1);
                enemyBullets.splice(i, 1);
                continue;

            }

            if (collision(b, player)) {

                enemyBullets.splice(i, 1);

                damagePlayer();

                break;

            }

        }

        // Enemies destroy shields they touch.

        shields = shields.filter(s =>

            !enemies.some(e => collision(e, s))

        );

        // Invaders reaching Earth ends the game.

        if (enemies.some(e =>

            e.y + e.h >= player.y

        )) {

            gameOver();

        }

        // Particle movement.

        particles.forEach(p => {

            p.x += p.vx * dt;
            p.y += p.vy * dt;

            p.life -= dt;

        });

        particles = particles.filter(
            p => p.life > 0
        );

        if (!enemies.length && state === 'running') {

            nextWave();

        }

    }

    // RENDERING

    function drawPlayer() {

        if (
            invincible > 0 &&
            Math.floor(invincible * 10) % 2
        ) return;

        drawSprite([

            '000000010000000',
            '000000111000000',
            '000000111000000',
            '001111111111100',
            '011111111111110',
            '111111111111111',
            '111111111111111',
            '111111111111111'

        ], player.x, player.y, 2);

    }

    function drawEnemies() {

        enemies.forEach(e => {

            let sprite = sprites[e.type];

            if (animation) {

                sprite = sprite.map((row, i) =>

                    i === sprite.length - 1
                        ? row.split('').reverse().join('')
                        : row

                );

            }

            drawSprite(sprite, e.x, e.y);

        });

    }

    function drawUFO() {

        if (!ufo) return;

        drawSprite([

            '000001111111000000',
            '000111111111110000',
            '001111111111111000',
            '111011011011011111',
            '111111111111111111',
            '001110011001110000'

        ], ufo.x, ufo.y);

    }

    function overlay(title, subtitle) {

        ctx.fillStyle = 'rgba(0,0,0,0.88)';

        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = CYAN;
        ctx.textAlign = 'center';

        ctx.font = 'bold 30px monospace';

        ctx.fillText(
            title,
            W / 2,
            H / 2 - 20
        );

        ctx.font = '14px monospace';

        ctx.fillText(
            subtitle,
            W / 2,
            H / 2 + 20
        );

    }

    function draw() {

        ctx.fillStyle = BLACK;
        ctx.fillRect(0, 0, W, H);

        drawEnemies();
        drawPlayer();
        drawUFO();

        ctx.fillStyle = CYAN;

        shields.forEach(s => {

            ctx.fillRect(s.x, s.y, s.w, s.h);

        });

        bullets.forEach(b => {

            ctx.fillRect(b.x, b.y, b.w, b.h);

        });

        enemyBullets.forEach(b => {

            ctx.fillRect(b.x, b.y, b.w, b.h);

        });

        particles.forEach(p => {

            ctx.globalAlpha = Math.min(1, p.life * 3);

            ctx.fillRect(p.x, p.y, 2, 2);

        });

        ctx.globalAlpha = 1;

        ctx.fillRect(0, H - 12, W, 1);

        if (state === 'ready') {

            overlay(
                'SPACE INVADERS',
                'Press Enter or Start'
            );

        }

        if (state === 'paused') {

            overlay(
                'PAUSED',
                'Press P or Resume'
            );

        }

        if (state === 'over') {

            overlay(
                'GAME OVER',
                'Score: ' + score + ' | Press R'
            );

        }

    }

    // KEYBOARD CONTROLS

    document.addEventListener('keydown', e => {

        if (e.metaKey || e.ctrlKey || e.altKey) return;

        const key = e.key.toLowerCase();

        if ([
            'arrowleft',
            'arrowright',
            'a',
            'd',
            ' '
        ].includes(key)) {

            e.preventDefault();

            keys.add(key);

        }

        if (e.repeat) return;

        if (key === 'p') {

            togglePause();

        }

        if (key === 'r') {

            startGame();

        }

        if (
            key === 'enter' &&
            ['ready', 'over'].includes(state)
        ) {

            e.preventDefault();

            startGame();

        }

    });

    document.addEventListener('keyup', e => {

        keys.delete(e.key.toLowerCase());

    });

    // TOUCH CONTROLS

    ['left', 'right', 'fire'].forEach(id => {

        const button = $(id);

        button.addEventListener('pointerdown', e => {

            e.preventDefault();

            button.setPointerCapture(e.pointerId);

            touch[id] = true;

        });

        [
            'pointerup',
            'pointercancel',
            'lostpointercapture'
        ].forEach(event => {

            button.addEventListener(event, () => {

                touch[id] = false;

            });

        });

    });

    // AUTOMATIC PAUSE

    function autoPause() {

        clearInput();

        if (state === 'running') {

            state = 'paused';

            updateStats();

        }

    }

    window.addEventListener('blur', autoPause);

    document.addEventListener('visibilitychange', () => {

        if (document.hidden) autoPause();

    });

    // MENU BUTTONS

    $('start').onclick = startGame;
    $('restart').onclick = startGame;
    $('pause').onclick = togglePause;

    // GAME LOOP

    function loop(now) {

        const dt = Math.min(
            (now - lastTime) / 1000,
            0.033
        );

        lastTime = now;

        if (state === 'running') {

            update(dt);

        }

        draw();

        requestAnimationFrame(loop);

    }

    resetGame();

    requestAnimationFrame(loop);

})();
