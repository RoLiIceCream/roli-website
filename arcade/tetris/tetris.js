
(() => {
    const canvas = document.getElementById("board");
    const ctx = canvas.getContext("2d");

    const COLS = 10;
    const ROWS = 20;
    const CELL = 24;

    const shapes = [
        [[1, 1, 1, 1]],
        [[1, 1], [1, 1]],
        [[0, 1, 0], [1, 1, 1]],
        [[0, 1, 1], [1, 1, 0]],
        [[1, 1, 0], [0, 1, 1]],
        [[1, 0, 0], [1, 1, 1]],
        [[0, 0, 1], [1, 1, 1]]
    ];

    let board;
    let piece;
    let next;
    let held;
    let canHold;
    let bag;
    let score;
    let lines;
    let level;
    let timer;
    let state = "ready";
    let highScore = 0;

    try {
        highScore = Number(
            localStorage.getItem("roli-tetris-highscore")
        ) || 0;
    } catch {}

    const message = document.getElementById("message");

    function randomPiece() {
        if (bag.length === 0) {
            bag = shapes.map((_, i) => i);

            for (let i = bag.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [bag[i], bag[j]] = [bag[j], bag[i]];
            }
        }

        return bag.pop();
    }

    function makePiece(type) {
        const matrix = shapes[type].map(row => [...row]);

        return {
            type,
            matrix,
            x: Math.floor((COLS - matrix[0].length) / 2),
            y: 0
        };
    }

    function reset() {
        clearTimeout(timer);

        board = Array.from(
            { length: ROWS },
            () => Array(COLS).fill(0)
        );

        bag = [];
        held = null;
        canHold = true;
        score = 0;
        lines = 0;
        level = 1;

        piece = makePiece(randomPiece());
        next = randomPiece();

        updateStats();
        draw();
    }

    function collision(p, dx = 0, dy = 0, matrix = p.matrix) {
        return matrix.some((row, y) =>
            row.some((value, x) => {
                if (!value) return false;

                const nx = p.x + x + dx;
                const ny = p.y + y + dy;

                return (
                    nx < 0 ||
                    nx >= COLS ||
                    ny >= ROWS ||
                    (ny >= 0 && board[ny][nx])
                );
            })
        );
    }

    function drawBlock(context, x, y, size, ghost = false) {
        if (ghost) {
            context.strokeStyle = "cyan";
            context.strokeRect(
                x * size + 3,
                y * size + 3,
                size - 6,
                size - 6
            );
        } else {
            context.fillStyle = "cyan";
            context.fillRect(
                x * size + 1,
                y * size + 1,
                size - 2,
                size - 2
            );

            context.strokeStyle = "black";
            context.strokeRect(
                x * size + 4,
                y * size + 4,
                size - 8,
                size - 8
            );
        }
    }

    function drawMatrix(matrix, x, y, ghost = false) {
        matrix.forEach((row, ry) => {
            row.forEach((value, rx) => {
                if (value && y + ry >= 0) {
                    drawBlock(
                        ctx, x + rx, y + ry, CELL, ghost
                    );
                }
            });
        });
    }

    function drawPreview(id, type) {
        const preview = document.getElementById(id);
        const context = preview.getContext("2d");

        context.fillStyle = "black";
        context.fillRect(0, 0, preview.width, preview.height);

        if (type === null) return;

        const matrix = shapes[type];
        const size = 20;

        const ox = (
            preview.width / size - matrix[0].length
        ) / 2;

        const oy = (
            preview.height / size - matrix.length
        ) / 2;

        matrix.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value) {
                    drawBlock(
                        context, x + ox, y + oy, size
                    );
                }
            });
        });
    }

    function draw() {
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        drawMatrix(board, 0, 0);

        if (piece && !collision(piece)) {
            let ghostY = piece.y;

            while (!collision(piece, 0, ghostY - piece.y + 1)) {
                ghostY++;
            }

            drawMatrix(piece.matrix, piece.x, ghostY, true);
            drawMatrix(piece.matrix, piece.x, piece.y);
        }

        drawPreview("next", next);
        drawPreview("hold", held);
    }

    function updateStats() {
        if (score > highScore) {
            highScore = score;

            try {
                localStorage.setItem(
                    "roli-tetris-highscore", highScore
                );
            } catch {}
        }

        document.getElementById("score").textContent = score;
        document.getElementById("high-score").textContent = highScore;
        document.getElementById("level").textContent = level;
        document.getElementById("lines").textContent = lines;
    }

    function clearLines() {
        let cleared = 0;

        for (let y = ROWS - 1; y >= 0; y--) {
            if (board[y].every(Boolean)) {
                board.splice(y, 1);
                board.unshift(Array(COLS).fill(0));
                cleared++;
                y++;
            }
        }

        score += ([0, 100, 300, 500, 800][cleared] || 0) * level;

        lines += cleared;
        level = Math.floor(lines / 10) + 1;

        updateStats();
    }

    function lockPiece() {
        let aboveBoard = false;

        piece.matrix.forEach((row, y) => {
            row.forEach((value, x) => {
                if (!value) return;

                const by = piece.y + y;

                if (by < 0) {
                    aboveBoard = true;
                } else {
                    board[by][piece.x + x] = 1;
                }
            });
        });

        if (aboveBoard) {
            endGame();
            return;
        }

        clearLines();

        piece = makePiece(next);
        next = randomPiece();
        canHold = true;

        if (collision(piece)) {
            endGame();
        }
    }

    function move(dx) {
        if (!collision(piece, dx, 0)) {
            piece.x += dx;
        }
    }

    function drop(manual = false) {
        if (!collision(piece, 0, 1)) {
            piece.y++;

            if (manual) score++;

        } else {
            lockPiece();
        }

        updateStats();
    }

    function hardDrop() {
        while (!collision(piece, 0, 1)) {
            piece.y++;
            score += 2;
        }

        lockPiece();
        updateStats();
    }

    function rotate(clockwise = true) {
        const old = piece.matrix;

        let rotated = old[0].map((_, i) =>
            old.map(row => row[i]).reverse()
        );

        if (!clockwise) {
            rotated = rotated
                .map(row => row.reverse())
                .reverse();
        }

        const kicks = [
            [0, 0],
            [-1, 0],
            [1, 0],
            [-2, 0],
            [2, 0],
            [0, -1],
            [0, -2]
        ];

        for (const [dx, dy] of kicks) {
            if (!collision(piece, dx, dy, rotated)) {
                piece.matrix = rotated;
                piece.x += dx;
                piece.y += dy;
                return;
            }
        }
    }

    function holdPiece() {
        if (!canHold) return;

        const previous = held;
        held = piece.type;

        if (previous === null) {
            piece = makePiece(next);
            next = randomPiece();
        } else {
            piece = makePiece(previous);
        }

        canHold = false;

        if (collision(piece)) endGame();
    }

    function tick() {
        if (state !== "running") return;

        drop();
        draw();

        if (state === "running") {
            timer = setTimeout(
                tick,
                Math.max(80, 800 * Math.pow(0.8, level - 1))
            );
        }
    }

    function start() {
        if (state === "running") return;

        if (state === "ready" || state === "over") {
            reset();
        }

        state = "running";
        message.hidden = true;

        clearTimeout(timer);

        timer = setTimeout(
            tick,
            Math.max(80, 800 * Math.pow(0.8, level - 1))
        );
    }

    function pause() {
        if (state === "running") {
            state = "paused";
            clearTimeout(timer);
            message.textContent = "Paused";
            message.hidden = false;
        } else if (state === "paused") {
            start();
        }
    }

    function restart() {
        clearTimeout(timer);
        state = "ready";
        start();
    }

    function endGame() {
        state = "over";
        clearTimeout(timer);

        message.textContent = "Game Over | Score: " + score;
        message.hidden = false;

        updateStats();
        draw();
    }

    function action(name) {
        if (state !== "running") return;

        switch (name) {
            case "left": move(-1); break;
            case "right": move(1); break;
            case "down": drop(true); break;
            case "rotate": rotate(); break;
            case "reverse": rotate(false); break;
            case "drop": hardDrop(); break;
            case "hold": holdPiece(); break;
        }

        draw();
    }

    document.addEventListener("keydown", event => {
        const keys = {
            ArrowLeft: "left",
            ArrowRight: "right",
            ArrowDown: "down",
            ArrowUp: "rotate",
            z: "reverse",
            c: "hold",
            " ": "drop"
        };

        const key = event.key.length === 1
            ? event.key.toLowerCase()
            : event.key;

        if (event.ctrlKey || event.metaKey || event.altKey) return;

        if (key === " " && event.target.closest("button, a")) {
            return;
        }

        if (key === "p" && !event.repeat) pause();
        if (key === "r" && !event.repeat) restart();

        if (keys[key] && state === "running") {
            event.preventDefault();

            if (
                event.repeat &&
                ["drop", "hold", "rotate", "reverse"].includes(keys[key])
            ) return;

            action(keys[key]);
        }
    });

    document.querySelectorAll("[data-action]")
        .forEach(button => {
            button.addEventListener("click", () => {
                action(button.dataset.action);
            });
        });

    document.getElementById("start")
        .addEventListener("click", start);

    document.getElementById("pause")
        .addEventListener("click", pause);

    document.getElementById("restart")
        .addEventListener("click", restart);

    document.addEventListener("visibilitychange", () => {
        if (document.hidden && state === "running") {
            pause();
        }
    });

    reset();
})();
